"""Transactional local-only invitation and recovery lifecycle. Mail is a private DB outbox."""
import hashlib, json, re, secrets, time

SQL_SCHEMA='''CREATE TABLE IF NOT EXISTS account_tokens(hash TEXT PRIMARY KEY,purpose TEXT NOT NULL,subject TEXT,expires INTEGER NOT NULL,used INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS recovery_emails(user_id TEXT PRIMARY KEY REFERENCES users(id),email TEXT UNIQUE NOT NULL,verified INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS account_local_mail(id TEXT PRIMARY KEY,recipient TEXT NOT NULL,payload TEXT NOT NULL,created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS account_rate(key TEXT PRIMARY KEY,start INTEGER NOT NULL,count INTEGER NOT NULL);'''

def digest(value): return hashlib.sha256(value.encode()).hexdigest()
def issue(db,purpose,subject,seconds=1800):
    token=secrets.token_urlsafe(32)
    db.execute('INSERT INTO account_tokens VALUES(?,?,?,?,0)',(digest(token),purpose,subject,int(time.time())+seconds))
    return token
def lookup(db,token,purpose,require):
    require(isinstance(token,str) and 20<=len(token)<=200,400,'invalid_or_expired_token')
    row=db.execute('SELECT subject FROM account_tokens WHERE hash=? AND purpose=? AND used=0 AND expires>?',(digest(token),purpose,int(time.time()))).fetchone()
    require(row is not None,400,'invalid_or_expired_token');return row[0]
def consume(db,token): db.execute('UPDATE account_tokens SET used=1 WHERE hash=?',(digest(token),))
def invalidate_user_tokens(db,uid):
    db.execute("UPDATE account_tokens SET used=1 WHERE purpose='reset' AND subject=?",(uid,))
    for token_hash,subject in db.execute("SELECT hash,subject FROM account_tokens WHERE purpose='verify-email' AND used=0").fetchall():
        if json.loads(subject)[0]==uid: db.execute('UPDATE account_tokens SET used=1 WHERE hash=?',(token_hash,))
def rate(db,key):
    key=digest(key);now=int(time.time());row=db.execute('SELECT start,count FROM account_rate WHERE key=?',(key,)).fetchone()
    db.execute('DELETE FROM account_rate WHERE start<?',(now-900,))
    if not row or now-row[0]>=900:
        db.execute('INSERT OR REPLACE INTO account_rate VALUES(?,?,1)',(key,now));return True
    db.execute('UPDATE account_rate SET count=count+1 WHERE key=?',(key,));return row[1]<5
def mail(db,email,purpose,token):
    # Committed with the token. No ordinary logs or public mail retrieval endpoint.
    data={'mode':'local_simulation_not_delivered','purpose':purpose,'fragment':'#account/'+purpose+'/'+token}
    db.execute('INSERT INTO account_local_mail VALUES(?,?,?,?)',(secrets.token_hex(16),email,json.dumps(data),int(time.time())))
def body(h,fields):
    b=h.input()
    require=h.app._account_require
    require(isinstance(b,dict) and set(b)==set(fields),422,'invalid_account_fields');return b
def route(h,path):
    app,db=h.app,h.db;r=app._account_require
    if h.command=='GET' and path=='/api/v1/me/recovery-email':
        u=h.authenticate();row=db.execute('SELECT email,verified FROM recovery_emails WHERE user_id=?',(u['id'],)).fetchone()
        masked=None if row is None else row[0].split('@')[0][:1]+'***@'+row[0].split('@')[1]
        return h.reply({'masked_email':masked,'verified':bool(row and row[1]),'mail_mode':'local_simulation'})
    if h.command!='POST': return None
    if path=='/api/v1/account/invitations':
        u=h.authenticate(write=True);r(app.primary(db,u['id']),403,'account_manager_required');body(h,[])
        r(rate(db,'invite:'+u['id']),429,'rate_limited')
        token=issue(db,'invite',u['id'],86400)
        return h.reply({'token':token,'fragment':'#account/register/'+token,'expires_in':86400},201)
    if path=='/api/v1/account/register':
        b=body(h,['token','username','password','display_name']);lookup(db,b['token'],'invite',r)
        uid,lid=app.create_account(db,b['username'],b['password'],b['display_name'])
        workspace={'name':b['display_name'],'attempts':[],'sessions':[],'papers':[],'favorites':[],'imported_history_sessions':[]}
        db.execute('INSERT INTO learning_workspaces VALUES(?,?,?,?,?)',(lid,1,json.dumps(workspace),int(time.time()),uid));consume(db,b['token'])
        return h.reply({'ok':True,'login_required':True},201)
    if path=='/api/v1/me/recovery-email/request':
        u=h.authenticate(write=True);b=body(h,['email','current_password']);app.verify_password(u,b['current_password'])
        email=b['email'];r(isinstance(email,str) and len(email)<=254 and re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+',email),422,'invalid_email');email=email.lower()
        r(rate(db,'bind:'+u['id']),429,'rate_limited')
        # Subject carries proposed address; existing verified address remains until confirmation.
        invalidate_user_tokens(db,u['id'])
        token=issue(db,'verify-email',json.dumps([u['id'],email]));mail(db,email,'verify-email',token)
        return h.reply({'ok':True,'mail_mode':'local_simulation','message':'验证消息已放入本机受控模拟邮箱，未发送外部邮件。'})
    if path=='/api/v1/me/recovery-email/confirm':
        u=h.authenticate(write=True);b=body(h,['token']);uid,email=json.loads(lookup(db,b['token'],'verify-email',r));r(uid==u['id'],403,'token_account_mismatch')
        db.execute('INSERT INTO recovery_emails VALUES(?,?,1) ON CONFLICT(user_id) DO UPDATE SET email=excluded.email,verified=1',(uid,email));consume(db,b['token'])
        db.execute("UPDATE account_tokens SET used=1 WHERE purpose='reset' AND subject=?",(uid,))
        return h.reply({'ok':True,'verified':True})
    if path=='/api/v1/account/password-reset/request':
        b=body(h,['username']);name=b['username'];r(isinstance(name,str) and len(name)<=40,422,'invalid_username')
        source=getattr(h,'client_address',('local-test',0))[0]
        if rate(db,'reset-source:'+source) and rate(db,'reset:'+name.lower()):
            row=db.execute('SELECT p.user_id,e.email FROM candidate_profiles p JOIN recovery_emails e ON e.user_id=p.user_id JOIN users u ON u.id=p.user_id WHERE p.username=? AND e.verified=1 AND u.status=?',(name.lower(),'active')).fetchone()
            if row:
                token=issue(db,'reset',row[0]);mail(db,row[1],'reset',token)
        return h.reply({'ok':True,'mail_mode':'local_simulation','message':'如账号已绑定验证邮箱，恢复消息会进入本机受控模拟邮箱；未发送外部邮件。'})
    if path=='/api/v1/account/password-reset/confirm':
        b=body(h,['token','new_password']);uid=lookup(db,b['token'],'reset',r)
        r(isinstance(b['new_password'],str) and 12<=len(b['new_password'])<=1024,422,'invalid_password')
        r(db.execute('SELECT 1 FROM users WHERE id=? AND status=?',(uid,'active')).fetchone() is not None,400,'invalid_or_expired_token')
        salt=secrets.token_bytes(16);db.execute('UPDATE users SET salt=?,password_hash=? WHERE id=?',(salt,app.password_hash(b['new_password'],salt),uid));app.revoke_user(db,uid)
        db.execute("UPDATE account_tokens SET used=1 WHERE purpose='reset' AND subject=?",(uid,))
        return h.reply({'ok':True,'login_required':True})
    return None

def operator_root(value):
    """Open an existing mailbox only under this checkout's managed runtime."""
    from pathlib import Path
    module = Path(__file__).resolve(strict=True)
    if module.parent.name != 'candidate' or module.parent.parent.name != 'v3':
        raise ValueError('Run the mailbox operator from its v3/candidate checkout')

    managed = module.parents[2] / 'build' / 'v3-phase07' / 'runtime'
    if not managed.is_dir() or managed.resolve(strict=True) != managed:
        raise ValueError('Expected an existing unlinked managed runtime directory')

    requested = Path(value).absolute()
    root = requested.resolve(strict=True)
    if root != requested or not root.is_relative_to(managed) or not root.is_dir():
        raise ValueError('Expected an existing unlinked state root inside the managed runtime')

    database = root / 'state.sqlite3'
    if not database.is_file() or database.resolve(strict=True) != database:
        raise ValueError('Expected an existing unlinked state database')
    return root

def operator_mail(command,state_root,message_id=None,output=None):
    import contextlib, os, sqlite3
    from pathlib import Path
    root=operator_root(state_root)
    if command=='mail-export':
        if os.environ.get('SHIJI_HTTP_MODE')=='https-proxy':
            raise ValueError('Email link export is disabled in HTTPS administrator recovery mode')
        marker=root/'process.json'
        if marker.is_file():
            try:
                mode=json.loads(marker.read_text(encoding='utf-8-sig')).get('http_mode')
            except (ValueError,OSError,TypeError,AttributeError):
                raise ValueError('Unable to verify local mailbox runtime mode') from None
            if mode=='https-proxy':
                raise ValueError('Email link export is disabled in HTTPS administrator recovery mode')
    with contextlib.closing(sqlite3.connect((root/'state.sqlite3').as_uri()+'?mode=ro',uri=True)) as db:
        db.execute('PRAGMA query_only=ON')
        if command=='mail-list':
            rows=db.execute('SELECT id,recipient,payload,created FROM account_local_mail ORDER BY created,id').fetchall()
            return {'mail_mode':'local_simulation_not_delivered','messages':[{'id':r[0],'recipient':r[1],'purpose':json.loads(r[2])['purpose'],'created':r[3]} for r in rows]}
        if command!='mail-export' or not isinstance(message_id,str) or not re.fullmatch('[a-f0-9]{32}',message_id):
            raise ValueError('Invalid operator command or message identity')
        row=db.execute('SELECT recipient,payload FROM account_local_mail WHERE id=?',(message_id,)).fetchone()
        if row is None: raise ValueError('Message not found')
    payload=json.loads(row[1]);fragment=payload.get('fragment','')
    if payload.get('mode')!='local_simulation_not_delivered' or not re.fullmatch(r'#account/(?:verify-email|reset)/[A-Za-z0-9_-]{32,100}',fragment):
        raise ValueError('Invalid simulated message format')
    folder=root/'operator-mail'
    if folder.exists() and (not folder.is_dir() or folder.resolve()!=folder):
        raise ValueError('Operator output directory must not be linked')
    target=Path(output).resolve() if output else folder/(message_id+'.txt')
    if target.parent!=folder or target.suffix.lower()!='.txt' or target.exists():
        raise ValueError('Export must be a new .txt directly inside state-root/operator-mail')
    origin=''
    process=root/'process.json'
    if process.is_file():
        try:
            candidate=json.loads(process.read_text(encoding='utf-8-sig')).get('base_url','')
            match=re.fullmatch(r'http://127\.0\.0\.1:([0-9]{1,5})/?',candidate)
            if match and 1<=int(match[1])<=65535: origin=candidate.rstrip('/')+'/app/'
        except (ValueError,OSError,TypeError): pass
    folder.mkdir(mode=0o700,exist_ok=True)
    if folder.resolve()!=folder: raise ValueError('Operator output directory changed')
    content='LOCAL SIMULATION ONLY — no external email was sent.\n'+origin+fragment+'\n'
    fd=os.open(target,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    with os.fdopen(fd,'w',encoding='utf-8') as stream: stream.write(content)
    try: os.chmod(target,0o600)
    except OSError: pass
    # Never return the message body, URL, token or fragment to the console.
    return {'exported_file':str(target),'mail_mode':'local_simulation_not_delivered'}

def operator_main():
    import argparse
    parser=argparse.ArgumentParser(description='Controlled local simulated mailbox; never sends external email.')
    sub=parser.add_subparsers(dest='command',required=True)
    for name in ('mail-list','mail-export'):
        item=sub.add_parser(name);item.add_argument('--state-root',required=True)
        if name=='mail-export':
            item.add_argument('--id',required=True);item.add_argument('--output',required=True)
    args=parser.parse_args()
    try: result=operator_mail(args.command,args.state_root,getattr(args,'id',None),getattr(args,'output',None))
    except Exception:
        # Do not log exception payloads containing controlled message content.
        parser.exit(2,'Operator action rejected; verify controlled root, message ID and new output path.\n')
    print(json.dumps(result,ensure_ascii=False))

if __name__=='__main__': operator_main()
