"""Private composer rows. Moving a row preserves the underlying learning session."""

import json
import re


SQL_SCHEMA = """
CREATE TABLE IF NOT EXISTS composer_library_state(
    learner_id TEXT NOT NULL REFERENCES learners(id),
    session_id TEXT NOT NULL,
    state TEXT NOT NULL CHECK (state IN ('listed', 'archived', 'trashed')),
    revision INTEGER NOT NULL,
    PRIMARY KEY (learner_id, session_id)
);
"""
LIBRARY_ROUTE = re.compile(r'/api/v1/learners/([A-Za-z0-9_-]+)/composer-library')
WORKSPACE_ROUTE = re.compile(r'/api/v1/learners/([A-Za-z0-9_-]+)/workspace')
SESSION_ID = re.compile(r'[A-Za-z0-9_.:-]{1,100}')
TARGET_STATES = {'archive': 'archived', 'trash': 'trashed', 'restore': 'listed'}


def is_unstarted(session):
    return (session['status'] == 'draft' and not session.get('started')
            and not session.get('responses') and not session.get('answer_flow'))


def is_composed(session, publications):
    source = session.get('source_type') or ''
    return (bool(publications) or 'plan' in session or bool(session.get('legacy_draft'))
            or source == 'restored_legacy_draft' or source.startswith(('auto-exam:', 'custom:'))
            or not source)


def is_trashed(db, learner, session_id):
    return db.execute(
        "SELECT 1 FROM composer_library_state WHERE learner_id=? AND session_id=? AND state='trashed'",
        (learner, session_id),
    ).fetchone() is not None


def list_publications(db, app, owner, learner):
    rows = db.execute(
        """SELECT p.id, p.source_sid, p.current_vid, p.visibility, p.allow_copy, p.token,
                  p.revision, v.payload
           FROM social_papers AS p
           JOIN social_versions AS v ON v.pid=p.id AND v.vid=p.current_vid
           WHERE p.owner=? AND p.source_lid=? ORDER BY p.id""",
        (owner, learner),
    )
    by_session = {}
    for row in rows:
        definition = json.loads(row['payload'])
        available = all(
            q['id'] in definition['ids'] and q['version_id'] == definition['question_versions'].get(q['id'])
            and all(app.asset_registry.get(ref['asset_id'], {}).get('visibility') == 'controlled_shared'
                    and app.asset_registry[ref['asset_id']].get('relative_blob') for ref in q.get('figure_refs', []))
            for q in definition['questions']
        )
        by_session.setdefault(row['source_sid'], []).append({
            'id': row['id'], 'title': definition['title'], 'version_id': row['current_vid'],
            'description': definition.get('description', ''), 'grade': definition.get('grade'),
            'estimated_minutes': definition.get('estimated_minutes'),
            'visibility': row['visibility'], 'allow_copy': bool(row['allow_copy']) and definition['allow_copy'],
            'link_token': row['token'] if row['visibility'] == 'link' else None,
            'revision': row['revision'], 'available': available,
        })
    return by_session


def summarize(app, session, stored, publications, share_reason):
    state = stored['state'] if stored else 'listed'
    unstarted = is_unstarted(session)
    has_live_share = any(pub['visibility'] != 'private' for pub in publications)
    reason = '请先恢复这份卷子，再开启分享。' if state == 'trashed' else share_reason(app, session)
    return {
        'session_id': session['id'], 'title': session['title'], 'question_count': len(session['ids']),
        'created': session['created'], 'started': session.get('started'), 'completed': session.get('completed'),
        'status': session['status'], 'retest': bool(session.get('retest')), 'source_type': session.get('source_type'),
        'library_state': state, 'row_revision': stored['revision'] if stored else 0,
        'can_edit': state != 'trashed' and unstarted and not session.get('legacy_draft'),
        'can_trash': state == 'listed' and unstarted and not has_live_share,
        'can_archive': state == 'listed' and not unstarted,
        'can_share': not reason, 'share_reason': reason, 'publications': publications,
    }


def route(handler, path, require, share_reason):
    match = LIBRARY_ROUTE.fullmatch(path)
    if not match:
        return None
    learner = match[1]
    read = handler.command in ('GET', 'HEAD')
    require(read or handler.command == 'POST', 405, 'method_not_allowed')
    actor = handler.authenticate(write=not read)['id']
    db = handler.db
    is_owner = db.execute('SELECT 1 FROM learners WHERE id=? AND owner=?', (learner, actor)).fetchone()
    require(is_owner is not None, 404, 'not_found')

    workspace = db.execute('SELECT payload,revision FROM learning_workspaces WHERE learner_id=?', (learner,)).fetchone()
    workspace_revision = workspace['revision'] if workspace else 0
    sessions = json.loads(workspace['payload'])['sessions'] if workspace else []
    states = {row['session_id']: row for row in db.execute(
        'SELECT session_id,state,revision FROM composer_library_state WHERE learner_id=?', (learner,),
    )}
    publications = list_publications(db, handler.app, actor, learner)
    if read:
        items = [summarize(handler.app, session, states.get(session['id']), publications.get(session['id'], []), share_reason)
                 for session in sessions if is_composed(session, publications.get(session['id']))]
        items.sort(key=lambda item: (item['created'], item['session_id']), reverse=True)
        return handler.reply({'workspace_revision': workspace_revision, 'items': items})

    body = handler.input()
    require(isinstance(body, dict) and set(body) == {
        'session_id', 'action', 'expected_workspace_revision', 'expected_row_revision',
    }, 422, 'invalid_composer_action')
    session_id = body['session_id']
    require(isinstance(session_id, str) and SESSION_ID.fullmatch(session_id) is not None, 422, 'invalid_session_id')
    action = body['action']
    require(isinstance(action, str) and action in TARGET_STATES, 422, 'invalid_composer_action')
    expected_workspace, expected_row = body['expected_workspace_revision'], body['expected_row_revision']
    require(type(expected_workspace) is int and expected_workspace >= 0 and type(expected_row) is int and expected_row >= 0,
            422, 'invalid_composer_revision')
    session = next((item for item in sessions if item['id'] == session_id), None)
    shares = publications.get(session_id, [])
    require(session is not None and is_composed(session, shares), 404, 'not_found')
    stored = states.get(session_id)
    state, revision = (stored['state'], stored['revision']) if stored else ('listed', 0)
    require(expected_workspace == workspace_revision, 409, 'stale_revision')
    target_state = TARGET_STATES[action]
    if target_state == state and expected_row in (revision, revision - 1):
        return handler.reply({'workspace_revision': workspace_revision,
                              'item': summarize(handler.app, session, stored, shares, share_reason)})
    require(expected_row == revision, 409, 'stale_composer_revision')
    if action == 'trash':
        require(state == 'listed' and is_unstarted(session), 409, 'composer_only_unstarted_draft')
        require(not any(share['visibility'] != 'private' for share in shares), 409, 'composer_withdraw_share_first')
    elif action == 'archive':
        require(state == 'listed' and not is_unstarted(session), 409, 'composer_only_started_session')

    db.execute(
        """INSERT INTO composer_library_state(learner_id,session_id,state,revision) VALUES(?,?,?,?)
           ON CONFLICT(learner_id,session_id) DO UPDATE SET state=excluded.state,
               revision=excluded.revision""",
        (learner, session_id, target_state, revision + 1),
    )
    stored = {'state': target_state, 'revision': revision + 1}
    return handler.reply({'workspace_revision': workspace_revision,
                          'item': summarize(handler.app, session, stored, shares, share_reason)})


def guard_workspace_write(handler, path, require):
    match = WORKSPACE_ROUTE.fullmatch(path)
    if handler.command != 'PUT' or not match:
        return
    learner = match[1]
    if not handler.db.execute(
        "SELECT 1 FROM composer_library_state WHERE learner_id=? AND state='trashed'", (learner,),
    ).fetchone():
        return
    user = handler.authenticate(write=True)
    handler.app.permitted(handler.db, user, learner, 'records:write')
    body = handler.input()
    handler._forwarded_input = body
    if not isinstance(body, dict) or not isinstance(body.get('workspace'), dict):
        return
    sessions = body['workspace'].get('sessions')
    if not isinstance(sessions, list):
        return
    current = handler.db.execute('SELECT payload FROM learning_workspaces WHERE learner_id=?', (learner,)).fetchone()
    if not current:
        return
    previous = {item['id']: item for item in json.loads(current['payload'])['sessions']}
    trashed = {row[0] for row in handler.db.execute(
        "SELECT session_id FROM composer_library_state WHERE learner_id=? AND state='trashed'", (learner,),
    )}
    for session in sessions:
        if isinstance(session, dict) and isinstance(session.get('id'), str) and session['id'] in trashed:
            require(session == previous.get(session['id']), 409, 'composer_restore_before_edit')
