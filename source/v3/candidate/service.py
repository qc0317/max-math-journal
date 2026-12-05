"""Isolated phase07 candidate: catalog, protected archive and managed local accounts."""
import argparse,contextlib,copy,gzip,hashlib,hmac,importlib.util,json,mimetypes,os,re,secrets,sqlite3,sys,time,unicodedata
from html import escape as escape_html
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import quote
HERE=Path(__file__).resolve().parent
if HERE.name != 'candidate' or HERE.parent.name != 'v3':
 raise RuntimeError('Expected candidate service at v3/candidate/service.py')
ROOT=HERE.parents[1]
intake_spec=importlib.util.spec_from_file_location('candidate_school_intake',HERE/'school_intake.py');school_intake=importlib.util.module_from_spec(intake_spec);intake_spec.loader.exec_module(school_intake)
account_spec=importlib.util.spec_from_file_location('candidate_account_lifecycle',HERE/'account_lifecycle.py');account_lifecycle=importlib.util.module_from_spec(account_spec);account_spec.loader.exec_module(account_lifecycle)
choice_spec=importlib.util.spec_from_file_location('candidate_choice_projection',HERE/'choice_projection.py');choice_projection=importlib.util.module_from_spec(choice_spec);choice_spec.loader.exec_module(choice_projection)
spec=importlib.util.spec_from_file_location('accepted_phase06',ROOT/'v3/learning/service.py');learning=importlib.util.module_from_spec(spec);spec.loader.exec_module(learning)
base=learning.base
paper_spec=importlib.util.spec_from_file_location('candidate_papers',HERE/'papers.py');paper_views=importlib.util.module_from_spec(paper_spec);paper_spec.loader.exec_module(paper_views)
flow_spec=importlib.util.spec_from_file_location('candidate_answer_flow',HERE/'answer_flow.py');answer_flows=importlib.util.module_from_spec(flow_spec);flow_spec.loader.exec_module(answer_flows)
legacy_spec=importlib.util.spec_from_file_location('candidate_legacy_restore',HERE/'legacy_restore.py');legacy_drafts=importlib.util.module_from_spec(legacy_spec);legacy_spec.loader.exec_module(legacy_drafts)
composer_spec=importlib.util.spec_from_file_location('candidate_composer_tools',HERE/'composer_tools.py');composer_tools=importlib.util.module_from_spec(composer_spec);composer_spec.loader.exec_module(composer_tools)
exam_spec=importlib.util.spec_from_file_location('candidate_auto_exam',HERE/'auto_exam.py');auto_exams=importlib.util.module_from_spec(exam_spec);exam_spec.loader.exec_module(auto_exams)
social_spec=importlib.util.spec_from_file_location('candidate_social_routes',HERE/'social_routes.py');social_routes=importlib.util.module_from_spec(social_spec);social_spec.loader.exec_module(social_routes)
projection_spec=importlib.util.spec_from_file_location('candidate_social_projection',HERE/'social_projection.py');social_projection=importlib.util.module_from_spec(projection_spec);projection_spec.loader.exec_module(social_projection)
library_spec=importlib.util.spec_from_file_location('candidate_composer_library',HERE/'composer_library.py');composer_library=importlib.util.module_from_spec(library_spec);library_spec.loader.exec_module(composer_library)
difficulty_spec=importlib.util.spec_from_file_location('candidate_difficulty_labels',HERE/'difficulty_labels.py')
difficulty_labels=importlib.util.module_from_spec(difficulty_spec);difficulty_spec.loader.exec_module(difficulty_labels)
REVIEW=ROOT/'reviews/shared-personal-phase07-20261121'
DATA=ROOT/'build/v3-phase07/data'
ASSETS=ROOT/'build/v3-phase07/assets'

def safe_root(path):
 p=Path(path).resolve();allowed=[ROOT/'build/v3-phase07/runtime',REVIEW/'producer/targets',REVIEW/'lei/targets',REVIEW/'lei2/targets']
 if not any(p.is_relative_to(x.resolve()) for x in allowed):raise ValueError('Outside phase07 isolated roots')
 return p
base.safe_root=safe_root
base.COOKIE='shiji_candidate_sid'
require=base.require
canon=base.canonical
RESULTS=learning.RESULTS
USERNAME=re.compile(r'[A-Za-z][A-Za-z0-9_.-]{2,39}')
PRIMARY_LEARNER_ID=re.compile(r'[A-Za-z0-9][A-Za-z0-9_-]{0,127}')
# Persisted visibility enum. Existing asset registries use this literal.
PRIMARY_PRIVATE_VISIBILITY='hiyamax_private'


def primary_init_config():
    """Load explicit protected-primary bootstrap settings from the local operator."""
    username = os.environ.get('SHIJI_PRIMARY_USERNAME', '')
    if USERNAME.fullmatch(username) is None:
        raise ValueError('Set SHIJI_PRIMARY_USERNAME to a valid account username.')

    display_name = os.environ.get('SHIJI_PRIMARY_DISPLAY_NAME', '')
    if (not 1 <= len(display_name) <= 80 or display_name.strip() != display_name
            or any(unicodedata.category(char).startswith('C') for char in display_name)):
        raise ValueError('Set SHIJI_PRIMARY_DISPLAY_NAME to a valid display name.')

    learner_id = os.environ.get('SHIJI_PRIMARY_LEARNER_ID', '')
    if PRIMARY_LEARNER_ID.fullmatch(learner_id) is None:
        raise ValueError('Set SHIJI_PRIMARY_LEARNER_ID to a valid learner ID.')

    counts = {}
    for field, variable in (
        ('expected_attempts', 'SHIJI_PRIMARY_EXPECTED_ATTEMPTS'),
        ('expected_papers', 'SHIJI_PRIMARY_EXPECTED_PAPERS'),
    ):
        value = os.environ.get(variable, '')
        if re.fullmatch(r'0|[1-9][0-9]{0,8}', value) is None:
            raise ValueError(f'Set {variable} to the expected nonnegative decimal count.')
        counts[field] = int(value)
    return {'username':username.lower(), 'display_name':display_name,
            'learner_id':learner_id, **counts}

def read_json(p):return json.loads(p.read_text(encoding='utf-8-sig'))
def file_sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()


def passive_svg(payload):
 """Only fixed SVG graphics and embedded raster images; never active documents."""
 try:
  text=payload.decode('utf-8-sig')
  if '<!DOCTYPE' in text.upper() or '<!ENTITY' in text.upper():return False
  text=re.sub(r'^\s*<\?xml[^?]*\?>','',text,count=1)
  if '<?' in text:return False
  root=ET.fromstring(text)
  ns='{http://www.w3.org/2000/svg}'
  tags=set('svg title desc path g circle text rect line polygon defs marker tspan image polyline clipPath ellipse'.split())
  attrs=set('width height viewBox d stroke fill stroke-width font-family font-size text-anchor cx cy r x y x1 y1 x2 y2 points role aria-label stroke-linejoin transform id markerWidth markerHeight refX refY orient marker-end stroke-dasharray aria-labelledby dy clip-path font-style paint-order stroke-linecap fill-opacity font-weight marker-start shape-rendering preserveAspectRatio rx ry opacity'.split())
  if root.tag!=ns+'svg':return False
  for node in root.iter():
   if node.tag not in {ns+t for t in tags}:return False
   for key,value in node.attrib.items():
    if key in ('href','{http://www.w3.org/1999/xlink}href'):
     if node.tag!=ns+'image' or not re.fullmatch(r'data:image/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=\s]+',value):return False
    elif key not in attrs:return False
    if 'url(' in value.lower() and not re.fullmatch(r'url\(#[A-Za-z0-9_.:-]+\)',value):return False
  return True
 except (UnicodeError,ET.ParseError,ValueError):return False


class App(learning.App):
 def __init__(self,state_root):
  self.catalog=read_json(DATA/'catalog.json');self.original_workspace=read_json(DATA/'workspace.json');self.archive=read_json(DATA/'archive.json')
  self.binding=read_json(DATA/'owner-binding.json');self.historical=read_json(DATA/'historical-questions.json')
  self.asset_map=read_json(ASSETS/'asset-map.json');self.asset_registry=self.asset_map['assets'];self.users={}
  self.versions={(q['id'],q['version']):q for q in self.catalog['questions']}
  require(len(self.versions)==len(self.catalog['questions']) and len(self.versions)>15000,422,'catalog_not_complete')
  self.question_by_id={q['id']:q for q in self.catalog['questions']};self.asset_verified={}
  self.input_files=[DATA/n for n in ['catalog.json','workspace.json','archive.json','owner-binding.json','historical-questions.json']]+[ASSETS/'asset-map.json']
  lock=ROOT/'v3/candidate/input-lock.json'
  if lock.exists():
   expected=read_json(lock)['files']
   for p in self.input_files:require(expected.get(p.relative_to(ROOT).as_posix())==file_sha(p),409,'frozen_candidate_changed')
  base.App.__init__(self,state_root,False)
  self.editor_difficulty_path=DATA/'editor-difficulty.json'
  self.editor_difficulty=difficulty_labels.DifficultyLabels.from_path(self.editor_difficulty_path)
  self.preset_path=HERE/'web/preset-papers.json'
  self.implementation_sha256=file_sha(Path(__file__))
  self.component_sha256={p.relative_to(ROOT).as_posix():file_sha(p) for p in self.input_files+[Path(__file__),HERE/'papers.py',HERE/'answer_flow.py',HERE/'legacy_restore.py',HERE/'composer_tools.py',HERE/'composer_library.py',HERE/'difficulty_labels.py',HERE/'auto_exam.py',HERE/'exam-blueprints.json',HERE/'social_routes.py',HERE/'social_projection.py',HERE/'web/preset-papers.json',ROOT/'v3/learning/service.py',ROOT/'v3/runtime/service.py']}
  self.component_sha256['v3/runtime/http_boundary.py']=file_sha(ROOT/'v3/runtime/http_boundary.py')
  if self.editor_difficulty.sha256:
   self.component_sha256[self.editor_difficulty_path.relative_to(ROOT).as_posix()]=self.editor_difficulty.sha256
  with contextlib.closing(self.connect()) as db:
   db.executescript('''CREATE TABLE IF NOT EXISTS learning_workspaces(learner_id TEXT PRIMARY KEY REFERENCES learners(id),revision INTEGER NOT NULL,payload TEXT NOT NULL,updated INTEGER NOT NULL,actor TEXT NOT NULL REFERENCES users(id));
CREATE TABLE IF NOT EXISTS learning_catalog_current(question_id TEXT PRIMARY KEY,version INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS learning_audit(id INTEGER PRIMARY KEY AUTOINCREMENT,learner_id TEXT NOT NULL,actor TEXT NOT NULL,revision INTEGER NOT NULL,payload_sha256 TEXT NOT NULL,at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS candidate_profiles(user_id TEXT PRIMARY KEY REFERENCES users(id),username TEXT UNIQUE NOT NULL,display_name TEXT NOT NULL,protected_primary INTEGER NOT NULL DEFAULT 0,created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS candidate_archive(learner_id TEXT PRIMARY KEY REFERENCES learners(id),payload TEXT NOT NULL,payload_sha256 TEXT NOT NULL,binding TEXT NOT NULL,created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS candidate_account_audit(id INTEGER PRIMARY KEY AUTOINCREMENT,actor TEXT NOT NULL,subject TEXT NOT NULL,operation TEXT NOT NULL,created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS candidate_training_imports(learner_id TEXT NOT NULL REFERENCES learners(id),fingerprint TEXT NOT NULL,source TEXT NOT NULL,summary TEXT NOT NULL,actor TEXT NOT NULL REFERENCES users(id),created INTEGER NOT NULL,PRIMARY KEY(learner_id,fingerprint));
CREATE TABLE IF NOT EXISTS candidate_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);''')
   db.executescript(account_lifecycle.SQL_SCHEMA)
   self._account_require=require
   self.component_sha256['v3/candidate/account_lifecycle.py']=file_sha(HERE/'account_lifecycle.py')
   db.executescript(social_routes.SQL_SCHEMA)
   db.executescript(composer_library.SQL_SCHEMA)
   school_intake.migrate(db)
   self.component_sha256['v3/candidate/school_intake.py']=file_sha(HERE/'school_intake.py')
   self.component_sha256['v3/candidate/school_intake_operator.py']=file_sha(HERE/'school_intake_operator.py')
   self.option_projection=choice_projection.ChoiceProjection(HERE/'option-projections.json')
   self.component_sha256['v3/candidate/choice_projection.py']=file_sha(HERE/'choice_projection.py')
   self.component_sha256['v3/candidate/option-projections.json']=file_sha(HERE/'option-projections.json')

 def project_publication(self,session,metadata):
  try:
   value=social_projection.project(self,session,metadata)
   for q in value['questions']:
    for r in q.get('figure_refs',[]):require(self.asset_registry[r['asset_id']].get('mime') in ['image/png','image/jpeg','image/webp','image/svg','image/svg+xml'],422,'publication_figure_not_displayable')
   return value
  except (ValueError,TypeError,KeyError):raise base.APIError(422,'invalid_publication_definition')

 def primary(self,db,user_id):
  r=db.execute('SELECT protected_primary FROM candidate_profiles WHERE user_id=?',(user_id,)).fetchone();return bool(r and r[0])

 def primary_learner(self,db):
  row=db.execute('SELECT l.id FROM learners l JOIN candidate_profiles p ON l.owner=p.user_id WHERE p.protected_primary=1').fetchone()
  require(row is not None,503,'primary_not_initialized');return row[0]

 def create_account(self,db,username,password,display_name,primary=False,*,primary_learner_id=None):
  require(isinstance(username,str) and USERNAME.fullmatch(username) is not None,422,'invalid_username')
  if primary:
   require(isinstance(primary_learner_id,str) and PRIMARY_LEARNER_ID.fullmatch(primary_learner_id) is not None,422,'invalid_primary_learner_id')
  username=username.lower();base.text(password,1024,1 if primary else 12);base.text(display_name,80)
  uid=base.new_id('account');salt=secrets.token_bytes(16)
  db.execute('INSERT INTO users(id,email,salt,password_hash,role) VALUES(?,?,?,?,?)',(uid,username,salt,self.password_hash(password,salt),'admin' if primary else 'member'))
  learner=primary_learner_id if primary else base.new_id('learner')
  db.execute('INSERT INTO learners VALUES(?,?,?)',(learner,uid,display_name))
  db.execute('INSERT INTO candidate_profiles VALUES(?,?,?,?,?)',(uid,username,display_name,int(primary),int(time.time())))
  self.bump(db);return uid,learner

 def init_primary(self,password,config=None):
  with contextlib.closing(self.connect()) as db,base.transaction(db):
   row=db.execute('SELECT * FROM candidate_profiles WHERE protected_primary=1').fetchone()
   if row:return {'status':'already_initialized_not_reset','username':row['username']}
   require(not db.execute('SELECT 1 FROM users LIMIT 1').fetchone(),409,'nonempty_target_refused')
   if config is None:config=primary_init_config()
   w=copy.deepcopy(self.original_workspace);require(set(w)<= {'name','attempts','sessions','papers','favorites','imported_history_sessions'} and all(k in w for k in ['name','attempts','sessions','papers','favorites']),422,'workspace_schema')
   require(all(isinstance(w[k],list) for k in ('attempts','sessions','papers','favorites')),422,'workspace_schema')
   attempt_count,paper_count=len(w['attempts']),len(w['papers'])
   require(attempt_count==config['expected_attempts'] and paper_count==config['expected_papers'],422,'history_counts')
   require(all(a.get('legacy_entity_id') for a in w['attempts']) and all(a.get('version') is None for a in w['attempts']),422,'historical_versions_not_unknown')
   username,display_name=config['username'],config['display_name']
   uid,learner=self.create_account(db,username,password,display_name,True,primary_learner_id=config['learner_id'])
   w['name']=display_name
   db.execute('INSERT INTO learning_workspaces VALUES(?,?,?,?,?)',(learner,1,canon(w),int(time.time()),uid))
   # The current ownership authorization is stored separately from original null actor/owner fields.
   binding={'learner_id':learner,'account_id':uid,'username':username,'user_authorization':self.binding,'original_fact_ids_unchanged':True}
   db.execute('INSERT INTO candidate_archive VALUES(?,?,?,?,?)',(learner,canon(self.archive),base.digest(canon(self.archive)),canon(binding),int(time.time())))
   db.execute('INSERT INTO candidate_meta VALUES(?,?)',('bundle_fingerprint',base.digest(canon(self.component_sha256))))
   db.execute('INSERT INTO candidate_account_audit(actor,subject,operation,created) VALUES(?,?,?,?)',(uid,uid,'explicit_user_authorized_legacy_binding',int(time.time())))
   return {'status':'initialized','username':username,'learner_id':learner,'historical_papers':paper_count,'historical_attempts':attempt_count,'password_emitted':False}

 def context(self,db,user,raw_token):
  value=base.App.context(self,db,user,raw_token)
  row=db.execute('SELECT * FROM candidate_profiles WHERE user_id=?',(user['id'],)).fetchone()
  if row:value['account'].update(username=row['username'],display_name=row['display_name'],protected_primary=bool(row['protected_primary']))
  return value

 def question_visible(self,db,user,q):
  owner=q.get('private_owner_learner_id')
  if not owner and q.get('source',{}).get('kind') in ['exam','exam_scan']:owner=self.primary_learner(db)
  if not owner:return True
  if user is None:return False
  try:self.permitted(db,user,owner,'records:read');return True
  except base.APIError:return False

 def display_grade(self,q):
  if q.get('grade'):return q['grade']
  # Explicit source metadata is a display projection; canonical snapshots stay unchanged.
  tagged=q.get('tags',{}).get('grade',[])
  if isinstance(tagged,str):tagged=[tagged]
  aliases={str(n)+'年级':c+'年级' for n,c in zip(range(6,10),'六七八九')}
  aliases.update({c+'年级':c+'年级' for c in '六七八九'})
  grades={aliases[x] for x in tagged if isinstance(x,str) and x in aliases} if isinstance(tagged,list) else set()
  if len(grades)==1:return next(iter(grades))
  if len(grades)>1:return None
  text=str(q.get('source_label',''))+' '+str(q.get('source',{}).get('source_file',''))+' '+str(q.get('source',{}).get('grade',''))
  match=re.search(r'([六七八九6-9])年级',text)
  return ({'6':'六','7':'七','8':'八','9':'九'}.get(match[1],match[1])+'年级') if match else None

 def public_content(self):
  # Public learning definitions only; original school exams and all personal facts stay private.
  if not hasattr(self,'public_question_map'):
   visible={};assets=set()
   for q in self.catalog['questions']:
    if q.get('private_owner_learner_id') or q.get('source',{}).get('kind') in ['exam','exam_scan'] or q.get('readiness')!='ready' or not q.get('projection',{}).get('groupable'):continue
    refs=[r for r in q.get('figure_refs',[]) if r.get('purpose') in ['question_figure_candidate','solution_figure_candidate']]
    if any(self.asset_registry.get(r.get('asset_id'),{}).get('visibility')!='controlled_shared' or not self.asset_registry.get(r.get('asset_id'),{}).get('relative_blob') for r in refs):continue
    visible[q['id']]=q;assets.update(r['asset_id'] for r in refs)
   self.public_asset_ids=assets;self.public_question_map=visible
  return self.public_question_map

 def public_asset_info(self,asset_id):
  self.public_content();a=self.asset_registry.get(asset_id,{})
  if asset_id not in self.public_asset_ids or a.get('visibility')!='controlled_shared':return {'id':asset_id,'available':False,'reason':'not_public'}
  return {'id':asset_id,'available':True,'mime':a.get('mime'),'url':'/api/v1/public/assets/'+quote(asset_id,safe=''),'content_sha256':a.get('sha256')}

 def editor_difficulty_fields(self,q):
  level=self.editor_difficulty.level_for(q)
  if level is None or q['id'] not in self.public_content():return {}
  return {'editor_difficulty':level}

 def question_catalog_entry(self,q,fields):
  return {**{k:q.get(k) for k in fields},**({'applicability':q['applicability']} if q.get('id')=='TAL6B001G6-65-2-03' and q.get('applicability',{}).get('disposition')=='out_of_grade_scope' else {}),'grade':self.display_grade(q),**self.editor_difficulty_fields(q),**({'source_paper_id':q['source_paper_id']} if q.get('source_paper_id') else {})}

 def public_question(self,q):
  fields=['id','title','node','difficulty','difficulty_status','version','version_id','statement','options','answer','reference_answer','solution','source_label','source_series']
  value=self.question_catalog_entry(q,fields)
  value['figure_refs']=[{'asset_id':r['asset_id'],'purpose':r['purpose']} for r in q.get('figure_refs',[]) if r.get('asset_id') in self.public_asset_ids and r.get('purpose') in ['question_figure_candidate','solution_figure_candidate']]
  return value

 def question_prompt(self,q):
  # A display projection, NEVER a saved canonical question snapshot.
  fields=['id','title','node','difficulty','difficulty_status','version','version_id','statement','options','source_label','source_series']
  value=self.question_catalog_entry(q,fields)
  value['figure_refs']=[{'asset_id':r['asset_id'],'purpose':r['purpose']} for r in q.get('figure_refs',[]) if r.get('asset_id') and r.get('purpose')=='question_figure_candidate']
  return value

 def public_catalog(self):
  values=self.public_content();fields=['id','title','node','difficulty','version','version_id','source_label','source_series']
  return {'questions':[self.question_catalog_entry(q,fields) for q in values.values()],'nodes':self.catalog['nodes'],'topics':[],'requires_login':False,'shared_definition_only':True,'practice_unavailable_ids':[]}

 def preset_bundle(self,unavailable=None,public=False):
  try:return paper_views.bundle(self,unavailable)
  except (ValueError,OSError):raise base.APIError(503,'invalid_preset_bundle')

 def catalog_view(self,db,user=None):
  # This contains metadata, never answers/solutions or personal outcomes.
  fields=['id','title','node','grade','difficulty','version','version_id','source_label','source_series']
  return {'questions':[self.question_catalog_entry(q,fields) for q in self.catalog['questions'] if self.question_visible(db,user,q)],'nodes':self.catalog['nodes'],'topics':self.catalog.get('topics',[]),'counts':self.catalog.get('counts',{}),'controlled_content':True,'requires_login':True}

 def unavailable_questions(self,db,user):
  allowed={'controlled_shared'}
  if self.primary(db,user['id']):allowed.add('quarantine')
  try:self.permitted(db,user,self.primary_learner(db),'assets:read');allowed.add(PRIMARY_PRIVATE_VISIBILITY)
  except base.APIError:pass
  def visible(ref):
   a=self.asset_registry.get(ref.get('asset_id'),{})
   return a.get('visibility') in allowed and bool(a.get('relative_blob'))
  unavailable=set()
  for q in self.catalog['questions']:
   blocked=not self.question_visible(db,user,q) or (bool(q.get('private_owner_learner_id')) and q.get('readiness')!='ready') or any(not visible(x) for x in q.get('figure_refs',[]) if x.get('purpose') in ['question_figure_candidate','solution_figure_candidate'])
   if blocked:
    unavailable.add(q['id'])
    if q.get('private_owner_learner_id') and q.get('legacy_id'):unavailable.add(q['legacy_id'])
  return unavailable

 def snapshot(self,value,qid,version):
  require(type(version) is int and version>0,422,'invalid_question_version');require((qid,version) in self.versions,422,'unknown_question_version')
  q=copy.deepcopy(self.versions[(qid,version)])
  if value is not None:require(isinstance(value,dict) and canon(value)==canon(q),422,'snapshot_mismatch')
  return q

 def private_path_map_for(self,db,user):
  try:self.permitted(db,user,self.primary_learner(db),'records:read')
  except base.APIError:return {}
  return self.asset_map.get('private_path_map',{})

 def asset_info(self,db,user,asset_id):
  a=self.asset_registry.get(asset_id)
  if not isinstance(a,dict):return {'id':asset_id,'available':False,'reason':'not_registered'}
  v=a.get('visibility');allowed=v=='controlled_shared'
  if v=='quarantine':allowed=self.primary(db,user['id'])
  if v==PRIMARY_PRIVATE_VISIBILITY:
   try:self.permitted(db,user,self.primary_learner(db),'assets:read');allowed=True
   except base.APIError:allowed=False
  if not allowed and v!='missing':return {'id':asset_id,'available':False,'reason':'not_authorized'}
  value={'id':asset_id,'available':allowed and bool(a.get('relative_blob')),'filename':a.get('filename'),'mime':a.get('mime'),'size':a.get('size'),'url':'/api/v1/library/assets/'+quote(asset_id,safe='')}
  if value['available']:value['content_sha256']=a.get('sha256')
  if not value['available']:
   value['reason']='legacy_reference_unavailable';alt=a.get('alternative')
   if isinstance(alt,dict) and alt.get('asset_id') and alt['asset_id']!=asset_id:
    linked=self.asset_info(db,user,alt['asset_id'])
    if linked.get('available'):value['alternative']={**linked,'pdf_page':alt.get('pdf_page'),'url':linked['url']+'#page='+str(alt.get('pdf_page',1))}
  return value

 def revoke_user(self,db,uid):
  db.execute('DELETE FROM sessions WHERE user_id=?',(uid,));db.execute('UPDATE users SET epoch=epoch+1 WHERE id=?',(uid,));self.bump(db);account_lifecycle.invalidate_user_tokens(db,uid)

 def verify_password(self,user,password):
  require(isinstance(password,str) and len(password)<=1024,422,'invalid_password')
  require(hmac.compare_digest(user['password_hash'],self.password_hash(password,user['salt'])),403,'current_password_incorrect')

 def normalize(self,w,old,actor,seed=False,trusted_legacy=None,trusted_publication=None,trusted_publication_session=None):
  require(isinstance(w,dict) and set(w)<={'name','attempts','sessions','papers','favorites','imported_history_sessions'},422,'invalid_workspace_fields')
  w=copy.deepcopy(w);base.text(w['name'],80);require(all(k in w for k in ['attempts','sessions','papers','favorites']));require(canon(w.get('imported_history_sessions',[]))==canon((old or {}).get('imported_history_sessions',[])),409,'imported_sessions_immutable')
  for k in ['attempts','sessions','papers','favorites']:require(isinstance(w[k],list) and len(w[k])<=3000,422,'workspace_limit')
  old=old or {'attempts':[],'sessions':[],'papers':[]}
  historical_allowed={a['qid']:a['question_snapshot'] for a in old['attempts'] if a.get('legacy_entity_id') and a.get('question_snapshot')}
  trusted_legacy=trusted_legacy or {}
  trusted_publication=trusted_publication or {}
  if trusted_publication:require(isinstance(trusted_publication_session,str) and not any(x['id']==trusted_publication_session for x in old['sessions']),422,'publication_target_must_be_new_session')
  for prior in old['sessions']:
   for qid,q in prior.get('snapshots',{}).items():
    if isinstance(q,dict) and q.get('version') is None:historical_allowed.setdefault(qid,q)
  published_allowed={}
  for previous in old['sessions']:
   for snapshot in previous.get('snapshots',{}).values():
    if isinstance(snapshot,dict) and snapshot.get('version') is not None:published_allowed[canon(snapshot)]=snapshot
  for previous in old['attempts']:
   snapshot=previous.get('question_snapshot')
   if isinstance(snapshot,dict) and snapshot.get('version') is not None:published_allowed[canon(snapshot)]=snapshot

  def snap(value,qid,version,allow_publication=False):
   if allow_publication:
    expected=trusted_publication.get(qid);require(isinstance(expected,dict) and expected.get('id')==qid and type(version) is int and version==expected.get('version') and canon(value)==canon(expected),422,'publication_snapshot_mismatch')
    for ref in expected.get('figure_refs',[]):
     asset=self.asset_registry.get(ref.get('asset_id'),{});require(ref.get('purpose') in ['question_figure_candidate','solution_figure_candidate'] and asset.get('visibility')=='controlled_shared' and bool(asset.get('relative_blob')),422,'publication_asset_not_public')
    return copy.deepcopy(expected)
   if qid in trusted_legacy.get('snapshots',{}):
    expected=trusted_legacy['snapshots'][qid];require(canon(value)==canon(expected) and version==expected.get('version'),422,'restored_snapshot_mismatch');return copy.deepcopy(expected)
   if version is None:
    expected=historical_allowed.get(qid)
    require(expected is not None and canon(value)==canon(expected),422,'private_historical_snapshot_not_authorized')
    return copy.deepcopy(expected)
   if isinstance(value,dict) and canon(value) in published_allowed:
    require(type(version) is int and value.get('id')==qid and value.get('version')==version,422,'saved_snapshot_identity_mismatch')
    return copy.deepcopy(value)
   return self.snapshot(value,qid,version)

  def unique(rows):
   ids=[]
   for x in rows:
    require(isinstance(x,dict));ids.append(base.text(x.get('id'),100));require(re.fullmatch('[A-Za-z0-9_.:-]+',ids[-1]) is not None)
   require(len(set(ids))==len(ids),422,'duplicate_id');return {x['id']:x for x in rows}
  attempts=unique(w['attempts']);sessions=unique(w['sessions']);papers=unique(w['papers'])
  old_attempts={x['id']:x for x in old['attempts']};old_sessions={x['id']:x for x in old['sessions']};old_papers={x['id']:x for x in old['papers']}
  # Do not create incomplete practice from a definition whose required image is private.
  # Existing facts and snapshots remain readable and immutable.
  with contextlib.closing(self.connect()) as access_db:
   access_user=access_db.execute('SELECT * FROM users WHERE id=?',(actor,)).fetchone()
   require(access_user is not None,403,'not_authorized');unavailable=self.unavailable_questions(access_db,access_user)
  for sid,value in sessions.items():
   if sid not in old_sessions:require(not set(value.get('ids',[]))&unavailable,422,'required_figure_unavailable')
  for pid,value in papers.items():
   if pid not in old_papers:require(not set(value.get('ids',[]))&unavailable,422,'required_figure_unavailable')
  for aid,value in attempts.items():
   if aid not in old_attempts and value.get('type')!='correction':require(value.get('qid') not in unavailable,422,'required_figure_unavailable')

  for prev,cur in [(old_attempts,attempts),(old_sessions,sessions),(old_papers,papers)]:require(set(prev)<=set(cur),409,'history_deletion_forbidden')
  for sid,s in sessions.items():
   require(set(s)<={'id','title','ids','snapshots','responses','status','created','started','completed','retest','source_type','answer_flow','legacy_draft','plan','exam_definition'},422,'invalid_session_fields')
   base.text(s.get('title'),100);require(base.timestamp(s.get('created')) is not None,422,'creation_time_required');require(s.get('status') in ['draft','active','completed'])
   ids=s.get('ids');require(isinstance(ids,list) and 1<=len(ids)<=100 and len(set(ids))==len(ids))
   require(isinstance(s.get('snapshots'),dict) and set(s['snapshots'])==set(ids))
   require(isinstance(s.get('responses'),dict) and set(s['responses'])<=set(ids))
   for qid in ids:
    q=s['snapshots'][qid];s['snapshots'][qid]=snap(q,qid,q.get('version'),allow_publication=sid==trusted_publication_session)
   previous=old_sessions.get(sid)
   if 'exam_definition' in s:
    try:s['exam_definition']=auto_exams.validate_saved(self,s['exam_definition'],ids,s['snapshots'],previous)
    except (ValueError,TypeError,KeyError):raise base.APIError(422,'invalid_auto_exam_definition')
   if 'plan' in s:
    try:s['plan']=composer_tools.validate_plan(s['plan'],[q.get('difficulty') for q in self.catalog['questions'] if type(q.get('difficulty')) in [str,int,float]])
    except (ValueError,TypeError):raise base.APIError(422,'invalid_composer_plan')
    if s['plan'].get('source_draft_id'):require(s['plan']['source_draft_id'] in old_sessions,422,'copy_source_not_owned')
   if s.get('legacy_draft') is not None:
    expected_meta=(previous or trusted_legacy).get('legacy_draft')
    require((previous is not None or sid==trusted_legacy.get('id')) and expected_meta is not None and canon(s['legacy_draft'])==canon(expected_meta),422,'restoration_metadata_server_derived')
   if previous:
    if previous['status']=='completed':require(canon(previous)==canon(s),409,'completed_session_immutable')
    editable=previous['status']=='draft' and not previous['responses'] and not previous.get('answer_flow') and not previous.get('legacy_draft') and s['status']=='draft' and not s['responses'] and not s.get('answer_flow')
    locked=['id','created','retest','source_type','legacy_draft']+([] if editable else ['title','ids','snapshots','plan','exam_definition'])
    for k in locked:require(canon(previous.get(k))==canon(s.get(k)),409,'session_definition_immutable')
    if previous['status']=='active':require(s['status']!='draft',409,'session_state_regression')
    for qid,r in previous['responses'].items():
     if r.get('hint'):require(s['responses'].get(qid,{}).get('hint') is True,409,'hint_history_immutable')
   for qid,r in s['responses'].items():
    require(isinstance(r,dict) and set(r)<={'answer','result','independent','hint'},422,'invalid_response')
    base.text(r.get('answer',''),20000,0);require(r.get('result','pending') in RESULTS)
    require(isinstance(r.get('hint',False),bool) and isinstance(r.get('independent',False),bool))
    if previous and previous['responses'].get(qid,{}).get('hint'):require(r.get('hint') is True,409,'hint_history_immutable')
    require(not r.get('hint') or not r.get('independent'),422,'hint_cannot_be_independent')
   answer_flows.validate(s,previous,require,base)
   if s['status']=='completed':
    require(base.timestamp(s.get('completed')) is not None,422,'completion_time_required');require(set(s['responses'])==set(ids) and all(s['responses'][q].get('result') not in ['pending','unknown',None] for q in ids),422,'unfinished_session')
  for pid,p in papers.items():
   if pid in old_papers and old_papers[pid].get('legacy_entity_id'):
    require(canon(p)==canon(old_papers[pid]),409,'paper_history_immutable');continue
   require(set(p)<={'id','title','date','ids','earned','max','snapshots','source_type','assessment_method'},422,'invalid_paper_fields')
   base.text(p.get('title'),120);require(isinstance(p.get('ids'),list) and 1<=len(p['ids'])<=100)
   require(len(set(p['ids']))==len(p['ids']))
   snaps=p.setdefault('snapshots',{})
   if isinstance(snaps,list):snaps={q['id']:q for q in snaps};p['snapshots']=snaps
   require(isinstance(snaps,dict) and set(snaps)<=set(p['ids']),422,'invalid_paper_snapshots')
   for qid in p['ids']:
    q=snaps.get(qid);version=q.get('version',1) if q else 1;snaps[qid]=snap(q,qid,version)
   p.setdefault('source_type','synthetic_school_paper');p.setdefault('assessment_method','synthetic_import' if seed else 'self')
   if pid in old_papers:require(canon(p)==canon(old_papers[pid]),409,'paper_history_immutable')
  for aid,a in attempts.items():
   if aid in old_attempts and old_attempts[aid].get('legacy_entity_id'):
    require(canon(a)==canon(old_attempts[aid]),409,'attempt_history_immutable');continue
   require(set(a)<={'id','qid','version','version_id','result','answer','at','independent','hint','kind','type','parent','session','paper','earned','max','question_snapshot','method','assessment_method','verification_scope','process_review_status','independence_status','actor_account_id','recorded_at','source_type'},422,'invalid_attempt_fields')
   qid=base.text(a.get('qid'),100);require(any(k[0]==qid for k in self.versions) or qid in historical_allowed,422,'unknown_question')
   base.text(a.get('answer',''),20000,0);require(base.timestamp(a.get('at')) is not None,422,'attempt_time_required')
   if a.get('type')=='correction':
    parent=attempts.get(a.get('parent'));require(parent and parent.get('type')!='correction' and parent['qid']==qid,422,'invalid_correction_parent')
    a.setdefault('version',parent.get('version',1))
   else:
    require(a.get('result') in RESULTS);require(isinstance(a.get('independent',False),bool) and isinstance(a.get('hint',False),bool))
    require(not a.get('hint') or not a.get('independent'),422,'hint_cannot_be_independent')
   a.setdefault('version',1)
   if a.get('type')=='correction' and attempts[a['parent']].get('version') is None:
    require(canon(a.get('question_snapshot'))==canon(attempts[a['parent']]['question_snapshot']),422,'historical_correction_snapshot_mismatch');require(a['version'] is None,422,'historical_version_unknown')
   else:
    a['question_snapshot']=snap(a.get('question_snapshot'),qid,a['version']);require(a.get('version_id',a['question_snapshot']['version_id'])==a['question_snapshot']['version_id'],422,'version_id_mismatch')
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
    a.update(method='self',assessment_method='self',verification_scope='unreviewed' if a.get('type')=='correction' else 'answer_only',process_review_status='unreviewed',actor_account_id=actor,recorded_at=int(time.time()),independence_status='self_reported' if a.get('independent') else 'not_asserted')
   if previous:
    # A retry after an acknowledgement was lost may lack server-added metadata.
    for k in ['method','assessment_method','verification_scope','process_review_status','actor_account_id','recorded_at','independence_status']:
     if k in previous:a.setdefault(k,previous[k])
    require(canon(a)==canon(previous),409,'attempt_history_immutable')
  for sid,s in sessions.items():
   if s['status']=='completed':
    rows=[a for a in w['attempts'] if a.get('session')==sid and a.get('type')!='correction']
    require(len(rows)==len(s['ids']) and {a['qid'] for a in rows}==set(s['ids']),422,'session_attempts_incomplete')
   answer_flows.validate_attempt_ids(s,w['attempts'],require)
  require(len(set(w['favorites']))==len(w['favorites']) and all(q in self.question_by_id for q in w['favorites']))
  return w

class Handler(learning.Handler):
 def input(self,raw=False):
  if hasattr(self,'_forwarded_input'):
   value=self._forwarded_input;del self._forwarded_input;return value
  return super().input(raw)

 def send_json(self,value,status=200,extra=None):
  # Only successful data reads. Authentication and token endpoints remain uncompressed.
  path=getattr(self,'path_only','')
  catalog=path in ('/api/v1/public/catalog','/api/v1/learning/catalog')
  learner_read=self.command in ('GET','HEAD') and bool(getattr(self,'user',None)) and re.fullmatch(r'/api/v1/learners/[A-Za-z0-9_-]+/(workspace|archive|asset-index)',path)
  if status!=200 or not (catalog or learner_read):
   return super().send_json(value,status,extra)
  if getattr(self,'user',None) and isinstance(value,dict):
   value={**value,'auth_epoch':self.user['epoch'],'authorization_version':self.response_version if self.response_version is not None else self.app.version(self.db)}
  payload=json.dumps(value,ensure_ascii=False,separators=(',',':')).encode('utf-8');headers={**(extra or {}),'Vary':'Accept-Encoding'}
  accepted=False
  for item in self.headers.get('Accept-Encoding','').split(','):
   parts=item.strip().lower().split(';')
   if parts[0]!='gzip':continue
   try:accepted=all(float(x.strip()[2:])>0 for x in parts[1:] if x.strip().startswith('q='))
   except ValueError:accepted=False
  if accepted and len(payload)>1024:payload=gzip.compress(payload,compresslevel=5,mtime=0);headers['Content-Encoding']='gzip'
  return self.send_bytes(payload,'application/json; charset=utf-8',status,headers)

 def common_headers(self):
  self.send_header('Cache-Control','no-store, private');self.send_header('X-Content-Type-Options','nosniff');self.send_header('Cross-Origin-Resource-Policy','same-origin');self.send_header('Referrer-Policy','no-referrer')
  asset=bool(re.fullmatch(r'/api/v1/(?:library|public)/assets/[A-Za-z0-9:_-]+',getattr(self,'path_only','')))
  self.send_header('X-Frame-Options','SAMEORIGIN' if asset else 'DENY')
  if getattr(self,'svg_image',False):self.send_header('Content-Security-Policy',"sandbox; default-src 'none'; script-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'")
  else:self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob:; frame-src 'self' blob:; object-src 'none'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors "+("'self'" if asset else "'none'"))
  if getattr(self,'user',None):self.send_header('X-Auth-Epoch',str(self.user['epoch']));self.send_header('X-Authorization-Version',str(self.response_version if self.response_version is not None else self.app.version(self.db)))

 def route(self,path):
  intake=school_intake.route(self,path,require)
  if intake is not None:return intake
  method=self.command;read=method in ['GET','HEAD']
  proxy=getattr(self.server,'http_boundary',None)
  proxied=proxy is not None
  if proxied:
   if read and path=='/api/v1/me/recovery-email':
    self.authenticate()
    return self.reply({'masked_email':None,'verified':False,'mail_mode':'disabled','password_recovery':'administrator'})
   if method=='POST' and path in {'/api/v1/me/recovery-email/request','/api/v1/me/recovery-email/confirm','/api/v1/account/password-reset/request','/api/v1/account/password-reset/confirm'}:
    if path.startswith('/api/v1/me/'):self.authenticate(write=True)
    raise base.APIError(503,'email_recovery_disabled')
  account_result=account_lifecycle.route(self,path)
  if account_result is not None:
   if proxied and method=='POST' and path=='/api/v1/account/invitations':
    value,status,headers,mime=account_result
    return self.reply({**value,'invitation_url':proxy.origin+'/app/'+value['fragment']},status,headers,mime)
   return account_result
  library=composer_library.route(self,path,require,social_projection.share_reason)
  if library is not None:return library
  social=social_routes.route(self,path,read,{'require':require,'canon':canon,'project':lambda app,session,metadata:app.project_publication(session,metadata),'asset_root':ASSETS,'svgcheck':passive_svg,'draft_trashed':composer_library.is_trashed})
  if social is not None:return social
  if read and path=='/api/v1/public/option-projections':return self.reply(self.app.option_projection.index(self.app.public_content()))
  if read and path=='/health':
   if proxied:return self.reply({'ok':True,'schema':'phase07-candidate-v1','mode':'https-proxy'})
   return self.reply({'ok':True,'schema':'phase07-candidate-v1','local_only':True,'implementation_sha256':self.app.implementation_sha256,'component_sha256':self.app.component_sha256,'catalog_count':len(self.app.versions),'editor_difficulty_status':self.app.editor_difficulty.status})
  if read and path in ['/','/app','/app/','/app/index.html','/app/app.js','/app/style.css','/app/math.js','/app/logo.png','/app.js','/style.css','/math.js','/logo.png']:
   name='index.html' if path in ['/','/app','/app/'] else path.split('/')[-1];p=ROOT/'v3/candidate/web'/name;require(p.is_file(),503,'frontend_pending');mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png'}[p.suffix]
   payload=p.read_bytes()
   if proxied and name=='index.html':
    require(payload.count(b'<head>')==1,503,'frontend_origin_unavailable')
    meta=f'<meta name="shiji-public-origin" content="{escape_html(proxy.origin,quote=True)}">'.encode('utf-8')
    payload=payload.replace(b'<head>',b'<head>\n  '+meta,1)
   return self.reply(payload,mime=mime)
  if read and path in ['/app/visual-theme.css','/visual-theme.css','/app/learning-ux.js','/app/learning-ux.css','/app/knowledge-graph.js','/app/d3.v7.9.0.min.js','/learning-ux.js','/learning-ux.css','/knowledge-graph.js','/d3.v7.9.0.min.js']:
   p=ROOT/'v3/candidate/web'/path.split('/')[-1];require(p.is_file(),503,'frontend_pending');return self.reply(p.read_bytes(),mime='text/css; charset=utf-8' if p.suffix=='.css' else 'application/javascript; charset=utf-8')
  if read and path in ['/api/v1/public/exam-blueprints','/api/v1/learning/exam-blueprints','/api/v1/public/exam-candidate','/api/v1/learning/exam-candidate','/api/v1/public/exam-swap','/api/v1/learning/exam-swap'] or method=='POST' and path in ['/api/v1/public/exam-swap','/api/v1/learning/exam-swap']:
   blocked=None
   if '/learning/' in path:
    u=self.authenticate(write=method=='POST');blocked=self.app.unavailable_questions(self.db,u)
   try:
    if path.endswith('/exam-blueprints'):
     return self.reply(auto_exams.rules(self.app,blocked or [],self.query))
    if path.endswith('/exam-candidate'):return self.reply(auto_exams.generate(self.app,self.query,blocked or []))
    if method=='POST':
     b=self.input();require(not self.query and isinstance(b,dict) and set(b)=={'definition','question_id','seed'},422,'invalid_exam_swap_fields');query={'definition':[canon(b['definition'])],'question_id':[b['question_id']],'seed':[b['seed']]}
    else:query=self.query
    return self.reply(auto_exams.swap(self.app,query,blocked or []))
   except auto_exams.ExamError as e:
    code=str(e);status=409 if code in ['exam_blueprint_version_changed','exam_question_version_changed'] else 404 if code=='exam_blueprint_not_found' else 422
    return self.reply({'error':code,'details':e.details},status)
   except (OSError,json.JSONDecodeError):raise base.APIError(503,'exam_registry_unavailable')
  if read and path in ['/api/v1/public/paper-catalog','/api/v1/learning/paper-catalog']:
   blocked=None
   if '/learning/' in path:
    u=self.authenticate();blocked=self.app.unavailable_questions(self.db,u)
   try:return self.reply(paper_views.catalog(self.app,self.query,blocked))
   except ValueError as e:raise base.APIError(422,str(e))
   except OSError:raise base.APIError(503,'paper_catalog_unavailable')
  match=re.fullmatch(r'/api/v1/(public|learning)/papers/([A-Za-z0-9_.:-]+)',path)
  if read and match:
   blocked=None
   if match[1]=='learning':
    u=self.authenticate();blocked=self.app.unavailable_questions(self.db,u)
   versions=self.query.get('version',['']);require(len(versions)==1,422,'invalid_version')
   try:return self.reply(paper_views.detail(self.app,match[2],versions[0],blocked))
   except KeyError:raise base.APIError(404,'paper_not_found')
   except ValueError as e:raise base.APIError(409 if str(e)=='paper_version_changed' else 503,str(e))
   except OSError:raise base.APIError(503,'paper_catalog_unavailable')
  if read and path=='/api/v1/learning/presets':
   u=self.authenticate();return self.reply(self.app.preset_bundle(self.app.unavailable_questions(self.db,u)))
  if read and path=='/api/v1/public/knowledge-nodes':return self.reply({'nodes':self.app.catalog['nodes']})
  if read and path in ('/api/v1/public/catalog-page','/api/v1/learning/catalog-page'):
   raw=self.query.get('page',['1'])
   require(len(raw)==1 and re.fullmatch('[1-9][0-9]{0,5}',raw[0]) is not None,422,'invalid_page')
   signed=path.startswith('/api/v1/learning/')
   u=self.authenticate() if signed else None
   overview=self.app.catalog_view(self.db,u) if signed else self.app.public_catalog()
   rows=overview['questions']
   count=len(rows);page=min(int(raw[0]),max(1,(count+49)//50))
   items=rows[(page-1)*50:page*50]
   blocked=self.app.unavailable_questions(self.db,u) if signed else set()
   return self.reply({'items':items,'count':count,'page':page,'nodes':overview['nodes'],
    'grades':list(dict.fromkeys(q['grade'] for q in rows if q.get('grade'))),
    'sources':sorted({q['source_label'] for q in rows if q.get('source_label') and not q.get('source_paper_id')}),
    'exam_sources':list({q['source_paper_id']:q.get('source_label') for q in rows if q.get('source_paper_id')}.items()),
    'unavailable_ids':[q['id'] for q in items if q['id'] in blocked]})
  if read and path=='/api/v1/public/catalog':return self.reply(self.app.public_catalog())
  if read and path=='/api/v1/public/presets':return self.reply(self.app.preset_bundle(public=True))
  if read and path=='/api/v1/public/search':
   query=self.query.get('q',[''])[0].casefold();require(len(query)<=200,422,'invalid_query');return self.reply({'ids':[q['id'] for q in self.app.public_content().values() if query in (str(q.get('title',''))+' '+str(q.get('statement',''))+' '+str(q.get('source_label',''))+' '+q['id']).casefold()],'query':query})
  match=re.fullmatch(r'/api/v1/public/questions/([A-Za-z0-9_.:()-]+)',path)
  if read and match:
   q=self.app.public_content().get(match[1]);require(q is not None,404,'not_found');prompt=self.query.get('view')==['prompt'];value=self.app.question_prompt(q) if prompt else self.app.public_question(q);return self.reply({'question':value,'question_view':'prompt' if prompt else 'complete',**self.app.option_projection.response(q),'asset_links':[self.app.public_asset_info(r['asset_id']) for r in value['figure_refs']]})
  if read and path=='/api/v1/account/policy':
   policy={'registration':'invitation_only','password_recovery':'administrator' if proxied else 'verified_email','mail_mode':'disabled' if proxied else 'local_simulation','username_login':True,'local_only':True}
   if proxied:policy['public_origin']=proxy.origin
   return self.reply(policy)
  if method=='POST' and path=='/api/v1/session/login':
   b=self.input();require(set(b)<={'username','email','password'},422,'invalid_login_fields');b['email']=b.pop('username',b.get('email',''));self._forwarded_input=b;return base.Handler.route(self,path)
  if method=='POST' and path=='/api/v1/session/logout':
   value,status,headers,mime=base.Handler.route(self,path)
   # Server revocation is authoritative; a late logout response must not expire
   # the newer login cookie issued in another tab in the meantime.
   headers={k:v for k,v in headers.items() if k.lower()!='set-cookie'}
   return value,status,headers,mime
  if method=='POST' and path=='/api/v1/accounts':
   u=self.authenticate(write=True);require(self.app.primary(self.db,u['id']),403,'account_manager_required');b=self.input();require(set(b)=={'username','password','display_name'},422,'invalid_account_fields')
   uid,lid=self.app.create_account(self.db,b['username'],b['password'],b['display_name']);self.db.execute('INSERT INTO candidate_account_audit(actor,subject,operation,created) VALUES(?,?,?,?)',(u['id'],uid,'created_empty_account',int(time.time())));return self.reply({'account_id':uid,'learner_id':lid,'username':b['username'].lower(),'records':0},201)
  if read and path=='/api/v1/accounts':
   u=self.authenticate();require(self.app.primary(self.db,u['id']),403,'account_manager_required');rows=self.db.execute('SELECT u.id,p.username,p.display_name,p.protected_primary,u.status,u.epoch FROM users u JOIN candidate_profiles p ON u.id=p.user_id ORDER BY p.created,p.username').fetchall();return self.reply({'accounts':[dict(x) for x in rows]})
  if method=='POST' and path=='/api/v1/me/password':
   u=self.authenticate(write=True);b=self.input();require(set(b)=={'current_password','new_password'},422,'invalid_password_fields');self.app.verify_password(u,b['current_password']);base.text(b['new_password'],1024,12);salt=secrets.token_bytes(16);self.db.execute('UPDATE users SET salt=?,password_hash=? WHERE id=?',(salt,self.app.password_hash(b['new_password'],salt),u['id']));self.app.revoke_user(self.db,u['id']);self.user=self.db.execute('SELECT * FROM users WHERE id=?',(u['id'],)).fetchone();return self.reply({'ok':True,'login_required':True})
  if method=='PUT' and path=='/api/v1/me/profile':
   u=self.authenticate(write=True);b=self.input();require(set(b)=={'display_name'},422,'invalid_profile_fields');name=base.text(b['display_name'],80);self.db.execute('UPDATE candidate_profiles SET display_name=? WHERE user_id=?',(name,u['id']));return self.reply({'ok':True,'display_name':name})
  match=re.fullmatch(r'/api/v1/accounts/([A-Za-z0-9_-]+)/(status|password|revoke)',path)
  if match and method=='POST':
   u=self.authenticate(write=True);require(self.app.primary(self.db,u['id']),403,'account_manager_required');uid,action=match.groups();require(uid!=u['id'] and not self.app.primary(self.db,uid),409,'primary_account_protected');require(self.db.execute('SELECT 1 FROM users WHERE id=?',(uid,)).fetchone() is not None,404,'not_found');b=self.input();require(set(b)<={'current_password','status','new_password'},422,'invalid_account_fields');self.app.verify_password(u,b.get('current_password'))
   if action=='status':require(b.get('status') in ['active','disabled']);self.db.execute('UPDATE users SET status=? WHERE id=?',(b['status'],uid))
   if action=='password':base.text(b.get('new_password'),1024,12);salt=secrets.token_bytes(16);self.db.execute('UPDATE users SET salt=?,password_hash=? WHERE id=?',(salt,self.app.password_hash(b['new_password'],salt),uid))
   self.app.revoke_user(self.db,uid);self.db.execute('INSERT INTO candidate_account_audit(actor,subject,operation,created) VALUES(?,?,?,?)',(u['id'],uid,action,int(time.time())));return self.reply({'ok':True,'account_id':uid,'operation':action})
  if read and path=='/api/v1/learning/catalog':
   u=self.authenticate();value=self.app.catalog_view(self.db,u);visible_ids={q['id'] for q in value['questions']}|{q['legacy_id'] for q in self.app.catalog['questions'] if q.get('private_owner_learner_id') and q.get('legacy_id') and self.app.question_visible(self.db,u,q)};value['practice_unavailable_ids']=sorted(self.app.unavailable_questions(self.db,u)&visible_ids);return self.reply(value)
  if read and path=='/api/v1/library/search':
   u=self.authenticate();s=self.query.get('q',[''])[0].casefold();require(len(s)<=200)
   ids=[q['id'] for q in self.app.catalog['questions'] if self.app.question_visible(self.db,u,q) and s in (str(q.get('title',''))+' '+str(q.get('statement',''))+' '+str(q.get('source_label',''))+' '+q['id']).casefold()];return self.reply({'ids':ids,'query':s})
  if read and path=='/api/v1/library/asset-info':
   u=self.authenticate();ids=self.query.get('ids',[''])[0].split(',');require(1<=len(ids)<=300 and all(re.fullmatch('[A-Za-z0-9:_-]+',x) for x in ids),422,'invalid_asset_ids')
   return self.reply({'assets':[self.app.asset_info(self.db,u,x) for x in dict.fromkeys(ids)]})
  match=re.fullmatch(r'/api/v1/library/questions/([A-Za-z0-9_.:()-]+)',path)
  if read and match:
   u=self.authenticate();qid=match.group(1);q=self.app.question_by_id.get(qid);require(q is not None and self.app.question_visible(self.db,u,q),404,'not_found');prompt=self.query.get('view')==['prompt'];value=self.app.question_prompt(q) if prompt else q;return self.reply({'question':value,'question_view':'prompt' if prompt else 'complete',**self.app.option_projection.response(q),'practice_unavailable':qid in self.app.unavailable_questions(self.db,u),'asset_links':[self.app.asset_info(self.db,u,x['asset_id']) for x in value.get('figure_refs',[]) if x.get('asset_id')]})
  match=re.fullmatch(r'/api/v1/learners/([A-Za-z0-9_-]+)/legacy-drafts(?:/(restore))?',path)
  if match and (read or method=='POST'):
   learner,action=match.groups();require((read and action is None) or (method=='POST' and action=='restore'),405,'method_not_allowed')
   u=self.authenticate(write=not read);self.app.permitted(self.db,u,learner,'records:read')
   if not read:self.app.permitted(self.db,u,learner,'records:write')
   archived=self.db.execute('SELECT payload FROM candidate_archive WHERE learner_id=?',(learner,)).fetchone()
   row=self.db.execute('SELECT * FROM learning_workspaces WHERE learner_id=?',(learner,)).fetchone();require(row is not None,404,'workspace_not_found')
   old=json.loads(row['payload']);revision=row['revision'];archive=json.loads(archived['payload']) if archived else None
   if read:return self.reply({'drafts':legacy_drafts.summaries(archive,old),'revision':revision})
   b=self.input();require(set(b)=={'legacy_draft_id','expected_revision'},422,'invalid_restore_fields');require(type(b['expected_revision']) is int and b['expected_revision']>=0,422,'invalid_revision');require(b['expected_revision']==revision,409,'stale_revision')
   base.text(b['legacy_draft_id'],100);require(archive is not None,404,'legacy_archive_not_found')
   try:restored=legacy_drafts.prepare_session(self.app,archive,b['legacy_draft_id'],time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()))
   except (KeyError,TypeError,ValueError):raise base.APIError(422,'legacy_draft_not_restorable')
   existing=next((s for s in old['sessions'] if s['id']==restored['id']),None)
   if existing:
    require(existing.get('legacy_draft',{}).get('source_fingerprint')==restored['legacy_draft']['source_fingerprint'],409,'legacy_source_changed')
    return self.reply({'workspace':old,'revision':revision,'restored_session_id':existing['id'],'already_restored':True})
   w=copy.deepcopy(old);w['sessions'].append(restored);w=self.app.normalize(w,old,u['id'],trusted_legacy=restored)
   revision+=1;self.db.execute('UPDATE learning_workspaces SET revision=?,payload=?,updated=?,actor=? WHERE learner_id=?',(revision,canon(w),int(time.time()),u['id'],learner))
   self.db.execute('INSERT INTO learning_audit(learner_id,actor,revision,payload_sha256,at) VALUES(?,?,?,?,?)',(learner,u['id'],revision,base.digest(canon(w)),int(time.time())))
   return self.reply({'workspace':w,'revision':revision,'restored_session_id':restored['id'],'already_restored':False})

  match=re.fullmatch(r'/api/v1/learners/([A-Za-z0-9_-]+)/legacy-training-imports(?:/([a-f0-9]{64}))?',path)
  if match:
   u=self.authenticate(write=not read);learner,fingerprint=match.groups();self.app.permitted(self.db,u,learner,'records:read')
   if read:
    if fingerprint:
     row=self.db.execute('SELECT * FROM candidate_training_imports WHERE learner_id=? AND fingerprint=?',(learner,fingerprint)).fetchone();require(row is not None,404,'not_found')
     return self.reply({'fingerprint':row['fingerprint'],'source':json.loads(row['source']),'summary':json.loads(row['summary']),'created':row['created']})
    rows=self.db.execute('SELECT fingerprint,summary,created FROM candidate_training_imports WHERE learner_id=? ORDER BY created DESC',(learner,)).fetchall()
    return self.reply({'imports':[{'fingerprint':r['fingerprint'],'summary':json.loads(r['summary']),'created':r['created']} for r in rows]})
   self.app.permitted(self.db,u,learner,'records:write');b=self.input()
   require(set(b)=={'raw_json','expected_revision','commit'} and type(b['commit']) is bool and type(b['expected_revision']) is int,422,'invalid_import_fields')
   try:proposal=composer_tools.preview_import(self.app,b['raw_json'])
   except ValueError as exc:raise base.APIError(422,'legacy_import_'+str(exc) if re.fullmatch(r'[a-z0-9_]{1,80}',str(exc)) else 'legacy_import_not_compatible')
   except (KeyError,TypeError):raise base.APIError(422,'legacy_import_not_compatible')
   row=self.db.execute('SELECT * FROM learning_workspaces WHERE learner_id=?',(learner,)).fetchone();require(row is not None,404,'workspace_not_found')
   old=json.loads(row['payload']);revision=row['revision'];require(b['expected_revision']==revision,409,'stale_revision')
   existing=self.db.execute('SELECT fingerprint FROM candidate_training_imports WHERE learner_id=? AND fingerprint=?',(learner,proposal['fingerprint'])).fetchone()
   if not b['commit']:return self.reply({'summary':proposal['summary'],'fingerprint':proposal['fingerprint'],'already_imported':bool(existing),'new_draft_count':0 if existing else len(proposal['drafts']),'original_attempts_imported':0})
   if existing:return self.reply({'workspace':old,'revision':revision,'added_sessions':[],'already_imported':True,'fingerprint':proposal['fingerprint']})
   w=copy.deepcopy(old);stamp=time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime());added=[]
   for draft in proposal['drafts']:
    require(not any(x['id']==draft['id'] for x in w['sessions']),409,'import_id_conflict');draft['created']=stamp;w['sessions'].append(draft);added.append(draft['id'])
   w=self.app.normalize(w,old,u['id']);revision+=1
   self.db.execute('UPDATE learning_workspaces SET revision=?,payload=?,updated=?,actor=? WHERE learner_id=?',(revision,canon(w),int(time.time()),u['id'],learner))
   self.db.execute('INSERT INTO learning_audit(learner_id,actor,revision,payload_sha256,at) VALUES(?,?,?,?,?)',(learner,u['id'],revision,base.digest(canon(w)),int(time.time())))
   self.db.execute('INSERT INTO candidate_training_imports(learner_id,fingerprint,source,summary,actor,created) VALUES(?,?,?,?,?,?)',(learner,proposal['fingerprint'],canon(proposal['source']),canon(proposal['summary']),u['id'],int(time.time())))
   return self.reply({'workspace':w,'revision':revision,'added_sessions':added,'already_imported':False,'fingerprint':proposal['fingerprint']},201)

  match=re.fullmatch(r'/api/v1/learners/([A-Za-z0-9_-]+)/(archive|export|migration-summary|asset-index)',path)
  if match and read:
   u=self.authenticate();learner,action=match.groups();self.app.permitted(self.db,u,learner,'records:read');row=self.db.execute('SELECT * FROM candidate_archive WHERE learner_id=?',(learner,)).fetchone()
   if action=='asset-index':
    self.app.permitted(self.db,u,learner,'assets:read')
    mapping=self.app.private_path_map_for(self.db,u) if row else {}
    return self.reply({'path_map':mapping,'assets':{aid:self.app.asset_info(self.db,u,aid) for aid in set(mapping.values())}})
   if action=='migration-summary':return self.reply({'has_legacy_archive':bool(row),'archive_sha256':row['payload_sha256'] if row else None,'historical_version_status':'unknown','browser_unuploaded_drafts':'not_enumerated','binding':json.loads(row['binding']) if row else None})
   if action=='archive':return self.reply({'archive':json.loads(row['payload']) if row else None,'binding':json.loads(row['binding']) if row else None,'private_path_map':self.app.private_path_map_for(self.db,u) if row else {}})
   w=self.db.execute('SELECT * FROM learning_workspaces WHERE learner_id=?',(learner,)).fetchone();return self.reply({'schema':'shiji-private-export-v1','workspace':json.loads(w['payload']) if w else None,'revision':w['revision'] if w else 0,'legacy_archive':json.loads(row['payload']) if row else None,'binding':json.loads(row['binding']) if row else None,'asset_manifest':self.app.private_path_map_for(self.db,u) if row else {},'includes_asset_bytes':False,'legacy_training_imports':[{'fingerprint':x['fingerprint'],'source':json.loads(x['source']),'summary':json.loads(x['summary'])} for x in self.db.execute('SELECT * FROM candidate_training_imports WHERE learner_id=? ORDER BY created',(learner,)).fetchall()]})
  match=re.fullmatch(r'/api/v1/(library|public)/assets/([A-Za-z0-9:_-]+)',path)
  if read and match:
   a=self.app.asset_registry.get(match[2]);require(isinstance(a,dict),404,'not_found');vis=a.get('visibility')
   if match[1]=='public':
    self.app.public_content();require(match[2] in self.app.public_asset_ids and vis=='controlled_shared',404,'not_found')
   else:
    u=self.authenticate()
    if vis==PRIMARY_PRIVATE_VISIBILITY:self.app.permitted(self.db,u,self.app.primary_learner(self.db),'assets:read')
    elif vis=='quarantine':require(self.app.primary(self.db,u['id']),404,'not_found')
    else:require(vis=='controlled_shared',404,'not_found')
   require(a.get('relative_blob') and a.get('sha256'),404,'asset_unavailable');p=(ASSETS/a['relative_blob']).resolve();require(p.is_relative_to((ASSETS/'blobs').resolve()) and p.is_file(),404,'not_found');stat=p.stat();require(stat.st_size==a['size'],409,'asset_integrity_mismatch');key=(str(p),stat.st_mtime_ns,stat.st_size)
   if key not in self.app.asset_verified:require(file_sha(p)==a['sha256'],409,'asset_integrity_mismatch');self.app.asset_verified[key]=True
   start,end=0,stat.st_size-1;status=200;headers={'Accept-Ranges':'bytes'};rng=self.headers.get('Range')
   if rng:
    m=re.fullmatch(r'bytes=(\d*)-(\d*)',rng);require(m is not None and (m[1] or m[2]),416,'invalid_range')
    if not m[1]:n=int(m[2]);require(n>0,416,'invalid_range');start=max(0,stat.st_size-n)
    else:start=int(m[1]);end=int(m[2]) if m[2] else end
    require(start<=end and start<stat.st_size,416,'invalid_range');end=min(end,stat.st_size-1);status=206;headers['Content-Range']=f'bytes {start}-{end}/{stat.st_size}'
   mime=a.get('mime') or mimetypes.guess_type(a.get('filename',''))[0] or 'application/octet-stream';safe_inline=mime in ['image/png','image/jpeg','image/webp','application/pdf','text/plain'];download=self.query.get('download')==['1'];svg_image=self.query.get('image')==['1'] and mime in ['image/svg','image/svg+xml'] and not download
   if svg_image:
    require(passive_svg(p.read_bytes()),422,'active_svg_not_renderable');mime='image/svg+xml';safe_inline=True;self.svg_image=True
   mode='attachment' if download or not safe_inline else 'inline';headers['Content-Disposition']=mode+"; filename*=UTF-8''"+quote(a.get('filename','asset.bin'),safe='')
   with p.open('rb') as f:f.seek(start);payload=f.read(end-start+1)
   return self.reply(payload,status,headers,mime if safe_inline else 'application/octet-stream')
  # Workspace operations reuse actual phase06 CAS/history protection, with the
  # adapted normalize method that leaves imported unknown historical facts intact.
  composer_library.guard_workspace_write(self,path,require)
  return learning.Handler.route(self,path)

def main():
 p=argparse.ArgumentParser(description=__doc__);subs=p.add_subparsers(dest='command',required=True)
 for name in ['serve','init-primary']:
  s=subs.add_parser(name);s.add_argument('--state-root',type=Path,required=True)
  if name=='serve':s.add_argument('--port',type=int,default=8787)
 for name in ['backup','restore']:
  s=subs.add_parser(name);s.add_argument('--source',type=Path,required=True);s.add_argument('--destination',type=Path,required=True)
 args=p.parse_args()
 if args.command in ['backup','restore']:print(json.dumps(base.backup_state(args.source,args.destination) if args.command=='backup' else base.restore_state(args.source,args.destination)));return
 if args.command=='init-primary':
  try:config=primary_init_config()
  except ValueError as error:p.error(str(error))
 proxy_config=None
 if args.command=='serve':
  try:proxy_config=base.http_boundary.load_proxy_config(os.environ)
  except ValueError as error:p.error(str(error))
 app=App(args.state_root)
 if args.command=='init-primary':
  secret=sys.stdin.read();secret=secret[:-2] if secret.endswith('\r\n') else secret[:-1] if secret.endswith('\n') else secret
  try:print(json.dumps(app.init_primary(secret,config)))
  finally:secret=None
  return
 with contextlib.closing(app.connect()) as db:require(db.execute('SELECT 1 FROM candidate_profiles WHERE protected_primary=1').fetchone() is not None,503,'initialize_primary_securely_first')
 server=base.LoopbackServer(('127.0.0.1',args.port),Handler);server.daemon_threads=True;server.app=app
 server.http_boundary=proxy_config
 info={'pid':os.getpid(),'base_url':'http://127.0.0.1:'+str(server.server_port),'state_root':str(app.root),'schema':'phase07-candidate-v1','local_only':True,'implementation_sha256':app.implementation_sha256,'component_sha256':app.component_sha256}
 if proxy_config is not None:
  info.update(base_url=proxy_config.origin,http_mode='https-proxy',loopback_upstream=info['base_url'])
 (app.root/'process.json').write_text(json.dumps(info,indent=2)+'\n',encoding='utf-8');print(json.dumps({k:info[k] for k in ['pid','base_url','schema']}),flush=True)
 try:server.serve_forever()
 finally:server.server_close()

if __name__=='__main__':main()



