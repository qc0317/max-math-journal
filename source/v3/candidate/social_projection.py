"""Pure blank-definition projection; no authentication, persistence or publishing."""
import copy,json,hashlib
FIELDS={'id','title','node','grade','difficulty','difficulty_status','version','version_id','statement','options','answer','reference_answer','solution','source_label','source_series','figure_refs'}
META={'title','description','grade','visibility','allow_copy','estimated_minutes'}


def publication_questions(app, session):
 ids=session.get('ids');snaps=session.get('snapshots')
 if not isinstance(ids,list) or not 1<=len(ids)<=100 or any(not isinstance(i,str) for i in ids) or len(set(ids))!=len(ids) or not isinstance(snaps,dict):raise ValueError('invalid_session')
 eligible=app.public_content()
 for qid in ids:
  saved=snaps.get(qid);q=eligible.get(qid)
  if not isinstance(saved,dict):raise ValueError('invalid_session')
  if not q:
   original=getattr(app,'question_by_id',{}).get(qid,{})
   if any(app.asset_registry.get(r.get('asset_id'),{}).get('visibility')!='controlled_shared' or not app.asset_registry.get(r.get('asset_id'),{}).get('relative_blob') for r in original.get('figure_refs',[]) if r.get('purpose') in ['question_figure_candidate','solution_figure_candidate']):raise ValueError('private_or_missing_required_asset')
   raise ValueError('not_public_book_question')
  if saved.get('version_id')!=q.get('version_id') or not q.get('version_id') or type(saved.get('version')) is not int or saved['version']!=q.get('version'):raise ValueError('unknown_or_changed_version')
  if q.get('source',{}).get('kind') in ['exam','exam_scan'] or q.get('readiness')!='ready' or not q.get('projection',{}).get('groupable'):raise ValueError('not_public_book_question')
  for ref in q.get('figure_refs',[]):
   if ref.get('purpose') in ['question_figure_candidate','solution_figure_candidate']:
    asset=app.asset_registry.get(ref.get('asset_id'),{})
    if asset.get('visibility')!='controlled_shared' or not asset.get('relative_blob'):raise ValueError('private_or_missing_required_asset')
  yield q


def share_reason(app, session):
 try:
  for q in publication_questions(app,session):
   for ref in q.get('figure_refs',[]):
    if ref.get('purpose') in ['question_figure_candidate','solution_figure_candidate'] and app.asset_registry[ref['asset_id']].get('mime') not in ['image/png','image/jpeg','image/webp','image/svg','image/svg+xml']:raise ValueError('publication_figure_not_displayable')
 except ValueError as error:
  return {
   'not_public_book_question':'含校内原题或其他非公开题目。',
   'unknown_or_changed_version':'含旧版题目，当前版本无法用于分享。',
   'private_or_missing_required_asset':'含私有配图或缺少可用配图。',
   'publication_figure_not_displayable':'含不能公开显示的配图。',
  }.get(str(error),'这份卷子的题单不完整。')
 return None


def project(app,session,metadata):
 if not isinstance(metadata,dict) or set(metadata)-META:raise ValueError('unknown_metadata')
 for k,limit in [('title',160),('description',3000)]:
  v=metadata.get(k,'' if k=='description' else None)
  if not isinstance(v,str) or len(v)>limit or (k=='title' and not v.strip()) or any(ord(c)<32 and c not in '\n\t' for c in v):raise ValueError('invalid_'+k)
 grade=metadata.get('grade')
 if type(grade) is not int or grade not in [6,7,8,9]:raise ValueError('invalid_grade')
 visibility=metadata.get('visibility','private');allow=metadata.get('allow_copy',False)
 if visibility not in ['private','link','public'] or type(allow) is not bool:raise ValueError('invalid_visibility_or_copy')
 duration=metadata.get('estimated_minutes')
 if duration is not None and (type(duration) is not int or not 1<=duration<=300):raise ValueError('invalid_estimate')
 ids=session.get('ids');questions=[]
 for q in publication_questions(app,session):
  # app's public whitelist audited; second explicit whitelist prevents future
  # public_question changes leaking audit/learner fields into saved definitions.
  raw=app.public_question(q);public={k:copy.deepcopy(v) for k,v in raw.items() if k in FIELDS and k!='figure_refs'}
  public['figure_refs']=[{'asset_id':r['asset_id'],'purpose':r['purpose']} for r in q.get('figure_refs',[]) if r.get('purpose') in ['question_figure_candidate','solution_figure_candidate']]
  questions.append(public)
 value={'schema':'shared-blank-paper-candidate-v1','title':metadata['title'],'description':metadata.get('description',''),'grade':grade,'visibility':visibility,'allow_copy':allow,'ids':copy.deepcopy(ids),'question_versions':{q['id']:q['version_id'] for q in questions},'questions':questions}
 if duration is not None:value.update(estimated_minutes=duration,duration_basis='author_estimate_not_measured')
 value['version_id']='blank-paper@'+hashlib.sha256(json.dumps(value,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()
 return value
