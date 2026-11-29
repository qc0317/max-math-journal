"""Local trusted operator queue. Requires filesystem access to the private runtime DB."""
import argparse,contextlib,hashlib,importlib.util,json,os,sqlite3,sys
from pathlib import Path
HERE=Path(__file__).resolve().parent
def load(name,path):
    spec=importlib.util.spec_from_file_location(name,path);mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod);return mod
def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--state-root',required=True);sub=parser.add_subparsers(dest='action',required=True)
    sub.add_parser('list');export=sub.add_parser('extract');export.add_argument('--id',required=True)
    update=sub.add_parser('status');update.add_argument('--id',required=True);update.add_argument('--revision',required=True,type=int);update.add_argument('--status',required=True,choices=['processing','needs_info','failed','filed']);update.add_argument('--reason',choices=['unreadable','missing_pages','processing_error','other']);update.add_argument('--paper-id')
    args=parser.parse_args();service=load('operator_candidate_service',HERE/'service.py');module=load('operator_school_intake',HERE/'school_intake.py');root=service.safe_root(args.state_root);database=root/'state.sqlite3';assert database.is_file()
    with contextlib.closing(sqlite3.connect(database)) as db:
        db.row_factory=sqlite3.Row;db.execute('PRAGMA foreign_keys=ON');db.execute('PRAGMA busy_timeout=5000')
        operators=db.execute("SELECT u.id FROM users u JOIN candidate_profiles p ON p.user_id=u.id WHERE p.protected_primary=1 AND u.status='active' AND u.role='admin'").fetchall();assert len(operators)==1,'No unique active local operator';operator=operators[0]['id']
        if args.action=='list':
            rows=db.execute('SELECT id,learner_id,status,revision,filename,mime,size,created_at FROM school_intakes ORDER BY created_at,id').fetchall();print(json.dumps({'private_operator_queue':[dict(r) for r in rows]},ensure_ascii=False));return
        assert module.ID.fullmatch(args.id),'Invalid intake ID';row=db.execute('SELECT * FROM school_intakes WHERE id=?',(args.id,)).fetchone();assert row is not None,'Intake not found'
        if args.action=='extract':
            blob=bytes(row['attachment']);assert len(blob)==row['size'] and hashlib.sha256(blob).hexdigest()==row['sha256']
            target=root/'private-files/school-intake-review'/(row['id']+module.MIME_EXTENSIONS[row['mime']][0]);target.parent.mkdir(parents=True,exist_ok=True);assert target.resolve().is_relative_to((root/'private-files').resolve())
            if target.exists():assert target.read_bytes()==blob,'Existing review file differs'
            else:
                with target.open('xb') as f:f.write(blob);f.flush();os.fsync(f.fileno())
            print(json.dumps({'private_review_file':str(target),'sha256':row['sha256'],'learner_id':row['learner_id'],'status':row['status']}));return
        def authorized(connection,operator_id,learner_id):
            return operator_id==operator and learner_id==row['learner_id'] and connection.execute("SELECT 1 FROM candidate_profiles p JOIN users u ON u.id=p.user_id WHERE p.user_id=? AND p.protected_primary=1 AND u.status='active' AND u.role='admin'",(operator_id,)).fetchone() is not None
        with db:
            db.execute('BEGIN IMMEDIATE');result=module.review(db,learner_id=row['learner_id'],intake_id=args.id,operator_id=operator,authorize_operator=authorized,expected_revision=args.revision,status=args.status,reason_code=args.reason,paper_id=args.paper_id)
        print(json.dumps({'intake':result,'facts_created_or_modified':False},ensure_ascii=False))
if __name__=='__main__':
    sys.stdout.reconfigure(encoding='utf-8');main()
