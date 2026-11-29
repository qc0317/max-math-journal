"""Candidate routes only. Outer service owns transaction/Host/Origin/CSRF dispatch."""
import json,re,secrets,hashlib,copy,time,hmac
from pathlib import Path
SQL_SCHEMA='''
CREATE TABLE IF NOT EXISTS social_papers(id TEXT PRIMARY KEY,owner TEXT NOT NULL,visibility TEXT NOT NULL,allow_copy INTEGER NOT NULL,token TEXT NOT NULL,revision INTEGER NOT NULL,source_lid TEXT NOT NULL,source_sid TEXT NOT NULL,current_vid TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS social_version_sources(pid TEXT NOT NULL,vid TEXT NOT NULL,source_lid TEXT NOT NULL,source_sid TEXT NOT NULL,PRIMARY KEY(pid,vid));
CREATE TABLE IF NOT EXISTS social_versions(pid TEXT NOT NULL,vid TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(pid,vid));
CREATE TABLE IF NOT EXISTS social_profiles(owner TEXT PRIMARY KEY,slug TEXT UNIQUE,nickname TEXT NOT NULL,bio TEXT NOT NULL,enabled INTEGER NOT NULL,revision INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS social_edges(kind TEXT NOT NULL,actor TEXT NOT NULL,target TEXT NOT NULL,PRIMARY KEY(kind,actor,target));
CREATE TABLE IF NOT EXISTS social_notes(id TEXT PRIMARY KEY,recipient TEXT NOT NULL,kind TEXT NOT NULL,payload TEXT NOT NULL,read INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS social_feedback(id TEXT PRIMARY KEY,actor TEXT NOT NULL,pid TEXT NOT NULL,kind TEXT NOT NULL,text TEXT NOT NULL,status TEXT NOT NULL,revision INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS social_idem(actor TEXT NOT NULL,key TEXT NOT NULL,hash TEXT NOT NULL,result TEXT NOT NULL,PRIMARY KEY(actor,key));
CREATE TABLE IF NOT EXISTS social_owner_settings(owner TEXT PRIMARY KEY,paused INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS social_bookmarks(actor TEXT NOT NULL,pid TEXT NOT NULL,token TEXT NOT NULL,vid TEXT NOT NULL,PRIMARY KEY(actor,pid));
CREATE TABLE IF NOT EXISTS social_settings(key TEXT PRIMARY KEY,value INTEGER NOT NULL);
INSERT OR IGNORE INTO social_settings VALUES('publications_paused',0);
'''
ID=r'[A-Za-z0-9_:-]{1,100}';VID=r'[A-Za-z0-9_:@.-]{1,180}'
def route(h,path,read,env):
 prefixes=('/api/v1/public/shared-papers','/api/v1/shared-papers','/api/v1/me/','/api/v1/public/profiles/','/api/v1/social/moderation','/api/v1/learners/')
 if not path.startswith(prefixes):return None
 # Avoid claiming other /me or /learners routes.
 learner_match=re.fullmatch('/api/v1/learners/('+ID+')/publications',path)
 known=bool(learner_match or re.fullmatch('/api/v1/(?:public/shared-papers(?:/'+ID+'/versions/'+VID+'(?:/assets/'+ID+')?)?|public/profiles/'+ID+'|shared-papers/'+ID+'(?:/versions/'+VID+'(?:/assets/'+ID+')?|/policy|/start|/copy)?|me/(?:profile|publications|favorites|follows|notifications|blocks|feedback)|social/moderation)',path))
 if not known:return None
 db=h.db;app=h.app;require=env['require'];canon=env['canon']
 def check(v,code='invalid_social_input',status=422):require(bool(v),status,code)
 def one(sql,args=()):return db.execute(sql,args).fetchone()
 def query(k,default=''):return h.query.get(k,[default])[0]
 def string(v,n,empty=False):check(isinstance(v,str) and len(v)<=n and (empty or bool(v.strip())) and all(ord(c)>=32 or c in '\n\t' for c in v));return v
 def owner_lid(lid,uid):check(one('SELECT 1 FROM learners WHERE id=? AND owner=?',(lid,uid)),'owner_required',403)
 def active(uid):return bool(one("SELECT 1 FROM users WHERE id=? AND status='active'",(uid,)))
 def paused():return bool(one("SELECT value FROM social_settings WHERE key='publications_paused'")[0])
 def owner_paused(uid):
  row=one('SELECT paused FROM social_owner_settings WHERE owner=?',(uid,));return bool(row and row[0])
 def notify(p,title):
  if not one('SELECT 1 FROM social_profiles WHERE owner=? AND enabled=1',(p['owner'],)) or p['visibility']!='public' or paused() or owner_paused(p['owner']) or not active(p['owner']):return
  for f in db.execute("SELECT actor FROM social_edges WHERE kind='follow' AND target=?",(p['owner'],)):
   if active(f[0]) and not blocked(f[0],p['owner']):db.execute('INSERT INTO social_notes VALUES(?,?,?,?,0)',('note:'+secrets.token_hex(16),f[0],'new_public_work',canon({'publication_id':p['id'],'title':title,'author':p['owner']})))
 def blocked(a,b):return bool(one("SELECT 1 FROM social_edges WHERE kind='block' AND ((actor=? AND target=?) OR (actor=? AND target=?))",(a,b,b,a)))
 def paper(pid):
  p=one('SELECT * FROM social_papers WHERE id=?',(pid,));check(p,'not_found',404);return p
 def allowed(p,uid=None):
  if uid==p['owner']:return True
  if paused() or owner_paused(p['owner']) or not active(p['owner']):return False
  if uid and blocked(uid,p['owner']):return False
  return p['visibility']=='public' or (p['visibility']=='link' and bool(query('token')) and hmac.compare_digest(query('token'),p['token']))
 def safe(v):
  # Revalidate frozen asset allowlist without replacing historical published Qs.
  for q in v['questions']:
   check(q.get('id') in v['ids'] and q.get('version_id')==v['question_versions'].get(q['id']),'invalid_frozen_definition',409)
   for r in q.get('figure_refs',[]):
    a=app.asset_registry.get(r['asset_id'],{});check(a.get('visibility')=='controlled_shared' and a.get('relative_blob'),'asset_unavailable',404)
  return {k:copy.deepcopy(v[k]) for k in ['schema','title','description','grade','allow_copy','ids','question_versions','questions','version_id','estimated_minutes','duration_basis'] if k in v}
 def version(p,vid=None):
  row=one('SELECT payload FROM social_versions WHERE pid=? AND vid=?',(p['id'],vid or p['current_vid']));check(row,'not_found',404);return json.loads(row[0])
 def summary(p):
  v=version(p);available=True
  try:safe(v)
  except Exception:available=False
  profile=one('SELECT slug,nickname FROM social_profiles WHERE owner=? AND enabled=1',(p['owner'],))
  author={'nickname':profile['nickname'],'slug':profile['slug']} if profile and active(p['owner']) else {'nickname':'匿名作者','slug':None}
  return {'id':p['id'],'available':available,'author':author,'version_id':v['version_id'],'title':v['title'],'description':v['description'],'grade':v['grade'],'question_count':len(v['ids']),'allow_copy':bool(p['allow_copy']) and v['allow_copy']}
 def own(p,u):check(p['owner']==u['id'],'owner_required',403)
 check(read or not path.startswith('/api/v1/public/'),'method_not_allowed',405)
 u=None
 if not path.startswith('/api/v1/public/'):
  u=h.authenticate(write=not read)
 b=None;idem=None;request_hash=None
 if not read:
  check(h.command=='POST','method_not_allowed',405);b=h.input();check(isinstance(b,dict));idem=string(b.get('idempotency_key'),100);request_hash=hashlib.sha256(canon([path,{k:v for k,v in b.items() if k!='idempotency_key'}]).encode()).hexdigest()
  prior=one('SELECT * FROM social_idem WHERE actor=? AND key=?',(u['id'],idem))
  if prior:check(prior['hash']==request_hash,'idempotency_conflict',409);return h.reply(json.loads(prior['result']))
 def finish(value):
  if not read:db.execute('INSERT INTO social_idem VALUES(?,?,?,?)',(u['id'],idem,request_hash,canon(value)))
  return h.reply(value)
 def fields(keys):check(set(b)==set(keys)|{'idempotency_key'})
 if path=='/api/v1/public/shared-papers':
  check(read,'method_not_allowed',405)
  try:page=int(query('page','1'))
  except ValueError:check(False)
  check(1<=page<=100000);rows=[]
  if not paused():
   for p in db.execute("SELECT * FROM social_papers WHERE visibility='public' ORDER BY id"):
    if active(p['owner']) and not owner_paused(p['owner']):
     item=summary(p)
     if item['available']:rows.append(item)
  return h.reply({'items':rows[(page-1)*12:page*12],'page':page,'page_size':12,'total':len(rows)})
 if path.startswith('/api/v1/public/profiles/'):
  check(read,'method_not_allowed',405);slug=path.rsplit('/',1)[1];p=one('SELECT * FROM social_profiles WHERE slug=? AND enabled=1',(slug,));check(p and active(p['owner']) and not paused(),'not_found',404)
  works=[summary(x) for x in db.execute("SELECT * FROM social_papers WHERE owner=? AND visibility='public' ORDER BY id",(p['owner'],)) if not owner_paused(p['owner']) and summary(x)['available']]
  return h.reply({'slug':p['slug'],'nickname':p['nickname'],'bio':p['bio'],'works':works})
 if path=='/api/v1/me/profile':
  p=one('SELECT * FROM social_profiles WHERE owner=?',(u['id'],))
  if read:return h.reply({**(dict(p) if p else {'enabled':False,'slug':'','nickname':'','bio':'','revision':0}),'publications_paused':owner_paused(u['id'])})
  fields(['slug','nickname','bio','enabled','expected_revision','publications_paused']);check(type(b['publications_paused']) is bool);check(type(b['enabled']) is bool and type(b['expected_revision']) is int);check((not b['enabled'] and b['slug']=='') or (isinstance(b['slug'],str) and re.fullmatch('[a-z0-9][a-z0-9_-]{2,39}',b['slug'])));string(b['nickname'],80,not b['enabled']);string(b['bio'],1000,True);check(b['expected_revision']==(p['revision'] if p else 0),'stale_revision',409);check(not one('SELECT 1 FROM social_profiles WHERE slug=? AND owner<>?',(b['slug'] or None,u['id'])),'slug_taken',409)
  rev=b['expected_revision']+1;db.execute('INSERT INTO social_profiles VALUES(?,?,?,?,?,?) ON CONFLICT(owner) DO UPDATE SET slug=excluded.slug,nickname=excluded.nickname,bio=excluded.bio,enabled=excluded.enabled,revision=excluded.revision',(u['id'],b['slug'] or None,b['nickname'],b['bio'],int(b['enabled']),rev));db.execute('INSERT INTO social_owner_settings VALUES(?,?) ON CONFLICT(owner) DO UPDATE SET paused=excluded.paused',(u['id'],int(b['publications_paused'])));return finish({'ok':True,'revision':rev})
 if learner_match:
  check(not read,'method_not_allowed',405);check(set(b) in [set(['session_id','metadata','idempotency_key']),set(['session_id','metadata','publication_id','expected_revision','idempotency_key'])]);lid=learner_match[1];owner_lid(lid,u['id']);string(b['session_id'],100);row=one('SELECT payload FROM learning_workspaces WHERE learner_id=?',(lid,));check(row,'not_found',404);w=json.loads(row[0]);s=next((s for s in w['sessions'] if s['id']==b['session_id']),None);check(s,'not_found',404)
  check(not env.get('draft_trashed',lambda *_:False)(db,lid,s['id']),'composer_restore_before_share',409)
  check(isinstance(b['metadata'],dict));string(b['metadata'].get('title'),100)
  if 'publication_id' in b:check(isinstance(b['publication_id'],str) and re.fullmatch(ID,b['publication_id']) and type(b['expected_revision']) is int and b['expected_revision']>=1)
  try:v=env['project'](app,s,b['metadata'])
  except (ValueError,TypeError,KeyError):check(False,'invalid_publication_definition',422)
  if b.get('publication_id'):
   p=paper(b['publication_id']);own(p,u);check(type(b['expected_revision']) is int and b['expected_revision']==p['revision'],'stale_revision',409);pid=p['id'];rev=p['revision']+1
   token=secrets.token_urlsafe(32) if p['visibility']!=v['visibility'] and 'link' in [p['visibility'],v['visibility']] else p['token']
   db.execute('UPDATE social_papers SET visibility=?,allow_copy=?,revision=?,current_vid=?,source_lid=?,source_sid=?,token=? WHERE id=?',(v['visibility'],int(v['allow_copy']),rev,v['version_id'],lid,s['id'],token,pid))
  else:
   pid='pub:'+secrets.token_hex(16);rev=1;db.execute('INSERT INTO social_papers VALUES(?,?,?,?,?,?,?,?,?)',(pid,u['id'],v['visibility'],int(v['allow_copy']),secrets.token_urlsafe(32),rev,lid,s['id'],v['version_id']))
  existing=one('SELECT payload FROM social_versions WHERE pid=? AND vid=?',(pid,v['version_id']))
  check(not existing or existing[0]==canon(v),'version_conflict',409)
  db.execute('INSERT OR IGNORE INTO social_versions VALUES(?,?,?)',(pid,v['version_id'],canon(v)));db.execute('INSERT OR IGNORE INTO social_version_sources VALUES(?,?,?,?)',(pid,v['version_id'],lid,s['id']));notify(paper(pid),v['title'])
  return finish({'id':pid,'version_id':v['version_id'],'revision':rev})
 if path=='/api/v1/me/publications':
  check(read,'method_not_allowed',405);return h.reply({'items':[{**summary(p),'visibility':p['visibility'],'revision':p['revision'],'link_token':p['token'],'source_session_id':p['source_sid'],'source_learner_id':p['source_lid']} for p in db.execute('SELECT * FROM social_papers WHERE owner=?',(u['id'],))]})
 m=re.fullmatch('/api/v1/(?:public/)?shared-papers/('+ID+')/versions/('+VID+')(?:/assets/('+ID+'))?',path)
 if m:
  check(read,'method_not_allowed',405);p=paper(m[1]);check(allowed(p,u['id'] if u else None),'not_found',404);v=safe(version(p,m[2]))
  if m[3]:
   aid=m[3];check(any(r['asset_id']==aid for q in v['questions'] for r in q.get('figure_refs',[])),'not_found',404);a=app.asset_registry[aid];root=Path(env['asset_root']).resolve();f=(root/a['relative_blob']).resolve();check(f.is_relative_to(root/'blobs') and f.is_file(),'not_found',404);data=f.read_bytes();check(hashlib.sha256(data).hexdigest()==a['sha256'],'asset_integrity',503)
   if a.get('mime') in ['image/svg+xml','image/svg']:check(env['svgcheck'](data),'unsafe_svg',503);h.svg_image=True
   headers={'Accept-Ranges':'bytes','Cache-Control':'no-store, private'};rng=getattr(h,'headers',{}).get('Range')
   if rng:
    rm=re.fullmatch(r'bytes=(\d*)-(\d*)',rng);check(rm and (rm[1] or rm[2]),'invalid_range',416);size=len(data)
    if rm[1]:start=int(rm[1]);end=min(int(rm[2]) if rm[2] else size-1,size-1)
    else:start=max(0,size-int(rm[2]));end=size-1
    check(0<=start<=end<size,'invalid_range',416);headers.update({'Content-Range':f'bytes {start}-{end}/{size}'});return h.reply(data[start:end+1],206,headers=headers,mime='image/svg+xml' if a.get('mime') in ['image/svg','image/svg+xml'] else a.get('mime','application/octet-stream'))
   return h.reply(data,headers=headers,mime='image/svg+xml' if a.get('mime') in ['image/svg','image/svg+xml'] else a.get('mime','application/octet-stream'))
  if query('view')=='reference':
   selected=next((q for q in v['questions'] if q['id']==query('qid')),None);check(selected,'not_found',404);return h.reply({'id':p['id'],'question':selected})
  check(query('view') in ['', 'prompt']);v['questions']=[{k:x for k,x in q.items() if k not in ['answer','reference_answer','solution']} for q in v['questions']]
  for q in v['questions']:q['figure_refs']=[r for r in q.get('figure_refs',[]) if r['purpose']=='question_figure_candidate']
  return h.reply({'id':p['id'],'author':summary(p)['author'],'definition':v,'allow_copy':bool(p['allow_copy']) and v['allow_copy']})
 m=re.fullmatch('/api/v1/shared-papers/('+ID+')/(policy|start|copy)',path)
 if m:
  check(not read,'method_not_allowed',405);p=paper(m[1])
  if m[2]=='policy':
   own(p,u);fields(['visibility','allow_copy','expected_revision']);check(b['visibility'] in ['private','link','public'] and type(b['allow_copy']) is bool);check(type(b['expected_revision']) is int and b['expected_revision']==p['revision'],'stale_revision',409)
   if b['visibility']!='private':check(not env.get('draft_trashed',lambda *_:False)(db,p['source_lid'],p['source_sid']),'composer_restore_before_share',409)
   prior=version(p);v=copy.deepcopy(prior);v['visibility']=b['visibility'];v['allow_copy']=b['allow_copy'];v.pop('version_id',None);v['version_id']='blank-paper@'+hashlib.sha256(canon(v).encode()).hexdigest()
   db.execute('INSERT OR IGNORE INTO social_versions VALUES(?,?,?)',(p['id'],v['version_id'],canon(v)))
   origin=one('SELECT source_lid,source_sid FROM social_version_sources WHERE pid=? AND vid=?',(p['id'],prior['version_id']))
   if origin:db.execute('INSERT OR IGNORE INTO social_version_sources VALUES(?,?,?,?)',(p['id'],v['version_id'],origin['source_lid'],origin['source_sid']))
   token=secrets.token_urlsafe(32) if p['visibility']!=b['visibility'] and 'link' in [p['visibility'],b['visibility']] else p['token']
   db.execute('UPDATE social_papers SET visibility=?,allow_copy=?,token=?,revision=revision+1,current_vid=? WHERE id=?',(b['visibility'],int(b['allow_copy']),token,v['version_id'],p['id']))
   if p['visibility']!='public' and b['visibility']=='public':notify(paper(p['id']),v['title'])
   return finish({'ok':True,'revision':p['revision']+1,'version_id':v['version_id']})
  fields(['learner_id','version_id','expected_revision']);owner_lid(b['learner_id'],u['id']);check(allowed(p,u['id']),'not_found',404);v=safe(version(p,b['version_id']))
  if m[2]=='copy':check(p['allow_copy'] and v['allow_copy'],'copy_not_allowed',403)
  row=one('SELECT * FROM learning_workspaces WHERE learner_id=?',(b['learner_id'],));revision=row['revision'] if row else 0;check(type(b['expected_revision']) is int and revision==b['expected_revision'],'stale_revision',409);old=json.loads(row['payload']) if row else {'name':one('SELECT display_name FROM learners WHERE id=?',(b['learner_id'],))[0],'attempts':[],'sessions':[],'papers':[],'favorites':[],'imported_history_sessions':[]};w=copy.deepcopy(old);sid='shared:'+secrets.token_hex(16);w['sessions'].append({'id':sid,'title':v['title'],'ids':v['ids'],'snapshots':{q['id']:q for q in v['questions']},'responses':{},'status':'draft','created':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()),'source_type':'shared:'+p['id']+':'+v['version_id']});w=app.normalize(w,old,u['id'],trusted_publication={q['id']:q for q in v['questions']},trusted_publication_session=sid);db.execute('INSERT INTO learning_workspaces VALUES(?,?,?,?,?) ON CONFLICT(learner_id) DO UPDATE SET payload=excluded.payload,revision=excluded.revision,updated=excluded.updated,actor=excluded.actor',(b['learner_id'],revision+1,canon(w),int(time.time()),u['id']));db.execute('INSERT INTO learning_audit(learner_id,actor,revision,payload_sha256,at) VALUES(?,?,?,?,?)',(b['learner_id'],u['id'],revision+1,hashlib.sha256(canon(w).encode()).hexdigest(),int(time.time())));return finish({'session_id':sid,'revision':revision+1,'workspace':w})
 if path=='/api/v1/me/notifications':
  if read:return h.reply({'items':[dict(x) for x in db.execute('SELECT * FROM social_notes WHERE recipient=?',(u['id'],))]})
  fields(['notification_id']);check(one('SELECT 1 FROM social_notes WHERE id=? AND recipient=?',(b['notification_id'],u['id'])),'not_found',404);db.execute('UPDATE social_notes SET read=1 WHERE id=? AND recipient=?',(b['notification_id'],u['id']));return finish({'ok':True})
 if path in ['/api/v1/me/favorites','/api/v1/me/follows','/api/v1/me/blocks']:
  kind=path.rsplit('/',1)[1][:-1] # favorite/follow/block
  if read:
   if kind=='favorite':
    items=[]
    for bm in db.execute('SELECT * FROM social_bookmarks WHERE actor=?',(u['id'],)):
     pp=paper(bm['pid']);valid=not paused() and not owner_paused(pp['owner']) and active(pp['owner']) and not blocked(u['id'],pp['owner']) and (pp['visibility']=='public' or (pp['visibility']=='link' and hmac.compare_digest(pp['token'],bm['token'])))
     items.append({'id':pp['id'],'available':valid,'version_id':bm['vid'],'link_token':bm['token'] if valid and pp['visibility']=='link' else None})
    return h.reply({'items':items})
   return h.reply({'targets':[{'slug':x['slug'],'nickname':x['nickname']} for x in db.execute('SELECT p.slug,p.nickname FROM social_edges e JOIN social_profiles p ON p.owner=e.target WHERE e.actor=? AND e.kind=?',(u['id'],kind))]})
  fields(['target','enabled']);check(type(b['enabled']) is bool);target=string(b['target'],100)
  if kind=='favorite':
   pp=paper(target)
   if b['enabled']:
    check(allowed(pp,u['id']),'not_found',404);db.execute('INSERT INTO social_bookmarks VALUES(?,?,?,?) ON CONFLICT(actor,pid) DO UPDATE SET token=excluded.token,vid=excluded.vid',(u['id'],target,query('token'),version(pp)['version_id']))
   else:db.execute('DELETE FROM social_bookmarks WHERE actor=? AND pid=?',(u['id'],target))
  else:
   profile=one('SELECT owner FROM social_profiles WHERE slug=?',(target,));check(profile,'not_found',404);target=profile[0];check(target!=u['id'])
   if b['enabled']:check(active(target) and (kind!='follow' or one('SELECT 1 FROM social_profiles WHERE owner=? AND enabled=1',(target,))),'not_found',404)
   else:check(one('SELECT 1 FROM social_edges WHERE actor=? AND target=? AND kind=?',(u['id'],target,kind)),'not_found',404)
   if kind=='follow':check(not blocked(u['id'],target),'blocked',403)
  if b['enabled']:db.execute('INSERT OR IGNORE INTO social_edges VALUES(?,?,?)',(kind,u['id'],target))
  else:db.execute('DELETE FROM social_edges WHERE kind=? AND actor=? AND target=?',(kind,u['id'],target))
  if kind=='block' and b['enabled']:
   db.execute("DELETE FROM social_edges WHERE kind='follow' AND ((actor=? AND target=?) OR (actor=? AND target=?))",(u['id'],target,target,u['id']));
   for note in list(db.execute("SELECT id,recipient,payload FROM social_notes WHERE kind='new_public_work' AND recipient IN (?,?)",(u['id'],target))):
    origin=json.loads(note['payload']).get('author')
    if (note['recipient']==u['id'] and origin==target) or (note['recipient']==target and origin==u['id']):db.execute('DELETE FROM social_notes WHERE id=?',(note['id'],))
  return finish({'ok':True})
 if path=='/api/v1/me/feedback':
  if read:return h.reply({'received':[{'id':x['id'],'publication_id':x['pid'],'text':x['text'],'status':x['status']} for x in db.execute("SELECT f.* FROM social_feedback f JOIN social_papers p ON f.pid=p.id WHERE p.owner=? AND f.kind='feedback'",(u['id'],))], 'sent':[{'id':x['id'],'publication_id':x['pid'],'kind':x['kind'],'text':x['text'],'status':x['status']} for x in db.execute('SELECT * FROM social_feedback WHERE actor=?',(u['id'],))]})
  fields(['publication_id','kind','text']);p=paper(b['publication_id']);check(allowed(p,u['id']),'not_found',404);check(b['kind'] in ['feedback','report']);string(b['text'],2000);check(not blocked(u['id'],p['owner']),'blocked',403);fid='feedback:'+secrets.token_hex(16);db.execute('INSERT INTO social_feedback VALUES(?,?,?,?,?,?,?)',(fid,u['id'],p['id'],b['kind'],b['text'],'open',1));return finish({'id':fid})
 if path=='/api/v1/social/moderation':
  check(app.primary(db,u['id']),'primary_required',403)
  if read:return h.reply({'feedback':[dict(x) for x in db.execute('SELECT * FROM social_feedback')],'publications_paused':paused()})
  if b.get('operation')=='pause':fields(['operation','paused']);check(type(b['paused']) is bool);db.execute("UPDATE social_settings SET value=? WHERE key='publications_paused'",(int(b['paused']),));return finish({'ok':True})
  fields(['operation','feedback_id','status','expected_revision']);check(b['operation']=='feedback' and b['status'] in ['open','resolved','dismissed']);f=one('SELECT * FROM social_feedback WHERE id=?',(b['feedback_id'],));check(f and f['revision']==b['expected_revision'],'stale_revision',409);db.execute('UPDATE social_feedback SET status=?,revision=revision+1 WHERE id=?',(b['status'],f['id']));return finish({'ok':True,'revision':f['revision']+1})
 return None
