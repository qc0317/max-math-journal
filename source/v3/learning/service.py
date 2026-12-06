"""Local synthetic phase06 learning sample, reusing the accepted phase05 security boundary."""
import argparse,contextlib,copy,hashlib,importlib.util,json,os,re,secrets,sqlite3,sys,time
from pathlib import Path
HERE=Path(__file__).resolve().parent
if HERE.name!='learning' or HERE.parent.name!='v3':
 raise RuntimeError('Learning service must be located under v3/learning')
ROOT=HERE.parents[1]
spec=importlib.util.spec_from_file_location('phase05_base',ROOT/'v3/runtime/service.py')
base=importlib.util.module_from_spec(spec);spec.loader.exec_module(base)
REVIEW=ROOT/'reviews/shared-personal-phase06-20261121'

def safe_root(path):
 p=Path(path).resolve()
 allowed=[ROOT/'build/v3-phase06/runtime',REVIEW/'producer/targets',REVIEW/'lei/targets',REVIEW/'lei2/targets']
 if not any(p.is_relative_to(x.resolve()) for x in allowed):raise ValueError('Outside phase06 isolated roots')
 return p

# This replaces only the imported module object inside the phase06 process.
# No phase05 source, state, running process or accepted result is changed.
base.safe_root=safe_root
require=base.require
canon=base.canonical
RESULTS={'correct','partial','wrong','blank','pending','unknown'}

class App(base.App):
 def __init__(self,state_root,seed=False):
  self.catalog=json.loads((ROOT/'v3/learning/fixtures/catalog.json').read_text(encoding='utf-8-sig'))
  self.users=json.loads((ROOT/'v3/learning/fixtures/users.json').read_text(encoding='utf-8-sig'))
  self.versions={}
  for q in self.catalog['questions']+self.catalog.get('versions',[]):
   key=(q['id'],q['version']);q=copy.deepcopy(q);q['version_id']=q['id']+'@'+str(q['version']);self.versions[key]=q
  require(len(self.catalog['questions'])==12)
  for q in self.versions.values():require(q['id'].startswith('DEMO-') and bool(q.get('solution')))
  super().__init__(state_root,seed)
  self.implementation_sha256=hashlib.sha256(Path(__file__).read_bytes()).hexdigest()
  self.component_sha256={str(p.relative_to(ROOT)).replace('\\','/'):hashlib.sha256(p.read_bytes()).hexdigest() for p in [Path(__file__),ROOT/'v3/runtime/service.py',ROOT/'v3/learning/fixtures/catalog.json',ROOT/'v3/learning/fixtures/users.json']}
  with contextlib.closing(self.connect()) as db:
   db.executescript('''CREATE TABLE IF NOT EXISTS learning_workspaces(learner_id TEXT PRIMARY KEY REFERENCES learners(id),revision INTEGER NOT NULL,payload TEXT NOT NULL,updated INTEGER NOT NULL,actor TEXT NOT NULL REFERENCES users(id));
CREATE TABLE IF NOT EXISTS learning_catalog_current(question_id TEXT PRIMARY KEY,version INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS learning_audit(id INTEGER PRIMARY KEY AUTOINCREMENT,learner_id TEXT NOT NULL,actor TEXT NOT NULL,revision INTEGER NOT NULL,payload_sha256 TEXT NOT NULL,at INTEGER NOT NULL);''')
   with base.transaction(db):
    for q in self.catalog['questions']:db.execute('INSERT OR IGNORE INTO learning_catalog_current VALUES(?,?)',(q['id'],q['version']))
    # Seed synthetic fixtures exactly once per account into the isolated target.
    if seed:
     for key in ['a','b']:
      learner='learner-'+key;row=db.execute('SELECT * FROM learners WHERE id=?',(learner,)).fetchone()
      if row and not db.execute('SELECT 1 FROM learning_workspaces WHERE learner_id=?',(learner,)).fetchone():
       w=copy.deepcopy(self.users[key]);w=self.normalize(w,None,row['owner'],seed=True)
       db.execute('INSERT INTO learning_workspaces VALUES(?,?,?,?,?)',(learner,1,canon(w),int(time.time()),row['owner']))
       db.execute('UPDATE learners SET display_name=? WHERE id=?',(w['name'],learner))

 def catalog_view(self,db):
  current={x['question_id']:x['version'] for x in db.execute('SELECT * FROM learning_catalog_current')}
  return {'synthetic_only':True,'questions':[copy.deepcopy(self.versions[(q['id'],current[q['id']])]) for q in self.catalog['questions']],'nodes':self.catalog['nodes'],'topics':self.catalog['topics']}

 def snapshot(self,value,qid,version):
  require(type(version) is int and version>0,422,'invalid_question_version')
  require((qid,version) in self.versions,422,'unknown_question_version')
  q=copy.deepcopy(self.versions[(qid,version)])
  if value is not None:
   # Older prototype snapshots predate the explicit version_id field.
   got=copy.deepcopy(value);require(isinstance(got,dict))
   got.setdefault('version_id',qid+'@'+str(version))
   require(canon(got)==canon(q),422,'snapshot_mismatch')
  return q

 def normalize(self,w,old,actor,seed=False):
  require(isinstance(w,dict) and set(w)=={'name','attempts','sessions','papers','favorites'},422,'invalid_workspace_fields')
  w=copy.deepcopy(w);base.text(w['name'],80)
  for k in ['attempts','sessions','papers','favorites']:require(isinstance(w[k],list) and len(w[k])<=3000,422,'workspace_limit')
  old=old or {'attempts':[],'sessions':[],'papers':[]}
  def unique(rows):
   ids=[]
   for x in rows:
    require(isinstance(x,dict));ids.append(base.text(x.get('id'),100));require(re.fullmatch('[A-Za-z0-9_-]+',ids[-1]) is not None)
   require(len(set(ids))==len(ids),422,'duplicate_id');return {x['id']:x for x in rows}
  attempts=unique(w['attempts']);sessions=unique(w['sessions']);papers=unique(w['papers'])
  old_attempts={x['id']:x for x in old['attempts']};old_sessions={x['id']:x for x in old['sessions']};old_papers={x['id']:x for x in old['papers']}
  for prev,cur in [(old_attempts,attempts),(old_sessions,sessions),(old_papers,papers)]:require(set(prev)<=set(cur),409,'history_deletion_forbidden')
  for sid,s in sessions.items():
   require(set(s)<={'id','title','ids','snapshots','responses','status','created','started','completed','retest','source_type'},422,'invalid_session_fields')
   base.text(s.get('title'),100);require(base.timestamp(s.get('created')) is not None,422,'creation_time_required');require(s.get('status') in ['draft','active','completed'])
   ids=s.get('ids');require(isinstance(ids,list) and 1<=len(ids)<=100 and len(set(ids))==len(ids))
   require(isinstance(s.get('snapshots'),dict) and set(s['snapshots'])==set(ids))
   require(isinstance(s.get('responses'),dict) and set(s['responses'])<=set(ids))
   for qid in ids:
    q=s['snapshots'][qid];s['snapshots'][qid]=self.snapshot(q,qid,q.get('version'))
   previous=old_sessions.get(sid)
   if previous:
    if previous['status']=='completed':require(canon(previous)==canon(s),409,'completed_session_immutable')
    for k in ['id','title','ids','snapshots','created','retest','source_type']:require(canon(previous.get(k))==canon(s.get(k)),409,'session_definition_immutable')
    if previous['status']=='active':require(s['status']!='draft',409,'session_state_regression')
    for qid,r in previous['responses'].items():
     if r.get('hint'):require(s['responses'].get(qid,{}).get('hint') is True,409,'hint_history_immutable')
   for qid,r in s['responses'].items():
    require(isinstance(r,dict) and set(r)<={'answer','result','independent','hint'},422,'invalid_response')
    base.text(r.get('answer',''),20000,0);require(r.get('result','pending') in RESULTS)
    require(isinstance(r.get('hint',False),bool) and isinstance(r.get('independent',False),bool))
    if previous and previous['responses'].get(qid,{}).get('hint'):require(r.get('hint') is True,409,'hint_history_immutable')
    require(not r.get('hint') or not r.get('independent'),422,'hint_cannot_be_independent')
   if s['status']=='completed':
    require(base.timestamp(s.get('completed')) is not None,422,'completion_time_required');require(set(s['responses'])==set(ids) and all(s['responses'][q].get('result') not in ['pending','unknown',None] for q in ids),422,'unfinished_session')
  for pid,p in papers.items():
   require(set(p)<={'id','title','date','ids','earned','max','snapshots','source_type','assessment_method'},422,'invalid_paper_fields')
   base.text(p.get('title'),120);require(isinstance(p.get('ids'),list) and 1<=len(p['ids'])<=100)
   require(len(set(p['ids']))==len(p['ids']))
   snaps=p.setdefault('snapshots',{})
   if isinstance(snaps,list):snaps={q['id']:q for q in snaps};p['snapshots']=snaps
   require(isinstance(snaps,dict) and set(snaps)<=set(p['ids']),422,'invalid_paper_snapshots')
   for qid in p['ids']:
    q=snaps.get(qid);version=q.get('version',1) if q else 1;snaps[qid]=self.snapshot(q,qid,version)
   p.setdefault('source_type','synthetic_school_paper');p.setdefault('assessment_method','synthetic_import' if seed else 'self')
   if pid in old_papers:require(canon(p)==canon(old_papers[pid]),409,'paper_history_immutable')
  for aid,a in attempts.items():
   require(set(a)<={'id','qid','version','version_id','result','answer','at','independent','hint','kind','type','parent','session','paper','earned','max','question_snapshot','method','assessment_method','verification_scope','process_review_status','independence_status','actor_account_id','recorded_at','source_type'},422,'invalid_attempt_fields')
   qid=base.text(a.get('qid'),100);require(any(k[0]==qid for k in self.versions),422,'unknown_question')
   base.text(a.get('answer',''),20000,0);require(base.timestamp(a.get('at')) is not None,422,'attempt_time_required')
   if a.get('type')=='correction':
    parent=attempts.get(a.get('parent'));require(parent and parent.get('type')!='correction' and parent['qid']==qid,422,'invalid_correction_parent')
    a.setdefault('version',parent.get('version',1))
   else:
    require(a.get('result') in RESULTS);require(isinstance(a.get('independent',False),bool) and isinstance(a.get('hint',False),bool))
    require(not a.get('hint') or not a.get('independent'),422,'hint_cannot_be_independent')
   a.setdefault('version',1);require(a.get('version_id',qid+'@'+str(a['version']))==qid+'@'+str(a['version']),422,'version_id_mismatch');a['question_snapshot']=self.snapshot(a.get('question_snapshot'),qid,a['version'])
   for key,rows in [('session',sessions),('paper',papers)]:
    if a.get(key):require(a[key] in rows and qid in rows[a[key]]['ids'],422,'invalid_parent_reference')
   if a.get('session'):
    s=sessions[a['session']];require(s['status']=='completed' and canon(a['question_snapshot'])==canon(s['snapshots'][qid]),422,'attempt_session_mismatch')
    r=s['responses'][qid]
    for k in ['answer','result','independent','hint']:require(a.get(k)==r.get(k),422,'attempt_response_mismatch')
   previous=old_attempts.get(aid)
   if not previous and not seed:
    require(a.get('method','self')=='self' and a.get('assessment_method','self')=='self',422,'self_assessment_only')
    require(a.get('verification_scope','answer_only') in ['answer_only','unreviewed'] and a.get('process_review_status','unreviewed')=='unreviewed',422,'process_not_verified')
    require(a.get('actor_account_id',actor)==actor,422,'actor_derived')
    a.update(method='self',assessment_method='self',verification_scope='answer_only',process_review_status='unreviewed',actor_account_id=actor,recorded_at=int(time.time()),independence_status='self_reported' if a.get('independent') else 'not_asserted')
   if previous:
    # A retry after an acknowledgement was lost may lack server-added metadata.
    for k in ['method','assessment_method','verification_scope','process_review_status','actor_account_id','recorded_at','independence_status']:
     if k in previous:a.setdefault(k,previous[k])
    require(canon(a)==canon(previous),409,'attempt_history_immutable')
  for sid,s in sessions.items():
   if s['status']=='completed':
    rows=[a for a in w['attempts'] if a.get('session')==sid and a.get('type')!='correction']
    require(len(rows)==len(s['ids']) and {a['qid'] for a in rows}==set(s['ids']),422,'session_attempts_incomplete')
  require(len(set(w['favorites']))==len(w['favorites']) and all((q,1) in self.versions for q in w['favorites']))
  return w


# Keep the first view free of original answers, worked solutions, attachments and write state.
FIRST_ATTEMPT_FIELDS = ('id','qid','version','type','kind','paper','session','at','result',
                        'independent','hint','max','earned','points_lost','method','legacy_entity_id')
FIRST_PAPER_FIELDS = ('id','title','name','ids','date','session_id','earned','max','total_score','legacy_entity_id')
FIRST_SESSION_FIELDS = ('id','title','ids','status','created','started','completed','retest','source_type')
FIRST_PROMPT_FIELDS = ('id','title','statement','node','primary_node','grade','version','version_id')

def first_fields(row, fields):
 return {key:row[key] for key in fields if key in row}

def workspace_first_view(workspace):
 attempts=[]
 for row in workspace['attempts']:
  item=first_fields(row,FIRST_ATTEMPT_FIELDS)
  snapshot=row.get('question_snapshot')
  if isinstance(snapshot,dict):
   item['question_preview']=first_fields(snapshot,FIRST_PROMPT_FIELDS)
   node=(snapshot.get('knowledge') or {}).get('primary') if isinstance(snapshot.get('knowledge'),dict) else None
   if node and not item['question_preview'].get('node'):
    item['question_preview']['knowledge']={'primary':node}
  attempts.append(item)
 sessions=[]
 for row in workspace['sessions']:
  item=first_fields(row,FIRST_SESSION_FIELDS)
  item['answered_count']=sum(bool(str(r.get('answer') or '').strip()) for r in (row.get('responses') or {}).values())
  sessions.append(item)
 return {'name':workspace.get('name'), 'attempts':attempts,
         'papers':[first_fields(row,FIRST_PAPER_FIELDS) for row in workspace['papers']],
         'sessions':sessions}

def workspace_transport(workspace):
 # Identify equal snapshots by all fields, never by question ID or version labels alone.
 pool, seen = [], {}
 original_bytes = 0
 unique_bytes = 0
 def ref(snapshot):
  nonlocal original_bytes, unique_bytes
  if not isinstance(snapshot,dict):return snapshot
  key=canon(snapshot)
  original_bytes+=len(key)
  index=seen.get(key)
  if index is None:
   index=len(pool);seen[key]=index;pool.append(snapshot);unique_bytes+=len(key)
  return {'snapshot_ref':index}
 def attempt(row):
  snapshot=row.get('question_snapshot')
  return {**row,'question_snapshot':ref(snapshot)} if isinstance(snapshot,dict) else row
 def paper(row):
  snapshots=row.get('snapshots')
  return {**row,'snapshots':{key:ref(value) for key,value in snapshots.items()}} if isinstance(snapshots,dict) else row
 packed={**workspace,'attempts':[attempt(row) for row in workspace['attempts']],
  'papers':[paper(row) for row in workspace['papers']],
  'sessions':[paper(row) for row in workspace['sessions']]}
 # Small or mostly unique workspaces retain the original response.
 if original_bytes-unique_bytes<max(16384,original_bytes//5):return {'workspace':workspace}
 return {'workspace_encoding':'snapshot-pool-v1','packed_workspace':packed,'snapshot_pool':pool}

class Handler(base.Handler):
 def common_headers(self):
  self.send_header('Cache-Control','no-store, private')
  self.send_header('X-Content-Type-Options','nosniff')
  self.send_header('Cross-Origin-Resource-Policy','same-origin')
  self.send_header('Referrer-Policy','no-referrer')
  self.send_header('X-Frame-Options','DENY')
  # The approved original uses inline widths for knowledge bars; script remains self-only.
  self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob:; frame-src blob:; object-src 'none'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'")
  if getattr(self,'user',None):
   self.send_header('X-Auth-Epoch',str(self.user['epoch']))
   self.send_header('X-Authorization-Version',str(self.response_version if self.response_version is not None else self.app.version(self.db)))

 def route(self,path):
  read=self.command in ['GET','HEAD']
  if read and path=='/health':return self.reply({'ok':True,'schema':'phase06-learning-v1','synthetic_only':True,'implementation_sha256':self.app.implementation_sha256,'component_sha256':self.app.component_sha256})
  if read and path in ['/app','/app/','/app/index.html','/app/app.js','/app/style.css','/app/logo.png']:
   name='index.html' if path in ['/app','/app/'] else path.split('/')[-1];p=ROOT/'v3/learning/web'/name
   require(p.is_file(),503,'frontend_pending');mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png'}[p.suffix]
   return self.reply(p.read_bytes(),mime=mime)
  if read and path=='/api/v1/learning/catalog':return self.reply(self.app.catalog_view(self.db))
  match=re.fullmatch('/api/v1/learners/([A-Za-z0-9_-]+)/workspace',path)
  if match:
   require(read or self.command=='PUT',405,'method_not_allowed')
   user=self.authenticate(write=not read);learner=match.group(1);self.app.permitted(self.db,user,learner,'records:read' if read else 'records:write')
   row=self.db.execute('SELECT * FROM learning_workspaces WHERE learner_id=?',(learner,)).fetchone()
   name=self.db.execute('SELECT display_name FROM learners WHERE id=?',(learner,)).fetchone()['display_name']
   old=json.loads(row['payload']) if row else {'name':name,'attempts':[],'sessions':[],'papers':[],'favorites':[]};revision=row['revision'] if row else 0
   if not read:
    body=self.input();require(set(body)=={'workspace','expected_revision'},422,'invalid_write_fields')
    require(self.query.get('format')!=['first-view-v1'],422,'read_only_workspace_view')
    expected=body['expected_revision'];require(type(expected) is int and expected>=0)
    w=self.app.normalize(body['workspace'],old,user['id'])
    if canon(w)!=canon(old):
     require(expected==revision,409,'stale_revision');revision+=1
     self.db.execute('INSERT INTO learning_workspaces VALUES(?,?,?,?,?) ON CONFLICT(learner_id) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,updated=excluded.updated,actor=excluded.actor',(learner,revision,canon(w),int(time.time()),user['id']))
     self.db.execute('INSERT INTO learning_audit(learner_id,actor,revision,payload_sha256,at) VALUES(?,?,?,?,?)',(learner,user['id'],revision,base.digest(canon(w)),int(time.time())))
     old=w
   if read and self.query.get('format')==['first-view-v1']:
    encoding={'workspace_encoding':'first-view-v1','first_view':workspace_first_view(old)}
   else:
    encoding=workspace_transport(old) if read and self.query.get('format')==['snapshot-pool-v1'] else {'workspace':old}
   return self.reply({**encoding,'revision':revision,'learner_id':learner,'synthetic_only':True},headers={'ETag':'"'+str(revision)+'"'})
  return super().route(path)

def main():
 p=argparse.ArgumentParser(description=__doc__);subs=p.add_subparsers(dest='command',required=True)
 s=subs.add_parser('serve');s.add_argument('--state-root',required=True,type=Path);s.add_argument('--port',type=int,default=8786);s.add_argument('--seed-synthetic',action='store_true')
 c=subs.add_parser('catalog-use');c.add_argument('--state-root',required=True,type=Path);c.add_argument('--question-id',required=True);c.add_argument('--version',required=True,type=int)
 args=p.parse_args();app=App(args.state_root,getattr(args,'seed_synthetic',False))
 if args.command=='catalog-use':
  require((args.question_id,args.version) in app.versions,422,'unknown_version')
  with contextlib.closing(app.connect()) as db,base.transaction(db):db.execute('UPDATE learning_catalog_current SET version=? WHERE question_id=?',(args.version,args.question_id))
  print(json.dumps({'question_id':args.question_id,'current_version':args.version}));return
 server=base.LoopbackServer(('127.0.0.1',args.port),Handler);server.daemon_threads=True;server.app=app
 info={'pid':os.getpid(),'base_url':'http://127.0.0.1:'+str(server.server_port),'state_root':str(app.root),'schema':'phase06-learning-v1','synthetic_only':True,'implementation_sha256':app.implementation_sha256,'component_sha256':app.component_sha256}
 (app.root/'process.json').write_text(json.dumps(info,indent=2)+'\n',encoding='utf-8');print(json.dumps({k:info[k] for k in ['pid','base_url','schema']}),flush=True)
 try:server.serve_forever()
 finally:server.server_close()

if __name__=='__main__':main()
