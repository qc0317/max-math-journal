"""Public paper definitions: lightweight catalog and version-checked details."""
import copy,hashlib,json,math,re
from collections import Counter

SCENES={'month1','midterm','month3','final','weekly'}
TERMS={'第一学期','第二学期'}
FIELDS=('id','title','grade','node_ids','description','estimated_minutes','level','practice_kind','scene','term','series_id','round','objective_level','scope_note','total_points','point_values')

def canonical(value):return json.dumps(value,ensure_ascii=False,sort_keys=True,separators=(',',':'))
def check(condition,code):
 if not condition:raise ValueError(code)

def validate(app,raw):
 check(isinstance(raw,dict),'invalid_paper')
 pid=raw.get('id');check(isinstance(pid,str) and re.fullmatch(r'[A-Za-z0-9_.:-]{1,100}',pid),'invalid_id')
 check(isinstance(raw.get('title'),str) and 1<=len(raw['title'])<=160,'invalid_title')
 ids=raw.get('ids');check(isinstance(ids,list) and 1<=len(ids)<=100 and all(isinstance(i,str) for i in ids) and len(set(ids))==len(ids),'invalid_ids')
 versions=raw.get('question_versions');check(isinstance(versions,dict) and set(versions)==set(ids),'invalid_question_versions')
 eligible=app.public_content()
 for qid in ids:
  q=eligible.get(qid);check(q is not None and versions[qid]==q['version_id'],'question_unavailable_or_version_changed')
  check(q.get('source',{}).get('kind') not in ['exam','exam_scan'],'private_question')
  for ref in q.get('figure_refs',[]):
   if ref.get('purpose') in ['question_figure_candidate','solution_figure_candidate']:
    asset=app.asset_registry.get(ref.get('asset_id'),{});check(asset.get('visibility')=='controlled_shared' and bool(asset.get('relative_blob')),'required_private_asset')
 node_ids=raw.get('node_ids',[]);check(isinstance(node_ids,list) and all(isinstance(n,str) for n in node_ids),'invalid_nodes')
 value={k:copy.deepcopy(raw[k]) for k in FIELDS if k in raw}
 grade=value.get('grade');check(str(grade) in ['6','7','8','9'],'invalid_grade');value['grade']=int(grade)
 for key,maxlen in [('description',3000),('scope_note',2000),('level',80),('objective_level',80),('series_id',100)]:
  if key in value:check(isinstance(value[key],str) and len(value[key])<=maxlen,'invalid_'+key)
 if 'estimated_minutes' in value:check(type(value['estimated_minutes']) in [int,float] and 1<=value['estimated_minutes']<=300,'invalid_duration')
 if 'round' in value:check(type(value['round']) is int and 1<=value['round']<=2000,'invalid_round')
 scene=value.get('scene');check(scene is None or scene in SCENES,'invalid_scene')
 if scene:check(value.get('term') in TERMS,'term_required')
 if 'point_values' in value:
  points=value['point_values'];check(isinstance(points,list) and len(points)==len(ids) and all(type(n) in [int,float] and 0<n<=100 for n in points),'invalid_points')
  check(sum(points)==value.get('total_points'),'total_points_mismatch')
 value.update(ids=copy.deepcopy(ids),question_versions=copy.deepcopy(versions),node_ids=copy.deepcopy(node_ids))
 value['practice_kind']=value.get('practice_kind') if value.get('practice_kind') in ['短练','专题','综合'] else '专题'
 value['version_id']=pid+'@'+hashlib.sha256(canonical(value).encode()).hexdigest()[:20]
 return value

def definitions(app,raw_bundle=None):
 if raw_bundle is None:raw_bundle=json.loads((app.preset_path).read_text(encoding='utf-8-sig'))
 check(isinstance(raw_bundle,dict) and raw_bundle.get('schema') in ['shiji-preset-papers-v1','shiji-preset-papers-v2'],'invalid_preset_bundle')
 rows=raw_bundle.get('papers');check(isinstance(rows,list) and len(rows)<=2000,'invalid_preset_bundle')
 counts=Counter(p.get('id') for p in rows if isinstance(p,dict) and isinstance(p.get('id'),str));valid=[];rejected=0
 for row in rows:
  try:
   check(isinstance(row,dict) and counts.get(row.get('id'))==1,'duplicate_or_missing_id');valid.append(validate(app,row))
  except (ValueError,TypeError,KeyError):rejected+=1
 return sorted(valid,key=lambda p:p['id']),rejected

def bundle(app,unavailable=None,raw_bundle=None):
 rows,rejected=definitions(app,raw_bundle);blocked=set(unavailable or [])
 return {'schema':'shiji-preset-papers-v1','papers':[{**p,'available':not bool(blocked.intersection(p['ids']))} for p in rows],'shared_definition_only':True,'unavailable_definitions':rejected}

def query_value(query,key,default=''):
 values=query.get(key,[default]);check(isinstance(values,list) and len(values)==1,'invalid_'+key);return values[0]

def series_view(rows,matched_ids):
 groups={}
 for p in rows:
  if p.get('series_id'):groups.setdefault(p['series_id'],[]).append(p)
 result=[]
 for sid,items in sorted(groups.items()):
  items=sorted(items,key=lambda p:(p.get('round',0),p['id']));ids=[p['id'] for p in items];matched=sum(pid in matched_ids for pid in ids)
  if not matched:continue
  grades={p['grade'] for p in items};terms={p.get('term','') for p in items};scenes={p.get('scene','') for p in items}
  grade=next(iter(grades)) if len(grades)==1 else None;term=next(iter(terms)) if len(terms)==1 else '';scene=next(iter(scenes)) if len(scenes)==1 else ''
  group={'id':sid,'title':(str(grade)+'年级' if grade else '跨年级')+term+('基础周练系列' if scene=='weekly' else '系列训练'),'grade':grade,'term':term,'scene':scene,'paper_ids':ids,'paper_versions':{p['id']:p['version_id'] for p in items},'paper_count':len(ids)}
  group['version_id']=sid+'@'+hashlib.sha256(canonical(group).encode()).hexdigest()[:20];group['matched_count']=matched;result.append(group)
 return result

def catalog(app,query,unavailable=None,raw_bundle=None):
 rows,rejected=definitions(app,raw_bundle);blocked=set(unavailable or [])
 grade=query_value(query,'grade');term=query_value(query,'term');scene=query_value(query,'scene');area=query_value(query,'area','all');kind=query_value(query,'kind');search=query_value(query,'q').strip().casefold();time=query_value(query,'time')
 check(not grade or grade in ['6','7','8','9'],'invalid_grade_filter');check(not term or term in TERMS,'invalid_term_filter');check(not scene or scene in SCENES,'invalid_scene_filter');check(area in ['all','system','topic'],'invalid_area_filter');check(len(search)<=200,'query_too_long');check(time in ['','10','20','long'],'invalid_time_filter')
 try:page=int(query_value(query,'page','1'));limit=int(query_value(query,'limit','12'))
 except (ValueError,TypeError):raise ValueError('invalid_pagination')
 check(page>=1 and 1<=limit<=24,'invalid_pagination')
 base=[p for p in rows if (not grade or str(p['grade'])==grade)]
 counts={s:sum(p.get('scene')==s and (not term or p.get('term')==term) for p in base) for s in sorted(SCENES)}
 names={n['id']:n.get('name','') for n in app.catalog.get('nodes',[])}
 filtered=[p for p in base if (area!='system' or p.get('scene')) and (area!='topic' or not p.get('scene')) and (not scene or p.get('scene')==scene) and (not term or not p.get('scene') or p.get('term')==term) and (not kind or p.get('practice_kind')==kind) and (not search or search in (' '.join([p['title'],p.get('description',''),*[names.get(n,'') for n in p['node_ids']]])).casefold())]
 if time:filtered=[p for p in filtered if ('estimated_minutes' in p and (p['estimated_minutes']<=10 if time=='10' else 10<p['estimated_minutes']<=20 if time=='20' else p['estimated_minutes']>20))]
 total=len(filtered);pages=max(1,math.ceil(total/limit));page=min(page,pages)
 summaries=[]
 for p in filtered[(page-1)*limit:page*limit]:
  # Explicit whitelist: question IDs, solutions, grading rubrics and user facts never enter summaries.
  value={k:copy.deepcopy(p[k]) for k in FIELDS if k in p and k!='point_values'}
  value.update(version_id=p['version_id'],question_count=len(p['ids']),available=not bool(blocked.intersection(p['ids'])))
  summaries.append(value)
 return {'schema':'shiji-paper-catalog-v2','papers':summaries,'page':page,'limit':limit,'total':total,'pages':pages,'scene_counts':counts,'system_total':sum(counts.values()),'topic_total':sum(not p.get('scene') for p in base),'series':series_view(rows,{p['id'] for p in filtered}),'unavailable_definitions':rejected,'shared_definition_only':True,'includes_question_content':False}

def detail(app,pid,version='',unavailable=None,raw_bundle=None):
 rows,_=definitions(app,raw_bundle);paper=next((p for p in rows if p['id']==pid),None)
 if paper is None:raise KeyError('paper_not_found')
 if version and version!=paper['version_id']:raise ValueError('paper_version_changed')
 return {'schema':'shiji-paper-detail-v2','paper':{**paper,'available':not bool(set(unavailable or []).intersection(paper['ids']))},'shared_definition_only':True}
