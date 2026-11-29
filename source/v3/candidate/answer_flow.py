"""Validate opt-in answer/check/review state without changing legacy sessions."""
import re

PHASES=('answering','checking','completed_review')
FIELDS={'version','phase','submission_id','submitted_at','answers','help_before_submit','checked_after_submit'}

def validate(session,previous,require,base):
    flow=session.get('answer_flow');old=(previous or {}).get('answer_flow')
    if flow is None:
        require(old is None,409,'answer_flow_history_required');return
    require(isinstance(flow,dict) and set(flow)==FIELDS,422,'invalid_answer_flow_fields')
    require(flow['version']==1 and type(flow['version']) is int and flow['phase'] in PHASES,422,'invalid_answer_phase')
    ids=session['ids'];responses=session['responses'];phase=flow['phase']
    for field in ['help_before_submit','checked_after_submit']:
        values=flow[field]
        require(isinstance(values,dict) and set(values)<=set(ids),422,'invalid_answer_event_ids')
        for qid,value in values.items():
            legacy=field=='help_before_submit' and value=='legacy_unknown'
            if legacy:
                require(bool((previous or {}).get('responses',{}).get(qid,{}).get('hint')) or bool(old and old['help_before_submit'].get(qid)=='legacy_unknown'),422,'legacy_help_not_recorded')
            else:require(base.timestamp(value) is not None,422,'answer_event_time_required')
    for qid in flow['help_before_submit']:
        response=responses.get(qid,{})
        require(response.get('hint') is True and response.get('independent') is False,422,'answer_help_must_be_recorded')
    if old:
        require(PHASES.index(phase)>=PHASES.index(old['phase']),409,'answer_phase_regression')
        for field in ['help_before_submit','checked_after_submit']:
            require(all(flow[field].get(qid)==value for qid,value in old[field].items()),409,'answer_event_history_immutable')
        if old['phase']!='answering':
            for field in ['submission_id','submitted_at','answers','help_before_submit']:
                require(flow[field]==old[field],409,'submitted_answers_immutable')
    if phase=='answering':
        require(session['status'] in ['draft','active'],422,'answer_phase_status_mismatch')
        require(flow['submission_id'] is None and flow['submitted_at'] is None and flow['answers']=={} and flow['checked_after_submit']=={},422,'answer_not_submitted')
    else:
        sid=flow['submission_id'];require(isinstance(sid,str) and 1<=len(sid)<=70 and re.fullmatch(r'[A-Za-z0-9_.:-]+',sid),422,'submission_id_required')
        require(base.timestamp(flow['submitted_at']) is not None,422,'submission_time_required')
        require(isinstance(flow['answers'],dict) and set(flow['answers'])==set(ids),422,'submitted_answers_required')
        require(set(responses)==set(ids),422,'submitted_responses_required')
        for qid,answer in flow['answers'].items():
            base.text(answer,20000,0)
            require(responses[qid].get('answer','')==answer,409,'submitted_answer_mismatch')
            if not answer.strip():require(responses[qid].get('result') in ['pending','blank'],422,'blank_answer_result_invalid')
        require(session['status']==('completed' if phase=='completed_review' else 'active'),422,'answer_phase_status_mismatch')

def validate_attempt_ids(session,attempts,require):
    flow=session.get('answer_flow')
    if not flow or session['status']!='completed':return
    by_id={a['id']:a for a in attempts if a.get('session')==session['id'] and a.get('type')!='correction'}
    for index,qid in enumerate(session['ids']):
        key='submitted:'+flow['submission_id']+':'+str(index)
        require(key in by_id and by_id[key]['qid']==qid,422,'submitted_attempt_identity_mismatch')
