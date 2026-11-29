"""Local composer plans and strict legacy blank-definition import.

An uploaded file is private evidence, never evidence of grading or identity.
Only exact current public definitions can enter through this generic import.
Unknown historical snapshots use the separately verified owned-archive route.
"""
import copy,datetime,hashlib,json

def canonical(x):return json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(',',':'))
def digest(x):return hashlib.sha256(canonical(x).encode()).hexdigest()
def validate_plan(v,allowed_difficulties):
 if not isinstance(v,dict) or set(v)-{'target_minutes','planned_date','goal','difficulty_filter','difficulty_filter_basis','requested_count','personal_filter','source_draft_id'}:raise ValueError('invalid_plan_fields')
 for k,lo,hi in [('target_minutes',1,300),('requested_count',1,30)]:
  if k in v and v[k] is not None and (type(v[k]) is not int or not lo<=v[k]<=hi):raise ValueError('invalid_'+k)
 if 'goal' in v and (not isinstance(v['goal'],str) or len(v['goal'])>160 or any(ord(c)<32 and c not in '\n\t' for c in v['goal'])):raise ValueError('invalid_goal')
 if v.get('planned_date') is not None:
  s=v['planned_date']
  if not isinstance(s,str) or len(s)!=10 or datetime.date.fromisoformat(s).isoformat()!=s:raise ValueError('invalid_planned_date')
 df=v.get('difficulty_filter')
 if 'difficulty_filter_basis' in v:
  if v['difficulty_filter_basis']!='effective':raise ValueError('invalid_difficulty_filter_basis')
  effective_level=type(df) is int and 1<=df<=5
  named_filter=type(df) is str and df in ('labeled','unlabeled')
  if df is not None and not (effective_level or named_filter):raise ValueError('invalid_difficulty_filter')
 elif df is not None and (type(df) not in [str,int,float] or (type(df),df) not in {(type(x),x) for x in allowed_difficulties}):
  raise ValueError('invalid_difficulty_filter')
 if v.get('personal_filter','all') not in ['all','unseen','wrong','seen']:raise ValueError('invalid_personal_filter')
 if 'source_draft_id' in v and (not isinstance(v['source_draft_id'],str) or not 1<=len(v['source_draft_id'])<=100):raise ValueError('invalid_source_draft_id')
 return copy.deepcopy(v)

def strict_pairs(rows):
 d={}
 for k,v in rows:
  if k in d:raise ValueError('duplicate_json_key')
  d[k]=v
 return d
def reject_constant(_):raise ValueError('invalid_json_constant')

SOURCE_FIELDS={'id','title','question_ids','question_versions','question_snapshots','criteria','minutes','planned_date','goal','created_at','updated_at','revision','status','responses','started_at','completed_at','published_at','source_training_id','publication_history'}
SNAP_FIELDS={'id','version','version_id','title','statement','answer','solution','primary_node','node','difficulty','figure_asset','figure_assets','solution_figure_asset','solution_figure_assets','figure_refs','options','customized'}

def preview_import(app,raw):
 if not isinstance(raw,str) or len(raw.encode('utf-8'))>5000000:raise ValueError('import_file_size')
 data=json.loads(raw,object_pairs_hook=strict_pairs,parse_constant=reject_constant)
 if not isinstance(data,dict) or set(data)!={'version','sessions'} or type(data['version']) is not int or data['version']!=1:raise ValueError('legacy_version1_required')
 sessions=data['sessions']
 if not isinstance(sessions,list) or not 1<=len(sessions)<=50:raise ValueError('import_session_limit')
 eligible=app.public_content();seen=set();drafts=[];summary=[];fingerprint=digest(data)
 for index,s in enumerate(sessions):
  if not isinstance(s,dict) or set(s)-SOURCE_FIELDS:raise ValueError('unknown_legacy_fields')
  sid=s.get('id');title=s.get('title');ids=s.get('question_ids');snaps=s.get('question_snapshots');versions=s.get('question_versions')
  if not isinstance(sid,str) or not 1<=len(sid)<=100 or sid in seen:raise ValueError('duplicate_or_invalid_source_id')
  seen.add(sid)
  if not isinstance(title,str) or not title.strip() or len(title)>100:raise ValueError('invalid_source_title')
  if s.get('status') not in ['draft','planned','active','completed']:raise ValueError('invalid_source_status')
  if not isinstance(ids,list) or not 1<=len(ids)<=100 or any(not isinstance(i,str) for i in ids) or len(set(ids))!=len(ids):raise ValueError('invalid_source_question_ids')
  if not isinstance(snaps,dict) or set(snaps)!=set(ids) or not isinstance(versions,dict) or set(versions)!=set(ids):raise ValueError('complete_saved_snapshots_required')
  responses=s.get('responses',{})
  if not isinstance(responses,dict) or set(responses)-set(ids):raise ValueError('invalid_source_responses')
  for r in responses.values():
   if not isinstance(r,dict) or set(r)-{'answer','verdict','independent','hint','updated_at','at','earned','max'}:raise ValueError('invalid_source_response_fields')
   if not isinstance(r.get('answer',''),str) or len(r.get('answer',''))>20000:raise ValueError('invalid_source_answer')
   if r.get('verdict','') not in ['','correct','partial','wrong','blank','pending'] or type(r.get('independent',False)) is not bool or type(r.get('hint',False)) is not bool:raise ValueError('invalid_source_result')
  canonical_snaps={}
  for qid in ids:
   q=eligible.get(qid);saved=snaps[qid]
   if not q or not isinstance(saved,dict) or set(saved)-SNAP_FIELDS:raise ValueError('unsupported_or_unknown_snapshot')
   if saved.get('customized',False) is not False:raise ValueError('customized_snapshot_not_accepted')
   if type(saved.get('version')) is not int or saved['version']!=q['version'] or type(versions[qid]) is not int or versions[qid]!=q['version']:raise ValueError('unknown_or_changed_question_version')
   if saved.get('version_id') not in [None,q.get('version_id')]:raise ValueError('changed_question_version_id')
   if any(saved.get(k)!=q.get(k) for k in ['id','title','statement','answer','solution']):raise ValueError('saved_content_differs_from_canonical')
   if saved.get('node',saved.get('primary_node'))!=q.get('node') or saved.get('options',None)!=q.get('options',None):raise ValueError('saved_structure_differs_from_canonical')
   expected={r['asset_id'] for r in q.get('figure_refs',[]) if r.get('purpose') in ['question_figure_candidate','solution_figure_candidate']}
   supplied=set()
   if 'figure_refs' in saved:
    if not isinstance(saved['figure_refs'],list):raise ValueError('invalid_saved_figure_refs')
    for ref in saved['figure_refs']:
     if not isinstance(ref,dict) or set(ref)-{'asset_id','purpose'} or not isinstance(ref.get('asset_id'),str):raise ValueError('invalid_saved_figure_ref')
     supplied.add(ref['asset_id'])
   for field in ['figure_asset','figure_assets','solution_figure_asset','solution_figure_assets']:
    vals=saved.get(field);vals=vals if isinstance(vals,list) else [vals] if vals else []
    for val in vals:
     if not isinstance(val,str):raise ValueError('invalid_legacy_figure_reference')
     aid=app.asset_map.get('private_path_map',{}).get(val)
     if not aid:raise ValueError('unknown_legacy_figure_reference')
     supplied.add(aid)
   if supplied!=expected:raise ValueError('saved_figure_set_differs')
   canonical_snaps[qid]=copy.deepcopy(q)
  minutes=s.get('minutes');date=s.get('planned_date') or None;goal=s.get('goal','')
  plan=validate_plan({'target_minutes':minutes,'planned_date':date,'goal':goal},[q.get('difficulty') for q in eligible.values() if type(q.get('difficulty')) in [str,int,float]])
  draft_id='legacy-import:'+fingerprint+':'+str(index)
  drafts.append({'id':draft_id,'title':title,'ids':copy.deepcopy(ids),'snapshots':canonical_snaps,'responses':{},'status':'draft','source_type':'imported_legacy_definition','plan':plan})
  summary.append({'source_id':sid,'title':title,'question_count':len(ids),'original_response_count':len(responses),'definition_only':True})
 if sum(len(s['ids']) for s in drafts)>1000:raise ValueError('import_total_question_limit')
 return {'fingerprint':fingerprint,'source':data,'drafts':drafts,'summary':summary}
