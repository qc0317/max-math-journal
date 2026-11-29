"""Pure candidate: caller authenticates archive ownership and commits with CAS."""
import copy,hashlib,json
from datetime import datetime
def digest(x):return hashlib.sha256(json.dumps(x,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()
def restore(archive,old_draft_id,restoration_time):
 if not isinstance(old_draft_id,str) or not old_draft_id:raise ValueError('explicit old draft ID required')
 if not isinstance(restoration_time,str):raise ValueError('explicit restoration time required')
 stamp=datetime.fromisoformat(restoration_time.replace('Z','+00:00'))
 if stamp.tzinfo is None:raise ValueError('timezone required')
 docs=archive['personal_candidate']['FilePracticeCandidate'];matches=[(d,s) for d in docs for s in d['raw_private_evidence'].get('sessions',[]) if s.get('id')==old_draft_id]
 if len(matches)!=1:raise ValueError('old draft missing or ambiguous')
 doc,source=matches[0]
 if source.get('status')!='draft':raise ValueError('only original draft eligible')
 for field in ['responses','answers']:
  if source.get(field) not in (None,{},[]):raise ValueError('nonempty original answers require separate migration')
 ids=source.get('question_ids');snaps=source.get('question_snapshots')
 if not isinstance(ids,list) or not ids or len(set(ids))!=len(ids) or not isinstance(snaps,dict) or any(not isinstance(snaps.get(q),dict) for q in ids):raise ValueError('incomplete ordered snapshots')
 namespace='legacy-draft:'+digest([doc['source_file'],old_draft_id]);qualified={q:namespace+':'+q for q in ids};out={};reference_links={}
 for q in ids:
  original=copy.deepcopy(snaps[q]);owned=copy.deepcopy(original)
  owned.update({'id':qualified[q],'legacy_qid':q,'legacy_declared_version':original.get('version'),'version':None,'version_id':None,'legacy_snapshot_id':qualified[q],'legacy_original_snapshot':original,'snapshot_provenance':'restored_saved_legacy_draft','solution_completeness':'not_verified_complete','historical_current_version_relationship':'unknown'})
  # Existing explicit identity only. No similarity matching or catalog lookup.
  identity=copy.deepcopy(original.get('current_identity'))
  if identity is not None:reference_links[qualified[q]]=identity
  out[qualified[q]]=owned
 return {'id':namespace,'restoration_key':namespace,'source_fingerprint':digest(source),'title':source.get('title'),'ids':[qualified[q] for q in ids],'snapshots':out,'responses':{},'status':'draft','created':restoration_time,'source_type':'restored_legacy_draft','legacy_source_id':old_draft_id,'legacy_metadata':copy.deepcopy(source),'legacy_source_document':{'source_file':doc['source_file'],'source_sha256':doc.get('source_sha256')},'legacy_qid_map':qualified,'current_reference_links':reference_links,'goal':copy.deepcopy(source.get('goal')),'criteria':copy.deepcopy(source.get('criteria')),'minutes':source.get('minutes'),'planned_date':source.get('planned_date'),'restoration_policy':'endpoint authenticates owner; stable ID duplicate returns existing without resetting edits; same key changed source must conflict; CAS append only; current references separate'}

def prepare_session(app,archive,old_id,at):
 value=restore(archive,old_id,at)
 if len(value['ids'])>100 or any(len(q)>100 for q in value['ids']):raise ValueError('too many or oversized archived identifiers')
 snapshots=value['snapshots']
 for q in snapshots.values():
  q.setdefault('node',q.get('primary_node') or 'unknown')
  # The saved question ID is explicit. It links to a current reference without
  # asserting that the saved local version equals the current question version.
  original_id=q['legacy_qid'];current=app.question_by_id.get(original_id)
  if not q.get('current_identity') and current:q['current_identity']={'question_id':original_id,'version_id':current.get('version_id'),'historical_version_relationship':'unknown'}
 metadata={k:copy.deepcopy(v) for k,v in value['legacy_metadata'].items() if k not in ['question_snapshots','question_ids','question_versions','responses','answers']}
 return {'id':value['id'],'title':value['title'],'ids':value['ids'],'snapshots':snapshots,'responses':{},'status':'draft','created':value['created'],'source_type':'restored_legacy_draft',
  'legacy_draft':{'version':1,'source_id':old_id,'source_file':value['legacy_source_document']['source_file'],'source_fingerprint':value['source_fingerprint'],'metadata':metadata}}

def summaries(archive,workspace):
 if not isinstance(archive,dict):return []
 rows=[]
 for doc in archive.get('personal_candidate',{}).get('FilePracticeCandidate',[]):
  for source in doc.get('raw_private_evidence',{}).get('sessions',[]):
   if source.get('status')!='draft':continue
   old_id=source.get('id');key='legacy-draft:'+digest([doc['source_file'],old_id]);existing=next((s for s in workspace.get('sessions',[]) if s['id']==key),None)
   try:restore(archive,old_id,'2000-01-01T00:00:00+00:00');available=True
   except (KeyError,TypeError,ValueError):available=False
   rows.append({'id':old_id,'title':source.get('title') or '旧草稿','question_count':len(source.get('question_ids',[])),'eligible':available,'restored_session_id':existing['id'] if existing else None,'state':existing['status'] if existing else 'archived','source_changed':bool(existing and existing.get('legacy_draft',{}).get('source_fingerprint')!=digest(source))})
 return rows
