"""Finite curated exam blueprints; pure selection, no student scoring or writes."""
import copy,hashlib,json,re
from pathlib import Path

SCHEMA='shiji-auto-exam-blueprints-v1'
DEFINITION='shiji-auto-exam-definition-v1'
CROSS_POLICY='whole_library_qualified_v1'
RULE_FIELDS={'id','title','grade','term','scene','scope_note','estimated_minutes','sections'}
GRADES={6:'六年级',7:'七年级',8:'八年级',9:'九年级'}
TERMS={'第一学期','第二学期'}
SCENES={'month1','midterm','month3','final','weekly'}

class ExamError(ValueError):
 def __init__(self,code,details=None):super().__init__(code);self.details=details or {}

def check(value,code,details=None):
 if not value:raise ExamError(code,details)

def canonical(v):return json.dumps(v,ensure_ascii=False,sort_keys=True,separators=(',',':'))
def digest(v):return hashlib.sha256(canonical(v).encode()).hexdigest()
def seed_value(v):
 check(isinstance(v,str) and re.fullmatch('[A-Za-z0-9_-]{1,80}',v),'invalid_exam_seed');return v

def load(app):
 path=Path(__file__).with_name('exam-blueprints.json')
 stat=path.stat()
 cache_key=(path,stat.st_mtime_ns,stat.st_size)
 cached=getattr(app,'_exam_blueprint_cache',None)
 if cached and cached[0]==cache_key:return cached[1]
 raw=json.loads(path.read_text(encoding='utf-8-sig'))
 check(isinstance(raw,dict) and set(raw)=={'schema','blueprints'} and raw['schema']==SCHEMA,'invalid_exam_registry')
 check(isinstance(raw['blueprints'],list) and len(raw['blueprints'])<=100,'invalid_exam_registry')
 result=[];seen=set()
 for row in raw['blueprints']:
  value=validate_rule(app,row);check(value['id'] not in seen,'duplicate_exam_blueprint');seen.add(value['id']);result.append(value)
 app._exam_blueprint_cache=(cache_key,result)
 return result

def validate_rule(app,raw):
 check(isinstance(raw,dict) and RULE_FIELDS<=set(raw),'invalid_exam_blueprint')
 rule={k:copy.deepcopy(raw[k]) for k in RULE_FIELDS};pid=rule['id']
 if raw.get('source_policy') is not None:
  check(raw['source_policy']==CROSS_POLICY,'invalid_exam_source_policy');rule['source_policy']=CROSS_POLICY
 check(isinstance(pid,str) and re.fullmatch('[A-Za-z0-9_.:-]{1,100}',pid),'invalid_exam_blueprint_id')
 check(type(rule['grade']) is int and rule['grade'] in GRADES and rule['term'] in TERMS and rule['scene'] in SCENES,'unsupported_exam_scope')
 if 'match_swap_difficulty' in raw:
  check(raw['match_swap_difficulty'] is True,'invalid_exam_swap_difficulty_rule')
  rule['match_swap_difficulty']=True
 if 'total_points' in raw:
  total=raw['total_points']
  check(type(total) is int and 0<=total<=100 and (total>0 or rule['scene']=='weekly'),'invalid_exam_total')
  if total!=100:rule['total_points']=total
 if 'variant' in raw:
  variant=raw['variant']
  check(isinstance(variant,dict) and set(variant)=={'id','label'},'invalid_exam_variant')
  check(isinstance(variant['id'],str) and re.fullmatch('[a-z0-9_-]{1,40}',variant['id']),'invalid_exam_variant')
  check(isinstance(variant['label'],str) and 1<=len(variant['label'].strip())<=60,'invalid_exam_variant')
  rule['variant']=copy.deepcopy(variant)
 for k,maxlen in [('title',100),('scope_note',2000)]:check(isinstance(rule[k],str) and 1<=len(rule[k])<=maxlen,'invalid_exam_'+k)
 check(type(rule['estimated_minutes']) is int and 1<=rule['estimated_minutes']<=300,'invalid_exam_minutes')
 sections=rule['sections'];check(isinstance(sections,list) and 1<=len(sections)<=10,'invalid_exam_sections')
 eligible=app.public_content();seen=set();section_ids=set();count=0;total=0
 for section in sections:
  check(isinstance(section,dict) and {'id','title','type','count','points','pool'}<=set(section),'invalid_exam_section')
  section_id=section['id'];check(isinstance(section_id,str) and re.fullmatch('[a-z0-9_-]{1,40}',section_id) and section_id not in section_ids,'invalid_exam_section_id');section_ids.add(section_id)
  check(isinstance(section['title'],str) and 1<=len(section['title'])<=100 and section['type'] in ['choice','fill','calculation','number_theory','application','solution'],'invalid_exam_section_type')
  points=section['points']
  point_range=range(1,31) if rule.get('total_points',100)>0 else (0,)
  check(type(section['count']) is int and 1<=section['count']<=30 and type(points) is int and points in point_range,'invalid_exam_section_score')
  pool=section['pool'];check(isinstance(pool,list) and section['count']<=len(pool)<=300,'exam_pool_shortage',{'section':section_id,'required':section['count'],'available':len(pool) if isinstance(pool,list) else 0})
  clean=[]
  for entry in pool:
   check(isinstance(entry,dict) and {'id','version_id','scope_tag','source_note'}<=set(entry),'invalid_exam_pool_entry')
   qid=entry['id'];check(isinstance(qid,str) and qid not in seen,'duplicate_exam_pool_question');seen.add(qid)
   q=eligible.get(qid);check(q is not None and q.get('version_id')==entry['version_id'],'exam_question_version_changed',{'id':qid})
   check(q.get('source',{}).get('kind') not in ['exam','exam_scan'],'private_exam_question')
   original_grade=app.display_grade(q)
   alignment=entry.get('curriculum_alignment')
   if alignment is None:
    check(original_grade==GRADES[rule['grade']],'exam_question_grade_mismatch',{'id':qid})
   else:
    check(rule.get('source_policy')==CROSS_POLICY and isinstance(alignment,dict) and set(alignment)=={'original_grade','section','basis'},'invalid_exam_curriculum_alignment',{'id':qid})
    from_grade=alignment['original_grade']
    section_ref=alignment['section']
    basis=alignment['basis']
    check(type(from_grade) is int and from_grade in GRADES and from_grade!=rule['grade'] and original_grade==GRADES[from_grade],'invalid_exam_curriculum_grade',{'id':qid})
    check(isinstance(section_ref,str) and re.fullmatch(r'[1-9][0-9]?(?:\.[1-9][0-9]?)?',section_ref) is not None and isinstance(basis,str) and 1<=len(basis.strip())<=240,'invalid_exam_curriculum_reference',{'id':qid})
   for field in ['scope_tag','source_note']:check(isinstance(entry[field],str) and 1<=len(entry[field])<=1500,'missing_exam_curation')
   family=entry.get('scope_family');check(isinstance(family,str) and re.fullmatch('[a-z0-9_-]{1,40}',family),'invalid_exam_scope_family')
   value={k:copy.deepcopy(entry[k]) for k in ['id','version_id','scope_tag','scope_family','source_note']}
   if rule.get('source_policy')==CROSS_POLICY:
    series=q.get('source_series');check(isinstance(series,str) and 1<=len(series)<=80,'exam_source_series_missing')
    group=entry.get('equivalent_group')
    check(group is None or isinstance(group,str) and re.fullmatch('[A-Za-z0-9_.:-]{1,100}',group),'invalid_exam_equivalent_group')
    value.update(source_series=series,content_key='curated:'+group if group else question_key(q))
   if alignment is not None:value['curriculum_alignment']=copy.deepcopy(alignment)
   if rule.get('match_swap_difficulty'):value['difficulty']=q.get('difficulty')
   clean.append(value)
  quotas=section.get('quota_rules',[]);check(isinstance(quotas,list) and len(quotas)<=10,'invalid_exam_quotas');families=set()
  for quota in quotas:
   check(isinstance(quota,dict) and set(quota) in [{'field','equals','min'},{'field','equals','exact'}] and quota['field']=='scope_family','invalid_exam_quota')
   family=quota['equals'];amount=quota.get('exact',quota.get('min'));check(isinstance(family,str) and family not in families and any(q['scope_family']==family for q in clean) and type(amount) is int and 0<=amount<=section['count'],'invalid_exam_quota');families.add(family)
  rotate_tags=section.get('rotate_scope_tags',False)
  check(type(rotate_tags) is bool and (not rotate_tags or rule.get('source_policy')==CROSS_POLICY),'invalid_exam_scope_rotation')
  section={k:copy.deepcopy(section[k]) for k in ['id','title','type','count','points']}
  section.update(pool=clean,quota_rules=copy.deepcopy(quotas))
  if rotate_tags:section['rotate_scope_tags']=True
  sections[sections.index(next(s for s in sections if s['id']==section_id))]=section
  choose(section,clean,'validate',set())
  count+=section['count'];total+=section['count']*section['points']
 check(1<=count<=30 and total==rule.get('total_points',100),'invalid_exam_total')
 rule['version_id']=pid+'@'+digest(rule)[:24];return rule

def question_key(q):
 # Conservative exact-content deduplication. Do not merge different numbers or conditions.
 text=re.sub(r'\s+','',q.get('statement',''))
 return digest({'statement':text,'options':q.get('options')})

def source_filter(rule,value=()):
 if isinstance(value,str):value=value.split('|') if value else []
 check(isinstance(value,(list,tuple)) and len(value)<=1 and all(isinstance(x,str) for x in value),'invalid_exam_sources')
 allowed={q.get('source_series') for s in rule['sections'] for q in s['pool']};selected=sorted(set(value))
 check(not selected or rule.get('source_policy')==CROSS_POLICY and set(selected)<=allowed,'invalid_exam_sources');return selected

def scoped_pool(section,blocked,sources):return [q for q in section['pool'] if q['id'] != 'TAL6B001G6-65-2-03' and q['id'] not in blocked and (not sources or q.get('source_series') in sources)]

def public_summary(rule,blocked=(),sources=(),with_options=True):
 sources=source_filter(rule,sources)
 blocked=set(blocked);sections=[]
 for s in rule['sections']:
  pool=scoped_pool(s,blocked,sources);available=len({q.get('content_key',q['id']) for q in pool});shortage={}
  try:choose(s,pool,'summary',set());ready=True
  except ExamError as e:ready=False;shortage=e.details
  section={k:copy.deepcopy(s[k]) for k in ['id','title','type','count','points']}|{'available_count':available,'total_points':s['count']*s['points'],'quota_rules':copy.deepcopy(s['quota_rules']),'available':ready}
  if rule.get('source_policy')==CROSS_POLICY:section.update(shortage=shortage,candidate_count=len(pool),source_counts={name:len({q['content_key'] for q in pool if q['source_series']==name}) for name in sorted({q['source_series'] for q in pool})})
  sections.append(section)
 value={k:copy.deepcopy(rule[k]) for k in ['id','version_id','title','grade','term','scene','scope_note','estimated_minutes']}|{'sections':sections,'question_count':sum(s['count'] for s in sections),'total_points':rule.get('total_points',100),'available':all(s['available'] for s in sections),'difficulty_basis':'编辑常规目标；沿用原难度标签，不声称实测等难','duration_basis':'editor_suggestion_not_measured'}
 if 'variant' in rule:value['variant']=copy.deepcopy(rule['variant'])
 if rule.get('source_policy')==CROSS_POLICY:
  counts={};all_names=sorted({q['source_series'] for s in rule['sections'] for q in s['pool']})
  for s in sections:
   for name,count in s['source_counts'].items():counts[name]=counts.get(name,0)+count
  entries=[q for s in rule['sections'] for q in scoped_pool(s,blocked,sources)]
  value.update(source_policy=CROSS_POLICY,source_filter=list(sources),source_counts=counts,pool_entry_count=len(entries),pool_question_count=len({q['content_key'] for q in entries}),preferred=True)
  aligned_count=len({q['content_key'] for q in entries if 'curriculum_alignment' in q})
  if aligned_count:value['curriculum_alignment_count']=aligned_count
  if with_options:value['source_options']=[{'name':name,**public_summary(rule,blocked,[name],False)} for name in all_names]
 return value

def rules(app,blocked=(),query=None):
 candidates=load(app)
 if query:
  check(set(query)=={'grade','term','scene'},'invalid_exam_blueprint_query')
  grade=one(query,'grade');term=one(query,'term');scene=one(query,'scene')
  check(grade in {'6','7','8','9'} and term in TERMS and scene in SCENES,'invalid_exam_blueprint_query')
  candidates=[rule for rule in candidates if rule['grade']==int(grade) and rule['term']==term and rule['scene']==scene]
 return {'schema':SCHEMA,'blueprints':[public_summary(rule,blocked) for rule in candidates],'shared_definition_only':True}

def find(app,pid,version):
 rule=next((r for r in load(app) if r['id']==pid),None);check(rule is not None,'exam_blueprint_not_found')
 check(rule['version_id']==version,'exam_blueprint_version_changed');return rule

def make_definition(rule,seed,selections,sources=()):
 sections=[]
 for section in rule['sections']:
  pool={r['id']:r for r in section['pool']}
  fields=['id','version_id','scope_tag','scope_family']+(['source_series'] if rule.get('source_policy')==CROSS_POLICY else [])
  items=[]
  for qid in selections[section['id']]:
   entry=pool[qid]
   item={k:entry[k] for k in fields}
   if 'curriculum_alignment' in entry:item['curriculum_alignment']=copy.deepcopy(entry['curriculum_alignment'])
   items.append(item)
  sections.append({k:copy.deepcopy(section[k]) for k in ['id','title','type','points']}|{'items':items})
 value={'schema':DEFINITION,'blueprint_id':rule['id'],'blueprint_version':rule['version_id'],'title':rule['title'],'grade':rule['grade'],'term':rule['term'],'scene':rule['scene'],'scope_note':rule['scope_note'],'estimated_minutes':rule['estimated_minutes'],'duration_basis':'editor_suggestion_not_measured','score_basis':'editor_assigned_not_student_score','seed':seed,'sections':sections,'total_points':rule.get('total_points',100),'question_count':sum(len(s['items']) for s in sections)}
 if 'variant' in rule:value['variant']=copy.deepcopy(rule['variant'])
 if rule.get('source_policy')==CROSS_POLICY:value.update(schema='shiji-auto-exam-definition-v2',source_policy=CROSS_POLICY,source_filter=source_filter(rule,sources))
 value['definition_id']='auto-exam@'+digest(value)[:24];return value

def ids(value):return [q['id'] for s in value['sections'] for q in s['items']]

def validate_definition(app,value,blocked=()):
 check(isinstance(value,dict) and len(canonical(value))<=50000,'invalid_exam_definition');seed=seed_value(value.get('seed'))
 rule=find(app,value.get('blueprint_id'),value.get('blueprint_version'));sections=value.get('sections');check(isinstance(sections,list) and len(sections)==len(rule['sections']),'invalid_exam_definition_sections')
 sources=source_filter(rule,value.get('source_filter',[]));cross=rule.get('source_policy')==CROSS_POLICY
 selected={};seen=set();seen_content=set();blocked=set(blocked)
 for actual,expected in zip(sections,rule['sections']):
  check(isinstance(actual,dict) and actual.get('id')==expected['id'] and isinstance(actual.get('items'),list) and len(actual['items'])==expected['count'],'exam_structure_mismatch')
  pool={q['id']:q for q in expected['pool']};chosen=[]
  for row in actual['items']:
   required={'id','version_id','scope_tag','scope_family'}|({'source_series'} if cross else set())
   check(isinstance(row,dict),'invalid_exam_selected_item')
   qid=row.get('id')
   registered=pool.get(qid) if isinstance(qid,str) else None
   if registered and 'curriculum_alignment' in registered:required.add('curriculum_alignment')
   check(set(row)==required,'invalid_exam_selected_item')
   check(isinstance(qid,str) and qid in pool and qid not in seen and qid not in blocked and row['version_id']==pool[qid]['version_id'],'exam_selected_question_invalid')
   if cross:
    check((not sources or pool[qid]['source_series'] in sources) and pool[qid]['content_key'] not in seen_content,'exam_source_or_duplicate_content_invalid');seen_content.add(pool[qid]['content_key'])
   seen.add(qid);chosen.append(qid)
  for quota in expected['quota_rules']:
   found=sum(pool[q]['scope_family']==quota['equals'] for q in chosen)
   check(found==quota['exact'] if 'exact' in quota else found>=quota['min'],'exam_scope_quota_mismatch')
  selected[expected['id']]=chosen
 derived=make_definition(rule,seed,selected,sources);check(canonical(derived)==canonical(value),'exam_definition_tampered');return derived

def choose(section,pool,seed,old):
 if pool and 'source_series' in pool[0]:return choose_cross(section,pool,seed,old)
 rank=lambda q:(q['id'] in old,hashlib.sha256((seed+'|'+section['id']+'|'+q['id']).encode()).hexdigest())
 selected=[];caps={q['equals']:q['exact'] for q in section['quota_rules'] if 'exact' in q}
 for quota in section['quota_rules']:
  need=quota.get('exact',quota.get('min'));available=sorted((q for q in pool if q['scope_family']==quota['equals']),key=rank)
  check(len(available)>=need,'exam_pool_shortage',{'section_id':section['id'],'scope_family':quota['equals'],'required':need,'available':len(available)})
  selected.extend(available[:need])
 check(len(selected)<=section['count'],'invalid_exam_quotas')
 for entry in sorted(pool,key=rank):
  if len(selected)==section['count']:break
  if entry in selected:continue
  family=entry['scope_family']
  if family in caps and sum(q['scope_family']==family for q in selected)>=caps[family]:continue
  selected.append(entry)
 check(len(selected)==section['count'],'exam_pool_shortage',{'section_id':section['id'],'required':section['count'],'available':len(selected)})
 return [q['id'] for q in sorted(selected,key=rank)]

def choose_cross(section,pool,seed,old):
 selected=[];contents=set();old_contents={q['content_key'] for q in section['pool'] if q['id'] in old}
 caps={q['equals']:q['exact'] for q in section['quota_rules'] if 'exact' in q}
 def rank(q):
  reuse=q['id'] in old or q['content_key'] in old_contents
  series_count=sum(x['source_series']==q['source_series'] for x in selected)
  random_id=hashlib.sha256((seed+'|'+section['id']+'|'+q['id']).encode()).hexdigest()
  if not section.get('rotate_scope_tags'):return (reuse,series_count,random_id)
  tag=q['scope_tag']
  tag_count=sum(x['scope_tag']==tag for x in selected)
  random_tag=hashlib.sha256((seed+'|'+section['id']+'|tag|'+tag).encode()).hexdigest()
  return (reuse,tag_count,random_tag,series_count,random_id)
 def pick(candidates,need,family=None):
  for _ in range(need):
   options=[q for q in candidates if q['content_key'] not in contents and (q['scope_family'] not in caps or sum(x['scope_family']==q['scope_family'] for x in selected)<caps[q['scope_family']])]
   check(bool(options),'exam_pool_shortage',{'section_id':section['id'],'scope_family':family,'required':section['count'],'available':len(selected)})
   q=min(options,key=rank);selected.append(q);contents.add(q['content_key'])
 for quota in section['quota_rules']:pick([q for q in pool if q['scope_family']==quota['equals']],quota.get('exact',quota.get('min')),quota['equals'])
 check(len(selected)<=section['count'],'invalid_exam_quotas');pick(pool,section['count']-len(selected))
 return [q['id'] for q in sorted(selected,key=lambda q:hashlib.sha256((seed+'|'+section['id']+'|'+q['id']).encode()).hexdigest())]

def generate(app,query,blocked=()):
 check(set(query)<= {'blueprint_id','blueprint_version','seed','previous','sources'},'unknown_exam_query')
 get=lambda k,default='':one(query,k,default)
 rule=find(app,get('blueprint_id'),get('blueprint_version'));seed=seed_value(get('seed'));previous=get('previous')
 sources=source_filter(rule,get('sources'));check(len(previous)<=12000,'invalid_previous_exam_ids');old=previous.split(',') if previous else []
 check(len(old)<=100 and all(re.fullmatch('[A-Za-z0-9_.:-]{1,100}',x) for x in old),'invalid_previous_exam_ids');old=set(old);blocked=set(blocked);selected={};short=[];used_content=set()
 for section in rule['sections']:
  pool=scoped_pool(section,blocked,sources)
  if rule.get('source_policy')==CROSS_POLICY:pool=[q for q in pool if q['content_key'] not in used_content]
  try:
   selected[section['id']]=choose(section,pool,seed,old)
   if rule.get('source_policy')==CROSS_POLICY:used_content.update(q['content_key'] for q in pool if q['id'] in selected[section['id']])
  except ExamError as e:
   if str(e)!='exam_pool_shortage':raise
   short.append(e.details)
 check(not short,'exam_pool_shortage',{'sections':short})
 definition=make_definition(rule,seed,selected,sources);validate_definition(app,definition,blocked);return {'schema':'shiji-auto-exam-candidate-v1','definition':definition,'shared_definition_only':True,'creates_learning_records':False,'new_questions_vs_previous':len(set(ids(definition))-old) if old else len(ids(definition))}

def one(query,key,default=''):
 value=query.get(key,[default]);check(isinstance(value,list) and len(value)==1 and isinstance(value[0],str),'invalid_exam_query_'+key);return value[0]

def swap(app,query,blocked=()):
 check(set(query)=={'definition','question_id','seed'},'invalid_exam_swap_query');raw=one(query,'definition');check(len(raw)<=50000,'invalid_exam_definition')
 try:value=json.loads(raw)
 except (ValueError,TypeError):raise ExamError('invalid_exam_definition')
 value=validate_definition(app,value,blocked);rule=find(app,value['blueprint_id'],value['blueprint_version']);seed=seed_value(one(query,'seed'));qid=one(query,'question_id');selected={s['id']:[q['id'] for q in s['items']] for s in value['sections']};used=set(ids(value));section=next((s for s in rule['sections'] if qid in selected[s['id']]),None);check(section is not None,'exam_question_not_selected')
 original=next(q for q in section['pool'] if q['id']==qid)
 sources=source_filter(rule,value.get('source_filter',[]));cross=rule.get('source_policy')==CROSS_POLICY;used_content={q.get('content_key') for s in rule['sections'] for q in s['pool'] if q['id'] in used}
 candidates=[q['id'] for q in section['pool'] if q['id'] not in used and q['id'] not in set(blocked) and q['scope_family']==original['scope_family'] and q['scope_tag']==original['scope_tag'] and (not cross or (not sources or q['source_series'] in sources) and q['content_key'] not in used_content)]
 if rule.get('match_swap_difficulty'):
  difficulty=original['difficulty']
  same_difficulty={q['id'] for q in section['pool'] if type(difficulty) is int and q['difficulty']==difficulty}
  candidates=[candidate for candidate in candidates if candidate in same_difficulty]
 check(bool(candidates),'exam_no_replacement',{'section_id':section['id']})
 chosen=min(candidates,key=lambda q:hashlib.sha256((seed+'|'+section['id']+'|'+q).encode()).hexdigest());position=selected[section['id']].index(qid);selected[section['id']][position]=chosen
 return {'schema':'shiji-auto-exam-candidate-v1','definition':make_definition(rule,seed,selected,sources),'shared_definition_only':True,'creates_learning_records':False,'replaced':{'old_id':qid,'new_id':chosen,'section_id':section['id']}}

def validate_saved(app,value,question_ids,snapshots,previous=None):
 if previous and canonical(previous.get('exam_definition'))==canonical(value) and previous.get('ids')==question_ids:derived=copy.deepcopy(value)
 else:derived=validate_definition(app,value)
 check(isinstance(derived,dict) and ids(derived)==question_ids,'saved_exam_order_mismatch')
 for section in derived['sections']:
  for item in section['items']:check(snapshots[item['id']].get('version_id')==item['version_id'],'saved_exam_snapshot_version_mismatch')
 return derived
