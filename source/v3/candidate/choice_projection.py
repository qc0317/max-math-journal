"""Optional display-only choices, keyed to an exact public question revision."""
import hashlib,json
class ChoiceProjection:
    def __init__(self,path):
        value=json.loads(path.read_bytes());assert value['schema']=='independently-reviewed-option-layout-v1'
        self.rows={}
        for row in value['rows']:
            assert row['id'] not in self.rows
            assert isinstance(row['options'],list) and len(row['options'])==4
            assert isinstance(row['stem'],str) and isinstance(row['attribution'],str)
            assert len(row['statement_sha256'])==64
            self.rows[row['id']]=row
    def response(self,q):
        row=self.rows.get(q['id'])
        if not row or q.get('private_owner_learner_id') or q.get('options') or q.get('version_id')!=row['version_id']:
            return {}
        if hashlib.sha256((q.get('statement') or '').encode()).hexdigest()!=row['statement_sha256']:
            return {}
        return {'option_projection':row}
    def index(self,public_questions):
        return {'questions':[{'id':qid,'version_id':row['version_id']} for qid,row in self.rows.items() if qid in public_questions and self.response(public_questions[qid])]}
