'use strict';
let UX={grade:'',minutes:15,rotation:0,centerKind:'',centerTime:'',centerSearch:'',centerPage:1,publicIds:[],homeQuestionID:'',jumpID:'',galleryRotation:0,presets:[],ready:false,studyType:'',studyState:'',studyOrigin:'',search:'',tab:'questions',studyKey:'',mapView:'graph',mapMode:'personal',mapDomain:'number'};
const uxButton=(label,action,value='',cls='')=>`<button type="button" class="button ${cls}" data-ux-action="${action}" data-value="${esc(value)}">${label}</button>`;
const uxBaseRoute=route,uxBaseClear=clearPrivate,uxBaseHistory=history,uxBaseRunner=runner,uxBasePaper=paperDetail,uxBaseBank=bank,uxBaseQuestion=question;
route=function(){const r=uxBaseRoute();if(r==='practice')return 'learning/practice';if(r==='papers'||r==='analyses')return 'learning/exam';if(r==='history')return 'events';if(r==='topics')return 'center';if(r==='evaluation')return 'knowledge';if(r==='analysis')return 'insights';if(r.startsWith('paper/'))return 'study/paper/'+r.slice(6);return r};
clearPrivate=function(){window.ShijiKnowledgeGraph?.destroy();UX={grade:'',minutes:15,rotation:0,centerKind:'',centerTime:'',centerSearch:'',centerPage:1,publicIds:[],homeQuestionID:'',jumpID:'',galleryRotation:0,presets:[],ready:false,studyType:'',studyState:'',studyOrigin:'',search:'',tab:'questions',studyKey:'',mapView:'graph',mapMode:'personal',mapDomain:'number'};uxBaseClear()};
const uxDay=t=>t?new Date(t).toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'}):'';
const uxWrong=a=>['wrong','partial','blank'].includes(viewResult(a.result));
function uxGrade(q){const v=q?.grade||q?.source?.grade||q?.tags?.grade?.[0]||'';const map={'六':6,'七':7,'八':8,'九':9};return String(v).match(/[6-9]/)?.[0]||String(map[String(v)[0]]||'')}
async function loadPublicQuestionIDs(){
 if(!UX.publicIds.length){const value=await publicRequest('/api/v1/public/search?q=');UX.publicIds=value.ids}
 return UX.publicIds;
}
async function uxPrepare(page,id,qid){
 if(!user()){UX.mapMode='shared';if(UX.mapDomain==='number'&&!UX.ready)UX.mapDomain='all'}
 if(!UX.ready){UX.ready=true;if(!UX.grade){const last=attempts().slice().sort((a,b)=>String(b.at||'').localeCompare(String(a.at||'')))[0];UX.grade=uxGrade(Q[last?.qid])}}
 if(page==='home'&&!UX.presetsLoaded){const g=generation,v=user()?await privateRequest('/api/v1/learning/presets'):await publicRequest('/api/v1/public/presets');if(!isCurrent(g))return;UX.presets=v.papers;UX.presetsLoaded=true}
 if(page==='home'){
  if(!UX.homeQuestionID){const pool=UX.presets.filter(p=>p.available&&uxPaperKind(p)==='短练').flatMap(p=>p.ids);const day=uxDay(new Date()).split('').reduce((n,c)=>n+c.charCodeAt(0),0);UX.homeQuestionID=pool[day%pool.length]||''}
  if(UX.homeQuestionID)await ensureQuestionPrompt(UX.homeQuestionID);
 }
 if(page==='study'){const key=id+'/'+qid;if(UX.studyKey!==key){UX.studyKey=key;UX.tab='questions'}if(id==='practice'){const s=user().sessions.find(x=>x.id===qid);if(s)await loadSnapshotAssets(Object.values(s.snapshots))}if(id==='paper'&&UX.tab==='analysis')await getArchive()}
}
let mobileNavOpen=false,mobileNavRoute="";
function renderShell(){
 const page=route().split('/')[0],active=page==='q'?'bank':['learning','study','run','paper-question','attempt-question'].includes(page)?'learning':page,personal=!['center','bank','q'].includes(page)&&!(page==='knowledge'&&(!user()||UX.mapMode==='shared'))&&!(page==='home'&&!user());
 const sidebar=$('#sidebar');
 if(mobileNavRoute!==route()){mobileNavOpen=false;mobileNavRoute=route()}
 sidebar.innerHTML=`<div class="mobile-shell-head"><a class="brand" href="#home"><img src="logo.png" alt=""><span><strong>拾级</strong><small>STEP BY STEP</small></span></a><button type="button" class="mobile-nav-toggle" aria-expanded="false" aria-controls="mobileNavContent">导航</button></div><div id="mobileNavContent"><nav class="ux-main-nav" aria-label="主导航"><div class="ux-nav-home">${navItem('学习首页','home','home',active==='home')}</div><section class="ux-nav-group" aria-label="探索与发现"><p class="nav-label">探索与发现</p>${navItem('公共题库','bank','book',active==='bank')}${navItem('系统试卷','center','paper',active==='center')}${navItem('知识地图','knowledge','map',active==='knowledge')}</section><section class="ux-nav-group" aria-label="我的学习"><p class="nav-label">我的学习</p>${navItem('学习档案','learning','archive',active==='learning')}${navItem('我的错题','wrong','wrong',active==='wrong')}${navItem('学习分析','insights','chart',active==='insights')}${navItem('学习记录','events','clock',active==='events')}</section></nav><div class="aside-bottom"><div class="library-note"><strong>先探索，再留下自己的足迹</strong>公共内容随时浏览<br>个人作答独立保存</div>${navItem('账号与设置','settings','settings',active==='settings')}</div></div>`;
 const menu=sidebar.querySelector('.mobile-nav-toggle');
 const showMenu=open=>{
  mobileNavOpen=open;
  sidebar.toggleAttribute('data-mobile-open',open);
  menu.setAttribute('aria-expanded',String(open));
  menu.textContent=open?'收起导航':'导航';
 };
 showMenu(mobileNavOpen);
 sidebar.onclick=e=>{
  if(e.target.closest('.mobile-nav-toggle'))showMenu(!mobileNavOpen);
  else if(e.target.closest('.nav-item,.brand'))showMenu(false);
 };
 sidebar.onkeydown=e=>{
  if(e.key==='Escape'&&mobileNavOpen){
   e.preventDefault();
   showMenu(false);
   menu.focus();
  }
 };
 const names={home:'学习首页',center:'试卷',bank:'公共题库',q:'题目详情',learning:'学习档案',insights:'学习分析',study:'学习详情',run:'本次答题',events:'学习时间线',wrong:'我的错题',knowledge:'知识地图',settings:'账号与设置',accounts:'账号管理','paper-question':'原题回看','attempt-question':'作答回看'};
 $('#topbar').innerHTML=`<div class="breadcrumb"><span>拾级</span><span>/</span><b>${names[page]||'学习首页'}</b><span class="pill ${personal?'orange':'green'}">${personal?'个人空间':'共享练习'}</span></div><div class="user-actions">${user()?`<button class="user-chip" data-action="account" aria-label="账号与切换"><span class="avatar">${esc(user().name.slice(-1))}</span><span>${esc(user().name)}<small>我的账号</small></span></button>`:btn('登录','account','primary small')}</div>`;
}
function uxPreferences(){return `<div class="ux-preferences"><label>年级<select data-ux-filter="grade"><option value="">全部年级</option>${[6,7,8,9].map(g=>`<option value="${g}" ${UX.grade==g?'selected':''}>${g}年级</option>`).join('')}</select></label><label>今天可用时间<select data-ux-filter="minutes">${[5,15,30].map(x=>`<option value="${x}" ${+UX.minutes===x?'selected':''}>${x}分钟</option>`).join('')}</select></label></div>`}
function uxRecommendations(){
 const open=mistakes().filter(m=>!m.closed).sort((a,b)=>String(b.latest.at||'').localeCompare(String(a.latest.at||''))),wrongIds=open.slice(0,Math.max(1,Math.min(3,Math.floor(UX.minutes/3)))).map(m=>m.qid);
 const counts=new Map();for(const a of attempts())if(uxWrong(a)){const node=(a.question_snapshot||Q[a.qid])?.node;if(node&&node!=='unknown')counts.set(node,(counts.get(node)||0)+1)}
 const ranked=[...counts].sort((a,b)=>b[1]-a[1]),focus=ranked[0],linked=new Set(wrongIds.flatMap(id=>[id,Q[id]?.current_identity?.question_id].filter(Boolean)));
 const correctIDs=new Set(attempts().filter(a=>a.result==='correct').map(a=>a.qid));
 const fresh=questions.filter(q=>!unavailableQuestionIDs.has(q.id)&&!linked.has(q.id)&&(!focus||q.node===focus[0])&&(!UX.grade||uxGrade(q)===UX.grade)&&!correctIDs.has(q.id));
 const offset=UX.rotation*Math.min(3,fresh.length),drill=fresh.slice(offset,offset+3);if(!drill.length&&fresh.length)drill.push(...fresh.slice(0,3));
 const pool=UX.presets.filter(p=>p.available&&(!UX.grade||String(p.grade)===UX.grade));const todayDone=new Set(user().sessions.filter(s=>s.status==='completed'&&uxDay(s.completed)===uxDay(new Date())).map(s=>s.source_type?.split(':')[1]));let eligible=pool.filter(p=>!todayDone.has(p.id));if(!eligible.length)eligible=pool;
 const timed=eligible.filter(p=>p.estimated_minutes<=+UX.minutes),choices=timed.length?timed:eligible;const scored=choices.slice().sort((a,b)=>((b.node_ids.includes(focus?.[0])?10:0)-Math.abs(b.estimated_minutes-UX.minutes)/5)-((a.node_ids.includes(focus?.[0])?10:0)-Math.abs(a.estimated_minutes-UX.minutes)/5));const paper=scored.length?scored[UX.rotation%scored.length]:null;
 return {wrongIds,focus,drillIds:drill.map(q=>q.id),paper,remaining:open.length,todayDone};
}
function home(){
 if(!user())return landing();const r=uxRecommendations(),active=user().sessions.filter(s=>s.status!=='completed'&&composerInListing(s.id)).slice(-1)[0],completedToday=attempts().filter(a=>uxDay(a.at)===uxDay(new Date())).length;
 return `<div class="ux-personal-heading"><div><p class="eyebrow">YOUR LEARNING</p><h2>我的下一步</h2><p class="subtitle">${esc(user().name)}，${completedToday?'今天已留下 '+completedToday+' 次作答。':'从继续练习、错题或新卷中选择一步。'}</p></div>${uxPreferences()}</div>`+
 (active?`<section class="ux-resume"><div><span class="eyebrow">继续上次</span><h2>${esc(active.title)}</h2><p>${(active.answered_count??Object.values(active.responses||{}).filter(r=>String(r.answer||'').trim()).length)} / ${active.ids.length} 道已留下答案 · ${active.status==='draft'?'尚未开始':'进行中'}</p></div>${uxButton('继续这份练习','resume',active.id,'primary')}</section>`:'')+
 `<div class="ux-recommendations"><article class="panel ux-recommendation"><span class="ux-card-icon">${icon('wrong')}</span><p class="eyebrow">回看与再试</p><h2>今日错题复测</h2><p class="ux-card-lead">${r.wrongIds.length?r.wrongIds.length+' 道原错题':'从第一次练习开始'}</p><p class="subtitle">${r.wrongIds.length?'这些题曾有失分记录，尚无后续自报独立、未用提示的正确作答。':'当前没有待复测错题。完成练习后，这里会根据你的记录安排复测。'}</p><div class="ux-card-bottom"><small>${r.wrongIds.length?'预计 '+r.wrongIds.length*3+' 分钟 · 原题快照保留':'无需上传解题过程即可开始'}</small>${r.wrongIds.length?uxButton('开始原题复测','retest-batch',r.wrongIds.join(','),'primary'):uxButton('去练习中心','center','','primary')}</div></article>
 <article class="panel ux-recommendation ux-recommendation-featured"><span class="ux-card-icon">${icon('paper')}</span><p class="eyebrow">一份准备好的练习</p><h2>今日推荐试卷</h2><p class="ux-card-lead">${esc(r.paper?.title||'先选择年级，找到适合的卷子')}</p><p class="subtitle">${r.paper?`${r.paper.grade}年级 · ${r.paper.ids.length} 道 · 预计${r.paper.estimated_minutes}分钟。${!UX.grade?'可先选择年级，再安排适合的练习。':r.focus&&r.paper.node_ids.includes(r.focus[0])?'包含你曾失分的知识点。':(r.paper.estimated_minutes>UX.minutes?'本卷可分次完成，可先练'+UX.minutes+'分钟，进度会保存。':'按所选年级和可用时间安排。')}`:'公共卷子可以直接领取，每次作答单独保存。'}</p><div class="ux-card-bottom"><small>${r.paper?'共享空白卷 · 个人作答':'基础与专题卷，随时可选'}</small>${r.paper?uxButton('查看并开始','preset',r.paper.id,'primary'):uxButton('浏览准备好的卷子','center','','primary')}</div></article>
 <article class="panel ux-recommendation"><span class="ux-card-icon">${icon('map')}</span><p class="eyebrow">围绕一个知识点练习</p><h2>常错专项训练</h2><p class="ux-card-lead">${r.focus?esc(N[r.focus[0]].name):'积累记录，找到练习方向'}</p><p class="subtitle">${r.focus?`这个知识点有 ${r.focus[1]} 条失分记录。${r.focus[1]>=2?'安排几道同类题巩固。':'目前只有一次失分，先作为曾错知识点练习。'}`:'暂无足够的错误证据，不推断你哪里薄弱。可以先做一份基础卷。'}</p><div class="ux-card-bottom"><small>${r.focus&&r.drillIds.length?r.drillIds.length+' 道同类题 · 与今日原题复测去重':'完成练习后逐步形成自己的专项'}</small>${r.focus&&(r.drillIds.length||r.focus)?uxButton('开始专项练习','drill',r.drillIds.join(','),'primary'):uxButton('选择基础练习','center','','primary')}</div></article></div>
 <div class="ux-home-bottom"><p class="subtitle">推荐依据来自自己的作答记录；自评正确与过程核验分开。</p>${uxButton('换一组推荐','rotate','','small')}</div><section class="ux-home-links">${uxButton('浏览题库与自主组卷','bank')}${uxButton('查看我的学习','learning')}${uxButton('回看全部错题','wrong')}${uxButton('打开知识引力图','map')}</section>`;
}
function uxPublicHome(){
 const q=questionPrompts[UX.homeQuestionID]||Q[UX.homeQuestionID],available=UX.presets.filter(p=>p.available),shown=[6,7,8,9].map(g=>{const pool=available.filter(p=>p.grade===g);return pool[(UX.galleryRotation+2)%pool.length]}).filter(Boolean);
 return heading('EXPLORE AND LEARN','学习首页',user()?'公共内容随时探索，下方还有属于你的学习安排。':'先找一道题，或看看准备好的卷子。浏览无需登录，保存个人进度时再登录。')+`<div class="ux-public-home-grid"><section class="panel ux-home-question"><h2>题目跳转</h2><form id="uxJumpForm"><label class="field" for="uxJumpID">输入题号，直达题目<input class="input" id="uxJumpID" name="qid" maxlength="100" value="${esc(UX.jumpID)}" placeholder="例如 ${esc(UX.homeQuestionID||'JDX6U001P011Q01')}" required autocomplete="off"></label><div class="inline"><button type="submit" class="button primary">跳转</button>${uxButton('随机跳题','jump-random','','soft')}</div><p id="uxJumpError" class="ux-jump-error" role="alert"></p></form><div class="ux-home-featured-question"><div class="ux-featured-header"><h3>看看这道题</h3>${uxButton('换一道','sample-next','','small')}</div>${q?`<p class="meta">${[q.id,q.grade||questions.find(row=>row.id===q.id)?.grade,N[q.node]?.name].filter(Boolean).map(esc).join(' · ')}</p><div class="math-statement rich-math">${bankQuestionStatement(q)}${renderOptions(q.options)}</div>${figureHTML(q)}${uxButton('打开题目与完整解答','public-question',q.id,'small')}`:'<p>可从公共题库中选择题目。</p>'}</div></section><section class="panel ux-home-paper-gallery"><div class="ux-featured-header"><h2>系统试卷展示</h2>${uxButton('换一组','gallery-rotate','','small')}</div><p class="subtitle">${available.length} 份准备好的卷子，可以先看内容，再决定是否开始。</p><div class="ux-home-paper-grid">${shown.map(p=>`<article class="ux-home-paper-card"><span class="pill">${p.grade}年级 · ${uxPaperKind(p)}</span><h3>${esc(p.title)}</h3><p class="meta">${p.ids.length} 道 · 预计${p.estimated_minutes}分钟</p>${uxButton('预览这份卷子','preset',p.id,'small')}</article>`).join('')}</div><div class="ux-home-gallery-footer">${uxButton('浏览全部系统试卷','center','','primary')}${uxButton('查看完整知识结构','map','','soft')}</div></section></div>`;
}
const uxPersonalHome=home;
home=function(){
 const personal=user()?uxPersonalHome():'';
 return uxPublicHome()+personal;
};
function uxPaperKind(p){return ['短练','专题','综合'].includes(p.practice_kind)?p.practice_kind:'专题'}
function uxPaperCard(p){return `<article class="panel ux-preset-card"><div class="inline"><span class="pill">${p.grade}年级</span><span class="pill gray">${uxPaperKind(p)}</span></div><h2>${esc(p.title)}</h2><p>${esc(p.description)}</p><p class="meta">${p.ids.length} 道题 · 预计 ${p.estimated_minutes} 分钟</p><p class="revision-note">${p.node_ids.map(id=>esc(N[id].name)).join('、')}</p>${uxButton('预览这份卷子','preset',p.id,'primary')}</article>`}
function uxLibraryTabs(active){return `<div class="ux-library-tabs no-print">${uxButton('准备好的练习卷','center','','tab '+(active==='center'?'active':''))}${uxButton('题库选题与组卷','bank','','tab '+(active==='bank'?'active':''))}</div>`}
bank=function(){return uxLibraryTabs('bank')+uxBaseBank()};
function uxCenter(){
 const all=UX.presets.filter(p=>p.available),needle=UX.centerSearch.trim().toLowerCase(),list=all.filter(p=>(!UX.grade||String(p.grade)===UX.grade)&&(!UX.centerKind||uxPaperKind(p)===UX.centerKind)&&(!UX.centerTime||(UX.centerTime==='long'?p.estimated_minutes>20:UX.centerTime==='20'?p.estimated_minutes>10&&p.estimated_minutes<=20:p.estimated_minutes<=10))&&(!needle||[p.title,p.description,...p.node_ids.map(id=>N[id].name)].join(' ').toLowerCase().includes(needle)));
 const pages=Math.max(1,Math.ceil(list.length/12));UX.centerPage=Math.min(Math.max(1,+UX.centerPage||1),pages);const shown=list.slice((UX.centerPage-1)*12,UX.centerPage*12);
 return uxLibraryTabs('center')+heading('PRACTICE LIBRARY','试卷','选择一份已经准备好的卷子，也可以从题库自由选题。领取后，本次答案和进度只属于你。')+`<section class="panel ux-center-filter-panel"><div class="ux-center-filters"><label class="field">年级<select data-ux-filter="grade"><option value="">全部年级</option>${[6,7,8,9].map(g=>`<option value="${g}" ${UX.grade==g?'selected':''}>${g}年级</option>`).join('')}</select></label><label class="field">练习类型<select data-ux-filter="centerKind"><option value="">全部类型</option>${['短练','专题','综合'].map(x=>`<option ${UX.centerKind===x?'selected':''}>${x}</option>`).join('')}</select></label><label class="field">预计用时<select data-ux-filter="centerTime"><option value="">全部时长</option><option value="10" ${UX.centerTime==='10'?'selected':''}>10分钟以内</option><option value="20" ${UX.centerTime==='20'?'selected':''}>11—20分钟</option><option value="long" ${UX.centerTime==='long'?'selected':''}>20分钟以上</option></select></label><label class="field ux-center-search">查找练习卷<input class="input" data-ux-filter="centerSearch" value="${esc(UX.centerSearch)}" placeholder="名称或知识点，回车搜索"></label></div><div class="ux-list-summary"><p>共 ${all.length} 份预设卷 · 当前找到 <strong>${list.length}</strong> 份</p>${uxButton('清除筛选','center-reset','','small')}</div></section><div class="ux-preset-grid">${shown.map(uxPaperCard).join('')||'<section class="panel empty"><h2>没有符合这些条件的卷子</h2><p>可以清除筛选，或进入题库自行选题。</p>'+uxButton('清除筛选','center-reset','','primary')+'</section>'}</div>${list.length>12?`<nav class="ux-center-pagination no-print" aria-label="练习卷分页"><button type="button" class="button small" data-ux-action="center-page" data-value="${UX.centerPage-1}" ${UX.centerPage===1?'disabled':''}>上一页</button><span>第 ${UX.centerPage} / ${pages} 页</span><button type="button" class="button small" data-ux-action="center-page" data-value="${UX.centerPage+1}" ${UX.centerPage===pages?'disabled':''}>下一页</button></nav>`:''}<p class="revision-note">时长为安排参考，可以分次完成。同一份卷子每次领取均另存记录，原题和完整解法保留。</p>`;
}
function uxStudyRows(){return [...user().sessions.filter(s=>!composerInTrash(s.id)).map(s=>({kind:'practice',id:s.id,title:s.title,date:s.created,type:s.retest?'复测':s.source_type?.endsWith(':exam')?'考试':'练习',status:s.status,origin:s.source_type==='restored_legacy_draft'?'旧草稿恢复':s.source_type?.startsWith('preset:')?'公共预设卷':s.retest?'原错题复测':'自主组卷',count:s.ids.length,raw:s})),...user().papers.map(p=>({kind:'paper',id:p.id,title:p.title,date:p.date,type:'考试',status:'completed',origin:p.legacy_entity_id?'校内原卷':'个人试卷',count:p.ids.length,raw:p}))].sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')))}
const uxStatus=s=>({draft:'未开始',active:'进行中',completed:'已完成'})[s]||s;
function uxLearning(filter){if(!user())return privateEmpty('我的学习','登录后查看自己的练习和考试。');if(filter==='exam')UX.studyType='考试';else if(filter==='practice')UX.studyType='练习';const all=uxStudyRows().filter(r=>r.status==='completed'),rows=all.filter(r=>(!UX.studyType||r.type===UX.studyType)&&(!UX.studyState||r.status===UX.studyState)&&(!UX.studyOrigin||r.origin===UX.studyOrigin)&&(!UX.search||r.title.includes(UX.search)));return heading('MY LEARNING','我的学习','练习与考试放在一起，每一次作答、分析和原卷都在对应记录里。',uxButton('领取一份新练习','center','','primary'))+`<div class="ux-learning-filters"><label class="field">查找<input class="input" data-ux-filter="search" value="${esc(UX.search)}" placeholder="试卷或练习名称"></label><label class="field">本次类型<select data-ux-filter="studyType"><option value="">全部类型</option>${['练习','考试','复测'].map(x=>`<option ${UX.studyType===x?'selected':''}>${x}</option>`).join('')}</select></label><label class="field">卷子来源<select data-ux-filter="studyOrigin"><option value="">全部来源</option>${[...new Set(all.map(r=>r.origin))].map(x=>`<option ${UX.studyOrigin===x?'selected':''}>${x}</option>`).join('')}</select></label></div><div class="ux-list-summary"><p>${rows.length} 份学习记录</p>${uxButton('查看作答时间线','events','','small')}</div><div class="session-list">${rows.map(r=>`<article class="panel session-card ux-study-card"><div><div class="inline"><span class="pill ${r.status==='active'?'orange':r.status==='completed'?'green':'gray'}">${uxStatus(r.status)}</span><span class="pill gray">${r.type}</span></div><h2>${esc(r.title)}</h2><p class="meta">${date(r.date)} · ${r.count} 道 · ${r.origin}</p>${r.kind==='paper'?`<p>原始成绩 ${scoreText(r.raw.earned)} / ${scoreText(r.raw.max)}</p>`:''}</div><div class="session-card-actions">${r.kind==='practice'&&r.status!=='completed'?uxButton(r.status==='active'?'继续答题':'开始练习','resume',r.id,'primary'):''}${uxButton('回看与分析','study',r.kind+'|'+r.id,r.status==='completed'?'primary':'')}</div></article>`).join('')||'<section class="panel empty"><h2>这里还没有学习记录</h2><p>领取一份练习并开始，答案和结果就会进入自己的档案。</p>'+uxButton('去练习中心','center','','primary')+'</section>'}</div><p class="revision-note">校内原卷的新增上传与自动分析尚未接入本轮体验。已有原卷、作答与分析完整保留。</p>`}
function uxStudy(kind,id){if(!user())return privateEmpty('学习详情','请登录自己的账号。');const item=kind==='paper'?user().papers.find(p=>p.id===id):user().sessions.find(s=>s.id===id);if(!item)return notFound();const tabs=[['questions',kind==='paper'?'逐题回看':item.status==='completed'?'结果与解析':'继续答题'],['analysis','本卷分析'],['original','原卷与记录']];let body='';
 if(UX.tab==='questions'){if(kind==='paper'){const raw=uxBasePaper(id),i=raw.indexOf('<div class="session-list">');body=i>=0?raw.slice(i):raw}else{const raw=runner(id),flow=raw.indexOf('<ol class="af-steps'),i=raw.indexOf('<form id="runnerForm"');body=flow>=0?raw.slice(flow):i>=0?raw.slice(i):raw}}
 else if(UX.tab==='analysis'){if(kind==='paper'){const rows=(archiveData?.personal_candidate?.Analysis||[]).filter(a=>a.session_id===(item.session_id||item.id));body=rows.map(a=>renderOriginalAnalysis(a.raw_private_evidence)).join('')||'<section class="panel">原记录没有单独保存这份试卷的分析。</section>'}else{const rows=Object.values(item.responses),correct=rows.filter(a=>a.result==='correct').length,wrong=rows.filter(uxWrong).length,hints=rows.filter(a=>a.hint).length;body=`<section class="panel"><h2>本次作答概况</h2><div class="stat-inline"><div><b>${rows.length}</b><small>已留下答案</small></div><div><b>${correct}</b><small>自评正确</small></div><div><b>${wrong}</b><small>失分或未作答</small></div><div><b>${hints}</b><small>查看过解答</small></div></div><p>这是本次自评记录的汇总，尚未独立核验解题过程。订正和再练会追加新记录。</p>${item.status==='completed'?uxButton('再练这份卷子','repeat',item.id,'primary'):uxButton('继续答题','resume',item.id,'primary')}</section>`}}
 else{const rows=attempts().filter(a=>kind==='paper'?a.paper===id:a.session===id);body=`<section class="panel"><h2>${kind==='paper'?'原卷与原始记录':'这次练习的记录'}</h2>${kind==='paper'?assetLink(assetFor(item.local_pdf||item.path||item.file||''),'查看原卷PDF'):'<p>本次题序和题目版本已随练习保存，题库更新不会改写这份记录。</p>'}<p>${date(item.date||item.created)} · ${item.ids.length} 道题</p>${kind==='paper'?`<p>原始成绩 ${scoreText(item.earned)} / ${scoreText(item.max)}，未记录的分值继续显示未知。</p>`:''}</section><section class="panel"><h2>逐题作答事件</h2>${rows.map(a=>`<div class="row"><div class="row-copy"><strong>${esc(Q[a.qid]?.title||a.qid)}</strong><small>${stamp(a.at)} · ${a.method==='self'?'自评，过程未验':'原始记录，核验方法未知'}</small></div>${displayPill(a.result)}${btn('查看当时题目','historic-attempt','small',a.id)}</div>`).join('')||'<p>尚未完成本次作答，已填写答案保存在继续答题页。</p>'}</section>`}
 return `<button class="back no-print" data-go="learning">返回我的学习</button>`+heading('LEARNING DETAILS',esc(item.title),`${kind==='paper'?'校内原卷 · 原始事实保留':uxStatus(item.status)} · ${item.ids.length} 道题`,kind==='practice'&&item.status==='completed'?uxButton('再练一次','repeat',item.id,'soft'):kind==='practice'?btn('打印练习','print-session','soft',item.id):'')+`<div class="tabs ux-study-tabs no-print">${tabs.map(([tab,label])=>uxButton(label,'study-tab',kind+'|'+id+'|'+tab,'tab '+(UX.tab===tab?'active':''))).join('')}</div>`+body;
}
function uxEvents(){return uxBaseHistory().replace('导出演示档案','导出个人档案')}
function knowledge(id){const n=id?N[id]:nodes[0],rows=questions.filter(q=>q.node===n.id),records=attempts().filter(a=>Q[a.qid]?.node===n.id);return heading('KNOWLEDGE AT A GLANCE','知识地图','同一套知识结构，叠加自己的作答证据。正确记录不直接等于掌握。')+`<div class="ux-map-toolbar"><div class="tabs">${uxButton('知识引力图','map-view','graph','tab '+(UX.mapView==='graph'?'active':''))}${uxButton('目录视图','map-view','list','tab '+(UX.mapView==='list'?'active':''))}</div><div class="tabs">${user()?uxButton('我的学习表现','map-mode','personal','tab '+(UX.mapMode==='personal'?'active':'')):''}${uxButton('共享知识体系','map-mode','shared','tab '+(UX.mapMode==='shared'?'active':''))}</div><label class="ux-domain-select">领域<select data-ux-filter="mapDomain"><option value="all" ${UX.mapDomain==='all'?'selected':''}>数学总览</option><option value="number" ${UX.mapDomain==='number'?'selected':''}>数与式</option><option value="equation" ${UX.mapDomain==='equation'?'selected':''}>方程与不等式</option><option value="function" ${UX.mapDomain==='function'?'selected':''}>函数与关系</option><option value="geometry" ${UX.mapDomain==='geometry'?'selected':''}>图形与几何</option><option value="statistics" ${UX.mapDomain==='statistics'?'selected':''}>统计与概率</option><option value="application" ${UX.mapDomain==='application'?'selected':''}>综合与实践</option></select></label></div><div class="ux-knowledge-layout"><section class="panel ux-map-panel">${UX.mapView==='graph'?'<div id="uxKnowledgeGraph" aria-label="可拖拽缩放的数学知识引力图"></div>':`<div class="knowledge-tree">${nodes.map(x=>`<button class="tree-node ${x.id===n.id?'active':''}" data-go="knowledge/${esc(x.id)}">${esc(x.name)}<small>${questions.filter(q=>q.node===x.id).length}</small></button>`).join('')}</div>`}<p class="revision-note">${UX.mapMode==='personal'?'颜色表示曾错、有正确记录或暂无作答，不表示掌握等级。':'展示知识结构与题目数量，不叠加个人成绩。'} 点击知识点可查看右侧题目。</p></section><section class="panel ux-node-panel"><p class="eyebrow">当前知识点</p><h2>${esc(n.name)}</h2>${UX.mapMode==='personal'?`<div class="stat-inline"><div><b>${records.length}</b><small>次作答</small></div><div><b>${records.filter(a=>a.result==='correct').length}</b><small>正确记录</small></div><div><b>${records.filter(uxWrong).length}</b><small>失分记录</small></div></div>`:''}<p>${rows.length} 道共享题目</p>${uxButton('选几道题练习','node-practice',n.id,'primary')}<div class="ux-node-questions">${rows.slice(0,8).map(q=>`<div class="row"><button class="text-button" data-go="q/${q.id}">${esc(q.title)}</button></div>`).join('')}</div></section></div>`}
function uxAfterRender(page,id){if(page!=='knowledge'||UX.mapView!=='graph')return;const counts=new Map();for(const q of questions)counts.set(q.node,(counts.get(q.node)||0)+1);const stats=new Map();for(const a of attempts()){const node=Q[a.qid]?.node;if(!node)continue;const v=stats.get(node)||{attempts:0,correct:0,wrong:0};v.attempts++;if(a.result==='correct')v.correct++;if(uxWrong(a))v.wrong++;stats.set(node,v)}const names={number:'数与式',equation:'方程与不等式',function:'函数与关系',geometry:'图形与几何',statistics:'统计与概率',application:'综合与实践'};const domains=[...new Set(nodes.map(n=>n.domain_id||n.domain||'other'))],data=[{id:'root:math',name:'数学',kind:'root',questionCount:questions.length},...domains.map(d=>({id:'domain:'+d,name:names[d]||d,parentId:'root:math',kind:'domain'})),...nodes.filter(n=>UX.mapDomain!=='all'&&(n.domain_id||n.domain||'other')===UX.mapDomain).map(n=>({id:n.id,name:n.name,parentId:'domain:'+(n.domain_id||n.domain||'other'),kind:'knowledge',questionCount:counts.get(n.id)||0,...(UX.mapMode==='personal'?stats.get(n.id)||{}:{})}))];window.ShijiKnowledgeGraph?.render($('#uxKnowledgeGraph'),{nodes:data,mode:UX.mapMode,activeId:id||nodes[0]?.id,onSelect:node=>{if(node.startsWith('domain:')){UX.mapDomain=node.slice(7);const first=nodes.find(n=>(n.domain_id||n.domain)===UX.mapDomain);if(first)go('knowledge/'+first.id)}else go('knowledge/'+node)}})}
async function uxCreate(ids,title,options={}){
 if(!user())return requireUser(()=>uxCreate(ids,title,options));const unique=[...new Set(ids)].slice(0,100);if(!unique.length){toast('暂无可安排的题目，请先选择一份练习。');return}if(unique.some(id=>unavailableQuestionIDs.has(id))){toast('所选题目有配图尚未向当前账号开放。');return}for(const id of unique)await ensureQuestion(id);
 modal(modalHead(options.retest?'安排一次原题复测':'领取这一份学习','本次作答单独保存，原卷和过去的结果保持不变。')+`<form id="uxCreateForm"><label class="field">名称<input class="input" id="uxCreateTitle" maxlength="100" required value="${esc(title)}"></label><label class="field">本次用途<select id="uxCreateKind"><option value="practice">练习</option>${options.retest?'':'<option value="exam">模拟考试</option>'}</select></label><p>${unique.length} 道题 · 保留创建时的题序与完整版本</p><details><summary>查看题目清单</summary><ol>${unique.map(id=>`<li>${esc(Q[id].title)} · ${versionLabel(Q[id])}</li>`).join('')}</ol></details><div class="modal-footer">${btn('取消','close')}<button type="submit" class="button primary">领取并开始</button></div></form>`);
 $('#uxCreateForm').onsubmit=async e=>{e.preventDefault();e.submitter.disabled=true;const g=generation;try{const id=uid(),kind=$('#uxCreateKind').value,entry={id,title:$('#uxCreateTitle').value.trim(),ids:unique,snapshots:Object.fromEntries(unique.map(qid=>[qid,structuredClone(Q[qid])])),responses:{},status:'active',created:new Date().toISOString(),started:new Date().toISOString(),source_type:(options.preset?'preset:'+options.preset:'custom')+':'+kind,...(options.retest?{retest:true}:{})};user().sessions.push(entry);await save();if(!isCurrent(g))return;$('#modal').close();$('#modalBody').replaceChildren();selected.clear();go('run/'+id);await render();toast('已开始，答案会自动保存到这次学习。')}catch(err){noticeError(err);if(e.submitter?.isConnected)e.submitter.disabled=false}};
}
async function finishRun(id){await storeRunner();const s=user()?.sessions.find(s=>s.id===id);if(!s||s.status==='completed')return;if(s.ids.some(qid=>!s.responses[qid]||['pending','unknown'].includes(s.responses[qid].result))){toast('请逐题核对结果；没做的可选“未作答”。');return}const at=new Date().toISOString();for(const qid of s.ids){user().attempts.push({id:uid(),qid,version:s.snapshots[qid].version,question_snapshot:structuredClone(s.snapshots[qid]),...s.responses[qid],at,kind:s.retest?'复测':s.source_type?.endsWith(':exam')?'考试':'练习',session:s.id})}s.status='completed';s.completed=at;await save();go('study/practice/'+id);await render();toast('这次学习已完成。结果为自评，解题过程尚未独立核验。')}
question=function(id){if(user())return uxBaseQuestion(id);const q=questionPrompts[id]||Q[id];if(!q)return notFound();return `<button class="back" data-go="bank">返回公共题库</button>`+heading('PUBLIC QUESTION','共享题目',`${esc(id)} · ${versionLabel(q)}`)+`<article class="panel question-sheet"><h2>${esc(questionDisplayTitle(q))}</h2><p class="meta">${esc(q.grade||'年级未标注')} · ${esc(N[q.node].name)} · ${esc(q.source_label||'')}</p>${editorDifficultyBadge(q)}<div class="math-statement rich-math">${bankQuestionStatement(q)}${renderOptions(q.options)}</div>${figureHTML(q)}<details class="solution" data-lazy-solution="${esc(id)}"><summary>答案与完整解题过程</summary>${lazySolutionHTML(id)}</details><p class="revision-note">可直接浏览题目与解答。登录后可练习、保存答案和积累个人记录。</p>${btn('登录后练习这道题','login-question','primary',id)}</article>`};
const uxShortPreset=p=>p.practice_kind==='短练'&&!p.scene&&p.available;
async function uxPresetPreview(id){
 const p=UX.presets.find(x=>x.id===id);if(!p)return;
 const g=generation;
 await Promise.all(p.ids.map(qid=>ensureQuestionPrompt(qid)));
 if(!isCurrent(g))return;
 const short=uxShortPreset(p);
 const controls=short?`<form id="uxShortPreset"><details><summary>调整名称与用途</summary><label class="field">名称<input class="input" name="title" maxlength="100" value="${esc(p.title)}" required></label><label class="field">本次用途<select name="kind"><option value="practice">练习</option><option value="exam">模拟考试</option></select></label></details><div class="modal-footer">${btn('关闭','close')}<button type="submit" class="button primary">${user()?'开始短练':'登录并开始短练'}</button></div></form>`:
  `<div class="modal-footer">${btn('关闭','close')}${uxButton(user()?'领取并开始':'登录后领取','take-preset',p.id,'primary')}</div>`;
 modal(modalHead(p.title,`${p.grade}年级 · ${p.ids.length}道 · 预计${p.estimated_minutes}分钟`)+`<p>${esc(p.description)}</p><div class="ux-public-paper-items">${p.ids.map((qid,i)=>{const q=questionPrompts[qid]||Q[qid];return `<article class="ux-public-paper-item"><h3>第${i+1}题 · ${esc(N[q.node].name)}</h3><div class="math-statement rich-math">${bankQuestionStatement(q)}${renderOptions(q.options)}</div>${figureHTML(q)}${uxButton('查看题目与完整解答','preview-question',qid,'small')}</article>`}).join('')}</div><p class="revision-note">这是一份共享的空白卷。${user()?'本次作答单独保存。':'浏览无需登录，登录后可保存自己的进度。'}</p>${controls}`);
 if(short)uxWireShortPreset(p);
}
function uxWireShortPreset(p){
 const form=$('#uxShortPreset');let busy=false,entry=null;
 form.onsubmit=e=>{
  e.preventDefault();if(busy)return;
  const title=form.elements.namedItem('title').value.trim()||p.title,kind=form.elements.namedItem('kind').value;
  const start=async()=>{
   if(busy||!user())return;
   const g=generation,target=user(),button=e.submitter;
   busy=true;if(button?.isConnected)button.disabled=true;
   try{
    await freshCheck();if(!isCurrent(g)||user()!==target)return;
    if(!entry){
     const ids=[...new Set(p.ids)];
     if(!ids.length||ids.some(qid=>unavailableQuestionIDs.has(qid)))throw Error('所选短练有题目暂不可用。');
     const snapshots={};
     for(const qid of ids){
      const q=await ensureQuestion(qid);if(!isCurrent(g)||user()!==target)return;
      if(!q?.statement)throw Error('有试题暂不可读取，请重试。');snapshots[qid]=structuredClone(q);
     }
     const now=new Date().toISOString();
     entry={id:uid(),title,ids,snapshots,responses:{},status:'active',created:now,started:now,source_type:`preset:${p.id}:${kind}`};
    }
    if(!target.sessions.some(s=>s.id===entry.id))target.sessions.push(structuredClone(entry));
    await save();if(!isCurrent(g))return;
    $('#modal').close();$('#modalBody').replaceChildren();go('run/'+entry.id);
    toast('短练已开始。');
   }catch(err){if(isCurrent(g))noticeError(err)}
   finally{busy=false;if(button?.isConnected)button.disabled=false}
  };
  if(user())void start();
  else requireUser(async()=>{
   // Opening the login dialog replaces this form. Restore the preview and its options before saving so a retry remains available.
   try{await pcDetail(p.id,p.version_id);await pcPreview(p.id)}catch(err){noticeError(err);return}
   const next=$('#uxShortPreset');if(!next)return;
   next.elements.namedItem('title').value=title;next.elements.namedItem('kind').value=kind;next.requestSubmit(next.querySelector('button[type=submit]'));
  });
 };
}

document.addEventListener('click',async e=>{const el=e.target.closest('[data-ux-action]');if(!el)return;e.preventDefault();const k=el.dataset.uxAction,v=el.dataset.value;try{
 if(['center','learning','wrong','map','bank','events'].includes(k)){if(k==='learning'){UX.studyType='';UX.studyOrigin='';UX.studyState='';UX.search=''}go(k==='map'?'knowledge':k);return}
 if(k==='rotate'){UX.rotation++;await render()}
 if(k==='public-question')go('q/'+v);
 if(k==='gallery-rotate'){UX.galleryRotation++;await render()}
 if(k==='sample-next'){const pool=UX.presets.filter(p=>p.available&&uxPaperKind(p)==='短练').flatMap(p=>p.ids).filter(id=>id!==UX.homeQuestionID);UX.homeQuestionID=pool[Math.floor(Math.random()*pool.length)]||UX.homeQuestionID;await render()}
 if(k==='jump-random'){const from=route(),pool=(await loadPublicQuestionIDs()).filter(id=>id!==UX.homeQuestionID);if(route()===from&&pool.length)go('q/'+pool[Math.floor(Math.random()*pool.length)])}

 if(k==='center-reset'){UX.grade='';UX.centerKind='';UX.centerTime='';UX.centerSearch='';UX.centerPage=1;await render()}
 if(k==='center-page'){UX.centerPage=+v;await render();$('#main').scrollIntoView({block:'start'})}
 if(k==='preset')await uxPresetPreview(v);
 if(k==='preview-question'){$('#modal').close();$('#modalBody').replaceChildren();go('q/'+v)}
 if(k==='take-preset'){const p=UX.presets.find(x=>x.id===v);if(!p?.available)return;await uxCreate(p.ids,p.title,{preset:p.id})}
 if(k==='retest-batch'){
  const ids=v.split(',');
  const snapshots=Object.fromEntries(ids.map(id=>[id,recordsFor(id).find(a=>a.type!=='correction'&&a.question_snapshot)?.question_snapshot]).filter(([,q])=>q));
  await uxCreate(ids,'今日错题复测',{retest:true,snapshots});
 }
 if(k==='drill'){
  const g=generation,from=route();
  await loadCatalog(g);
  if(!isCurrent(g)||route()!==from)return;
  const ids=v?v.split(','):uxRecommendations().drillIds;
  await uxCreate(ids,'我的知识点专项练习');
 }
 if(k==='node-practice'){const ids=questions.filter(q=>q.node===v&&!unavailableQuestionIDs.has(q.id)).slice(0,5).map(q=>q.id);await uxCreate(ids,N[v].name+' · 专项练习')}
 if(k==='resume')await startRun(v);
 if(k==='study'){UX.tab='questions';UX.studyKey='';go('study/'+v.replace('|','/'))}
 if(k==='study-tab'){const[kind,id,tab]=v.split('|');UX.studyKey=kind+'/'+id;UX.tab=tab;await render()}
 if(k==='repeat'){const s=user().sessions.find(s=>s.id===v);if(s)await uxCreate(s.ids,s.title+' · 再练一次',{retest:!!s.retest})}
 if(k==='map-view'){UX.mapView=v;await render()}
 if(k==='map-mode'){UX.mapMode=v;UX.mapView=v==='personal'?'summary':'graph';await render()}
 }catch(err){noticeError(err)}},true);
document.addEventListener('change',e=>{const el=e.target.closest('[data-ux-filter]');if(!el)return;UX[el.dataset.uxFilter]=el.value;UX.rotation=0;UX.centerPage=1;if(el.dataset.uxFilter==='mapDomain'&&el.value!=='all'){const first=nodes.find(n=>(n.domain_id||n.domain)===el.value);if(first){go('knowledge/'+first.id);return}}if(route().startsWith('learning/'))location.hash='learning';else void render()});
window.ShijiUX={prepare:uxPrepare,afterRender:uxAfterRender};
/* UX05 bootstrap follows all derived views. */

document.addEventListener('submit',async e=>{
 if(e.target.id!=='uxJumpForm')return;
 e.preventDefault();
 const form=e.target,value=$('#uxJumpID').value.trim(),note=$('#uxJumpError');
 UX.jumpID=value;note.textContent='正在查找题目…';
 try{
  const ids=await loadPublicQuestionIDs();
  if(!form.isConnected)return;
  const id=ids.find(id=>id.toLowerCase()===value.toLowerCase());
  if(id)go('q/'+id);
  else note.textContent='未找到这个公共题号。请核对题号，或进入公共题库查找。';
 }catch(error){if(form.isConnected&&error.name!=='AbortError')note.textContent='暂时无法查找题目，请重试。';}
});

/* UX05: account-owned facts projected into dense, linked views. No storage or writes. */
const PI_DOMAINS=[['number','数与式','数的性质、运算与代数式'],['equation','方程与不等式','求解、参数与条件讨论'],['function','函数与关系','变量、图像与变化关系'],['geometry','图形与几何','图形性质与几何证明'],['statistics','统计与概率','数据与随机现象'],['application','综合与实践','建模、计数与数学方法']];
const piInitial=()=>({stage:'',domain:'number',sort:'wrong',window:0,wrongDomain:'',wrongNode:'',wrongPaper:'',wrongSearch:'',knowledgeReady:false});
let PI=piInitial();
const piClearBase=clearPrivate;
clearPrivate=function(){PI=piInitial();piClearBase()};
const piButton=(label,action,value='',cls='',rich=false)=>`<button type="button" class="button ${cls}" data-pi-action="${action}" data-value="${esc(value)}">${rich?label:esc(label)}</button>`;
const piNumber=value=>typeof value==='number'&&Number.isFinite(value)?value:null;
const piDomain=id=>N[id]?.domain_id||N[id]?.domain||'unknown';
const piVisibleNodes=()=>nodes.filter(n=>n.id!=='unknown'&&(!PI.stage||(n.stages||[]).includes(PI.stage)));
function piFacts(){return attempts().map(a=>{const q=a.question_snapshot||Q[a.qid]||{},node=q.node||q.knowledge?.primary||'unknown';return {a,q,node,domain:piDomain(node),result:viewResult(a.result)}})}
function piCount(rows){const c=rows.filter(r=>r.result==='correct').length,w=rows.filter(r=>['wrong','partial','blank'].includes(r.result)).length;return {total:rows.length,correct:c,wrong:w,unknown:rows.length-c-w,rate:c+w?c/(c+w):null}}
const piRate=value=>value==null?'—':(Math.round(value*1000)/10).toLocaleString('zh-CN')+'%';
const piDate=value=>value?date(value):'日期未知';
const piResultSource=a=>a.method==='self'?'自评 · 过程未验':'原始记录 · 核验方法未知';
function piMetrics(){const facts=piFacts(),s=piCount(facts);return `<div class="pi-metrics"><div><b>${user().papers.length}</b><span>原卷档案</span></div><div><b>${s.total}</b><span>已记录作答</span></div><div class="pi-correct"><b>${s.correct}</b><span>正确记录</span></div><div class="pi-wrong"><b>${s.wrong}</b><span>失分 / 未作答</span></div><div><b>${s.unknown}</b><span>未知 / 待核</span></div></div><p class="pi-count-note">按每次作答计数，订正另记；记录正确率只含已有明确结果的作答，不等同于掌握程度。原始批改与新作答自评分开保留。</p>`}
function piDomainCards(){const facts=piFacts(),visible=new Set(piVisibleNodes().map(n=>n.id));return `<div class="pi-domain-grid">${PI_DOMAINS.map(([id,name,desc])=>{const rows=facts.filter(r=>r.domain===id&&visible.has(r.node)),s=piCount(rows);return `<button type="button" class="pi-domain-card ${PI.domain===id?'active':''}" data-pi-action="domain" data-value="${id}"><strong>${name}</strong><small>${desc}</small><span class="pi-domain-rate">${s.total?piRate(s.rate):'暂无记录'}<small>${s.total?'记录正确率':''}</small></span><span class="pi-domain-count"><span class="pi-correct">${s.correct} 正确</span><span class="pi-wrong">${s.wrong} 失分</span>${s.unknown?`<span>${s.unknown} 待核</span>`:''}</span><span class="pi-rate-track"><i style="width:${s.rate==null?0:s.rate*100}%"></i></span></button>`}).join('')}</div>`}
function piNodeRows(id){return piFacts().filter(r=>r.node===id)}
function piPaperRows(id){return piFacts().filter(r=>r.a.paper===id)}
function piPaperLabel(id){return user()?.papers.find(p=>p.id===id)?.title||user()?.sessions.find(p=>p.id===id)?.title||'原始作答'}
function piMatrix(){const all=piVisibleNodes().filter(n=>piDomain(n.id)===PI.domain),facts=piFacts(),papers=user().papers.slice().sort((a,b)=>String(a.date||'').localeCompare(String(b.date||''))),end=Math.max(1,papers.length-PI.window),shown=papers.slice(Math.max(0,end-5),end);let rows=all.map((n,index)=>{const records=facts.filter(r=>r.node===n.id),s=piCount(records),latest=records.filter(r=>['wrong','partial','blank'].includes(r.result)).map(r=>r.a.at||'').sort().at(-1)||'';return {n,index,records,s,latest}});const empty=rows.filter(r=>!r.s.total),showUnknown=rows.some(r=>r.s.unknown>0);rows=rows.filter(r=>r.s.total);rows.sort((a,b)=>PI.sort==='recent'?b.latest.localeCompare(a.latest)||a.index-b.index:PI.sort==='catalog'?a.index-b.index:b.s.wrong-a.s.wrong||a.index-b.index);return `<section class="panel pi-matrix"><div class="pi-section-head"><div><p class="eyebrow">KNOWLEDGE × EXAMS</p><h2>${esc(PI_DOMAINS.find(d=>d[0]===PI.domain)?.[1]||'知识点')} · 历次考试表现</h2><p>${rows.length} 项有记录 / ${all.length} 项知识目录 · 点击次数查看具体作答</p></div><label class="field">排序<select data-pi-filter="sort"><option value="wrong" ${PI.sort==='wrong'?'selected':''}>错误较多优先</option><option value="recent" ${PI.sort==='recent'?'selected':''}>最近出错优先</option><option value="catalog" ${PI.sort==='catalog'?'selected':''}>知识目录顺序</option></select></label></div><div class="pi-window"><span>${shown.length?piDate(shown[0].date)+' — '+piDate(shown.at(-1).date):'尚无原卷记录'} · 最近窗口${shown.length} / 共${papers.length}卷</span><div>${piButton('← 更早','window','older','small')}${piButton('更新 →','window','newer','small')}${piButton('回到最近','window','latest','small')}</div></div><div class="table-wrap" role="region" aria-label="历次考试表现表格" tabindex="0"><table class="pi-table pi-knowledge-table"><thead><tr><th rowspan="2">知识点</th><th rowspan="2">累计正确</th><th rowspan="2">累计失分</th>${showUnknown?'<th rowspan="2">待核</th>':''}<th colspan="${Math.max(1,shown.length)}" class="pi-history-heading">最近${shown.length}次考试 · 正确 / 失分</th></tr><tr>${shown.map(p=>`<th class="pi-history-date" title="${esc(p.title)}"><button class="pi-exam-link" data-go="insights/${esc(p.id)}" aria-label="查看${esc(p.date||'未知日期')} ${esc(p.title)}的分析">${p.date?esc(p.date.slice(5).replace('-','.')):'未知日期'}</button></th>`).join('')||'<th>尚无原卷记录</th>'}</tr></thead><tbody>${rows.map(({n,s,records})=>`<tr><td><div class="pi-node-inline" title="${esc(n.name)} · ${piRate(s.rate)} · ${s.total}次记录"><button class="pi-node-link" data-pi-action="node" data-value="${esc(n.id)}">${esc(n.name)}</button><small class="pi-inline-rate">${piRate(s.rate)}</small><span class="pi-node-arrow" aria-hidden="true">↗</span></div></td><td>${piButton(s.correct,'node-records',n.id,'pi-number pi-correct')}</td><td>${piButton(s.wrong,'node-wrongs',n.id,'pi-number pi-wrong')}</td>${showUnknown?`<td>${s.unknown||'—'}</td>`:''}${shown.map(p=>{const r=piCount(records.filter(r=>r.a.paper===p.id));return `<td>${r.total?piButton(`<span class="pi-correct">${r.correct}</span> / <span class="pi-wrong">${r.wrong}</span>`,'matrix',n.id+'|'+p.id,'pi-number',true):'<span class="pi-dash">—</span>'}</td>`}).join('')}</tr>`).join('')||`<tr><td colspan="${3+(showUnknown?1:0)+Math.max(1,shown.length)}">这个领域还没有当前账号的作答记录。</td></tr>`}</tbody></table></div>${empty.length?`<details class="pi-unseen"><summary>尚无作答记录 · ${empty.length} 项</summary><div class="pi-node-chips">${empty.map(({n})=>piButton(n.name,'node',n.id,'small')).join('')}</div></details>`:''}<p class="pi-count-note">累计列包含考试与练习；日期列只展示对应原卷。一次题目的重复尝试分别计数，未知结果不当作错误。</p></section>`}
function piRelated(id){const rows=piNodeRows(id),bad=rows.filter(r=>['wrong','partial','blank'].includes(r.result));return `<section class="panel pi-related"><div class="pi-section-head"><div><h2>${esc(N[id].name)} · 相关作答与错题</h2><p>${rows.length} 次作答 · ${bad.length} 次失分记录</p></div>${piButton('查看这个知识点的错题','node-wrongs',id,'primary small')}</div>${rows.length?`<div class="table-wrap"><table class="pi-table"><thead><tr><th>题目 / 当时版本</th><th>来源与日期</th><th>原结果 / 核验来源</th><th>回看</th></tr></thead><tbody>${rows.slice().sort((a,b)=>String(b.a.at||'').localeCompare(String(a.a.at||''))).map(r=>`<tr><td>${piButton(r.q.title||r.a.qid,'attempt',r.a.id,'pi-text')}<small>${esc(r.a.qid)} · ${versionLabel(r.q)}</small></td><td>${esc(piPaperLabel(r.a.paper||r.a.session))}<small>${piDate(r.a.at)}</small></td><td>${displayPill(r.result)}<small>${piResultSource(r.a)}</small></td><td><div class="pi-row-actions">${piButton('原题与作答','attempt',r.a.id,'small')}${r.a.paper?piButton('原卷分析','analysis',r.a.paper,'small'):''}</div></td></tr>`).join('')}</tbody></table></div>`:'<p class="subtitle">这个知识点暂无个人作答记录，可先从系统试卷开始。</p>'}</section>`}
function piKnowledge(id){const personal=!!user()&&UX.mapMode==='personal',visible=piVisibleNodes(),selected=id&&visible.some(n=>n.id===id)?N[id]:null,domain=PI_DOMAINS.find(d=>d[0]===UX.mapDomain),focus=domain?.[1]||'数学全景';const toolbar=`<div class="ux-map-toolbar pi-map-toolbar"><div class="tabs">${personal?uxButton('学习概览','map-view','summary','tab '+(UX.mapView==='summary'?'active':'')):''}${uxButton('知识引力图','map-view','graph','tab '+(UX.mapView==='graph'?'active':''))}${uxButton('知识目录','map-view','list','tab '+(UX.mapView==='list'?'active':''))}</div><div class="tabs">${user()?uxButton('我的学习表现','map-mode','personal','tab '+(personal?'active':'')):''}${uxButton('共享知识结构','map-mode','shared','tab '+(!personal?'active':''))}</div></div><div class="pi-map-filters"><label class="field">学习范围<select data-pi-filter="stage"><option value="">全部体系</option><option value="J" ${PI.stage==='J'?'selected':''}>初中主干</option><option value="H" ${PI.stage==='H'?'selected':''}>高中主干</option><option value="E" ${PI.stage==='E'?'selected':''}>竞赛拓展</option></select></label><label class="field">知识领域<select data-ux-filter="mapDomain"><option value="all" ${UX.mapDomain==='all'?'selected':''}>数学总览</option>${PI_DOMAINS.map(([d,n])=>`<option value="${d}" ${UX.mapDomain===d?'selected':''}>${n}</option>`).join('')}</select></label><span>${visible.length} 项知识目录${personal?' · 个人统计按当前账号记录':''}</span></div>`;
 let body='';if(personal&&UX.mapView==='summary')body=piMatrix();else if(UX.mapView==='list')body=`<section class="panel pi-structure">${PI_DOMAINS.map(([d,name,desc])=>{const leaves=visible.filter(n=>piDomain(n.id)===d);return `<section><h2>${name}<small>${leaves.length} 项</small></h2><p>${desc}</p><div class="pi-node-chips">${leaves.map(n=>piButton(n.name,'structure-node',n.id,'small '+(id===n.id?'primary':''))).join('')}</div></section>`}).join('')}</section>`;else body=`<div class="ux-knowledge-layout ${!personal?'pi-public-graph':''}"><section class="panel ux-map-panel"><div class="pi-graph-heading"><div><p class="eyebrow">KNOWLEDGE ATLAS</p><h2>${focus}</h2></div><span>${UX.mapDomain==='all'?'点击领域展开知识点':'点击知识点查看关联'} · 可拖拽 / 缩放</span></div><div id="uxKnowledgeGraph" aria-label="可展开、拖拽和缩放的知识引力图"></div><p class="pi-graph-legend">领域颜色表示知识分类。${personal?'小标记表示曾有失分、有正确记录或暂无作答，不代表掌握等级。':'这里只展示知识结构，不展示具体题目或个人数据。'}</p></section>${personal||selected?`<aside class="panel ux-node-panel pi-map-detail"><p class="eyebrow">${selected?'已选知识点':'从一个知识领域开始'}</p><h2>${esc(selected?.name||'数学知识地图')}</h2><p>${selected?esc(selected.desc||'查看这个知识点所属的结构与关联。'):'点击彩色领域卡片展开，再选择知识点。完整目录也可按初中、高中和竞赛范围浏览。'}</p>${personal&&selected?`<div class="stat-inline"><div><b>${piCount(piNodeRows(id)).correct}</b><small>正确记录</small></div><div><b>${piCount(piNodeRows(id)).wrong}</b><small>失分记录</small></div></div><div class="pi-detail-actions">${piButton('查看相关错题','node-wrongs',id,'primary')}${piButton('查看全部作答','node-records',id)}${piButton('练习同类题','practice-node',id)}</div>`:`<p class="pi-structure-count">${visible.length} 个知识点 · ${PI_DOMAINS.length} 个领域</p>${selected?`<p class="meta">所属领域：${esc(PI_DOMAINS.find(d=>d[0]===piDomain(id))?.[1]||'待归类')}</p>`:''}`}</aside>`:''}</div>`;
 return heading('KNOWLEDGE & LEARNING','知识结构',personal?'从领域表现、历次考试到具体错题，每一项都能回到当时的作答。':'先看完整知识结构，点击领域逐层探索。登录后可查看自己的表现和相关错题。')+toolbar+(personal?piMetrics()+piDomainCards():'')+body+(personal&&selected?piRelated(id):'');}
function piGraphAfter(page,id){if(page!=='knowledge'||UX.mapView!=='graph')return;const visible=piVisibleNodes(),facts=piFacts(),personal=!!user()&&UX.mapMode==='personal',counts=new Map();for(const q of questions)counts.set(q.node,(counts.get(q.node)||0)+1);const shape=n=>{const rs=facts.filter(r=>r.node===n.id),c=piCount(rs);return {id:n.id,name:n.name,kind:'knowledge',parentId:'domain:'+piDomain(n.id),domainId:piDomain(n.id),...(user()?{questionCount:counts.get(n.id)||0}:{}),...(personal?{attempts:c.total,correct:c.correct,wrong:c.wrong}:{})}};const domains=PI_DOMAINS.map(([d,name])=>{const leaves=visible.filter(n=>piDomain(n.id)===d),ids=new Set(leaves.map(n=>n.id)),rs=facts.filter(r=>ids.has(r.node)),c=piCount(rs);return {id:'domain:'+d,name,kind:'domain',domainId:d,parentId:'root:math',knowledgeCount:leaves.length,previewNames:leaves.slice(0,2).map(n=>n.name),...(user()?{questionCount:leaves.reduce((v,n)=>v+(counts.get(n.id)||0),0)}:{}),...(personal?{attempts:c.total,correct:c.correct,wrong:c.wrong}:{})}});const focused=UX.mapDomain!=='all'?'domain:'+UX.mapDomain:null,data=[{id:'root:math',name:'数学',kind:'root',knowledgeCount:visible.length,...(user()?{questionCount:questions.length}:{})},...domains.filter(d=>!focused||d.id===focused),...(focused?visible.filter(n=>'domain:'+piDomain(n.id)===focused).map(shape):visible.map(shape))];window.ShijiKnowledgeGraph?.render($('#uxKnowledgeGraph'),{nodes:data,mode:personal?'personal':'shared',showQuestionCounts:!!user(),activeId:id||null,focusedDomain:focused,onSelect:node=>{if(node==='root:math'){UX.mapDomain='all';go('knowledge');return}if(node.startsWith('domain:')){UX.mapDomain=node.slice(7);PI.domain=UX.mapDomain;const first=visible.find(n=>piDomain(n.id)===UX.mapDomain);if(first)go('knowledge/'+first.id)}else{PI.domain=piDomain(node);go('knowledge/'+node)}}})}
let wrongPage=1;
function piWrongRows(){const firstByID=new Map();
 for(const a of attempts()){
  const result=viewResult(a.result);
  if(!['wrong','partial','blank'].includes(result))continue;
  const first=firstByID.get(a.qid);
  if(first&&String(first.a.at||'').localeCompare(String(a.at||''))<=0)continue;
  const q=a.question_snapshot||Q[a.qid]||{},node=q.node||q.knowledge?.primary||'unknown';
  firstByID.set(a.qid,{a,q,node,domain:piDomain(node),result});
 }
 return mistakes().map(m=>{const first=firstByID.get(m.qid);return {...m,first,domain:first.domain,node:first.node,q:first.q}})}
function wrongStatus(row){return row.closed?'已复测':row.corrected?'待独立复测':'待复测'}
function wrongRowActions(row){
 const record=row.first.a;
 const paperAction=record.paper?piButton('原卷分析','analysis',record.paper,'small'):'';
 const correction=btn('订正','correct','small',row.qid);
 const retest=btn('原题复测','retest','small primary',row.qid);
 const related=piButton('同类练习','practice-node',row.node,'small');
 const source=piPaperLabel(record.paper||record.session);
 const loss=piNumber(record.points_lost);
 return `<div class="pi-row-actions wrong-desktop-actions">${paperAction}${correction}${retest}${related}</div>
 <div class="wrong-mobile-actions">
  ${retest}
  <details name="wrong-row-options">
   <summary class="button small" aria-label="更多操作 · ${esc(row.qid)}">更多</summary>
   <div class="wrong-mobile-extra">
    <div class="wrong-mobile-extra-actions">${paperAction}${correction}${related}</div>
    <p>${esc(row.qid)} · ${esc(source)} · ${piDate(record.at)}${loss==null?'':' · 失分 '+scoreText(loss)+'分'}</p>
   </div>
  </details>
 </div>`;
}
function piWrongs(){if(!user())return privateEmpty('我的错题','登录后回看自己的考试与练习错题。');const all=piWrongRows(),base=all.filter(m=>(!PI.wrongDomain||m.domain===PI.wrongDomain)&&(!PI.wrongNode||m.node===PI.wrongNode)&&(!PI.wrongPaper||m.first.a.paper===PI.wrongPaper)&&(!PI.wrongSearch||[m.qid,m.q.statement,m.q.title,N[m.node].name,piPaperLabel(m.first.a.paper)].join(' ').toLowerCase().includes(PI.wrongSearch.toLowerCase()))),list=base.filter(m=>wrongTab==='all'||(wrongTab==='closed'?m.closed:!m.closed)).sort((a,b)=>String(b.latest.at||'').localeCompare(String(a.latest.at||'')));const {items,pager}=pageRows(list,wrongPage,'wrong');return heading('WRONG QUESTIONS & EVIDENCE','我的错题',`${all.length} 道曾错题 · 保留首次失分、最新状态及每次来源，不覆盖原卷。`,piButton('查看知识表现','my-map','','soft'))+`<div class="pi-wrong-filters"><label class="field">领域<select data-pi-filter="wrongDomain"><option value="">全部领域</option>${PI_DOMAINS.map(([v,n])=>`<option value="${v}" ${PI.wrongDomain===v?'selected':''}>${n}</option>`).join('')}</select></label><label class="field">知识点<select data-pi-filter="wrongNode"><option value="">全部知识点</option>${nodes.filter(n=>(!PI.wrongDomain||piDomain(n.id)===PI.wrongDomain)&&all.some(m=>m.node===n.id)).map(n=>`<option value="${esc(n.id)}" ${PI.wrongNode===n.id?'selected':''}>${esc(n.name)}</option>`).join('')}</select></label><label class="field">原卷<select data-pi-filter="wrongPaper"><option value="">全部来源</option>${user().papers.map(p=>`<option value="${p.id}" ${PI.wrongPaper===p.id?'selected':''}>${esc(p.title)}</option>`).join('')}</select></label><label class="field">查找<input class="input" data-pi-filter="wrongSearch" value="${esc(PI.wrongSearch)}" placeholder="题号、内容或知识点"></label></div><div class="pi-section-head"><div class="tabs">${[['open','待回看 / 复测',base.filter(m=>!m.closed).length],['closed','已复测（自评）',base.filter(m=>m.closed).length],['all','所有曾错题',base.length]].map(([v,n,c])=>piButton(n+' '+c,'wrong-tab',v,'tab '+(wrongTab===v?'active':''))).join('')}</div>${piButton('清除筛选','wrong-reset','','small')}</div><section class="panel pi-wrong-list"><div class="table-wrap"><table class="pi-table" role="table" aria-label="错题列表"><thead><tr><th>题目</th><th>当前状态</th><th>操作</th></tr></thead><tbody role="rowgroup">${items.map(m=>`<tr role="row"><td role="cell"><button type="button" class="button pi-text pi-wrong-stem" data-pi-action="wrong-open" data-value="${esc(m.qid)}" aria-label="${esc((m.q.statement||m.q.title||m.qid).replace(/\s+/g,' '))}">${bankMathText((m.q.statement||m.q.title||m.qid).replace(/\s+/g,' '))}</button><small class="pi-wrong-context wrong-desktop-context">${esc(m.qid)} · ${piButton(N[m.node].name,'node',m.node,'pi-text')}<span> · ${esc(piPaperLabel(m.first.a.paper||m.first.a.session))} · ${piDate(m.first.a.at)}${piNumber(m.first.a.points_lost)==null?'':' · 失分 '+scoreText(piNumber(m.first.a.points_lost))+'分'}</span></small><div class="wrong-mobile-meta"><span class="wrong-mobile-status">${wrongStatus(m)}</span><span class="wrong-mobile-node">${esc(N[m.node].name)}</span></div></td><td role="cell"><span class="pill ${m.closed?'green':'orange'}">${m.closed?'已独立复测（自报）':m.corrected?'已订正 · 待复测':'待回看 / 复测'}</span>${String(m.latest.at||'').slice(0,10)!==String(m.first.a.at||'').slice(0,10)?`<small>最近练习 ${stamp(m.latest.at)}</small>`:''}</td><td role="cell" class="wrong-row-tools">${wrongRowActions(m)}</td></tr>`).join('')||'<tr><td colspan="3">当前条件下没有错题，可清除筛选查看全部。</td></tr>'}</tbody></table></div>${pager}</section><p class="pi-count-note">原始记录的批改方式未知时继续标明未知；“已复测”来自后续自报独立、未用解答的正确作答，原失分保留。</p>`}
async function piWrongOpen(qid){const m=piWrongRows().find(m=>m.qid===qid);if(!m)return;const r=m.first,q=r.q,g=generation,from=route();
 if(q.figure_refs&&Object.keys(q.figure_refs).length){
  if(!Array.isArray(q.figure_refs)||q.figure_refs.some(ref=>!ref.asset_id))await loadAssetIndex(g);
  else await loadSnapshotAssets([q]);
 }
 if(!isCurrent(g)||from!==route())return;
 modal(modalHead(q.title||qid,`${qid} · ${versionLabel(q)} · ${piDate(r.a.at)}`)+`<div class="math-statement rich-math">${bankQuestionStatement(q)}${renderOptions(q.options)}</div>${figureHTML(q)}<div class="paper-record"><section><h3>原始作答</h3><div class="soft-note rich-math">${bankMathText(r.a.answer||'原答未记录')}</div></section><section><h3>原批改结果</h3>${displayPill(r.result)}<p>${scoreText(r.a.earned)} / ${scoreText(r.a.max)} 分 · 失分 ${scoreText(piNumber(r.a.points_lost))}</p><p>${piResultSource(r.a)}</p></section></div><details class="solution"><summary>原记录中的答案与解法</summary><div class="solution-content rich-math"><p>答案：${bankMathText(q.answer||'未记录')}</p>${bankMathText(q.solution||'原记录未保存完整解法；不以当前题库版本冒充当时版本。')}</div></details><div class="modal-footer">${btn('关闭','close')}${piButton('查看这次作答','attempt',r.a.id)}${r.a.paper?piButton('原卷分析','analysis',r.a.paper,'primary'):''}</div>`)}
function piAnalysisRows(paper){return (archiveData?.personal_candidate?.Analysis||[]).filter(a=>a.session_id===(paper.session_id||paper.id))}
function piAnalysisPage(id){if(!user())return privateEmpty('学习分析','登录后查看自己的历次试卷、知识分布与原分析。');const papers=user().papers.slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))),p=papers.find(p=>p.id===id)||papers[0],facts=piFacts();return heading('ANALYSIS & ORIGINAL EVIDENCE','学习分析','保留每份原卷的结论、依据与建议，并能直接回到相关题目。',piButton('查看知识表现','my-map','','soft'))+piMetrics()+`<div class="pi-analysis-layout"><section class="panel pi-exam-summary"><h2>历次原卷</h2><p class="subtitle">原始分数未知时显示 —。</p><div class="table-wrap"><table class="pi-table"><thead><tr><th>日期 / 原卷</th><th>原成绩</th><th>正确 / 失分</th></tr></thead><tbody>${papers.map(item=>{const s=piCount(facts.filter(r=>r.a.paper===item.id));return `<tr class="${p?.id===item.id?'active':''}"><td>${piButton(item.title,'analysis',item.id,'pi-text')}<small>${piDate(item.date)}</small></td><td>${scoreText(item.earned)} / ${scoreText(item.max)}</td><td><span class="pi-correct">${s.correct}</span> / <span class="pi-wrong">${s.wrong}</span>${s.unknown?`<small>${s.unknown} 待核</small>`:''}</td></tr>`}).join('')||'<tr><td colspan="3">尚无原卷档案</td></tr>'}</tbody></table></div></section><div class="pi-analysis-detail">${p?`<section class="panel"><p class="eyebrow">ORIGINAL EXAM ANALYSIS</p><h2>${esc(p.title)}</h2><p>${piDate(p.date)} · ${p.ids.length} 道题 · 原始成绩 ${scoreText(p.earned)} / ${scoreText(p.max)}</p><div class="pi-row-actions">${piButton('逐题回看与原卷','paper',p.id,'primary small')}${piButton('查看本卷错题','paper-wrongs',p.id,'small')}</div><div class="pi-exam-domains">${PI_DOMAINS.map(([d,n])=>{const s=piCount(facts.filter(r=>r.a.paper===p.id&&r.domain===d));return s.total?`<button class="pi-mini-domain" data-pi-action="domain" data-value="${d}"><strong>${n}</strong><span>${s.correct} 正确 / ${s.wrong} 失分</span></button>`:''}).join('')}</div></section>${piAnalysisRows(p).map(row=>(row.raw_private_evidence.items||[]).map(item=>`<article class="panel pi-analysis-item"><h3>${esc(item.conclusion||'原分析')}</h3><h4>依据</h4><div class="rich-math">${bankMathText(item.evidence||'原记录未填')}</div><h4>分析与建议</h4><div class="rich-math">${bankMathText(item.analysis||'原记录未填')}</div><div class="pi-analysis-links">${(item.question_ids||[]).map(qid=>{const r=facts.find(r=>r.a.paper===p.id&&(r.a.qid===qid||r.a.question_id===qid));return r?piButton('回看 '+qid,'attempt',r.a.id,'small'):`<span class="pill gray">原关联 ${esc(qid)}</span>`}).join('')}</div><p class="pi-count-note">原分析保留；推断与建议不是新增的确认事实。</p></article>`).join('')).join('')||'<section class="panel">这份原卷没有单独保存分析；可从逐题记录和错题查看事实。</section>'}`:'<section class="panel">完成练习或导入获授权原卷后，这里会显示自己的记录。</section>'}</div></div>`}
const piBaseLearning=uxLearning;
uxLearning=function(filter){UX.studyState='';if(!user())return piBaseLearning(filter);if(filter==='exam')UX.studyType='考试';else if(filter==='practice')UX.studyType='练习';const all=uxStudyRows().filter(r=>r.status==='completed'),rows=all.filter(r=>(!UX.studyType||r.type===UX.studyType)&&(!UX.studyState||r.status===UX.studyState)&&(!UX.studyOrigin||r.origin===UX.studyOrigin)&&(!UX.search||r.title.includes(UX.search))),facts=piFacts();return heading('MY LEARNING RECORDS','学习档案','仅保存已完成的练习、考试和复测；查看结果、分析与逐题回看。',uxButton('领取系统试卷','center','','primary'))+`<div class="pi-learning-summary"><span>${all.length} 份已完成档案</span>${piButton('跨卷学习分析','analysis','','small')}</div><div class="ux-learning-filters"><label class="field">查找<input class="input" data-ux-filter="search" value="${esc(UX.search)}" placeholder="试卷或练习名称"></label><label class="field">类型<select data-ux-filter="studyType"><option value="">全部类型</option>${['练习','考试','复测'].map(x=>`<option ${UX.studyType===x?'selected':''}>${x}</option>`).join('')}</select></label><label class="field">来源<select data-ux-filter="studyOrigin"><option value="">全部来源</option>${[...new Set(all.map(r=>r.origin))].map(x=>`<option ${UX.studyOrigin===x?'selected':''}>${x}</option>`).join('')}</select></label></div><section class="panel"><div class="table-wrap"><table class="pi-table"><thead><tr><th>日期 / 名称</th><th>类型与来源</th><th>成绩 / 题量</th><th>本次记录</th><th>查看</th></tr></thead><tbody>${rows.map(r=>{const s=piCount(facts.filter(x=>r.kind==='paper'?x.a.paper===r.id:x.a.session===r.id));return `<tr><td><strong>${esc(r.title)}</strong><small>${piDate(r.date)}</small></td><td>${r.type}<small>${r.origin}</small></td><td>${r.kind==='paper'?scoreText(r.raw.earned)+' / '+scoreText(r.raw.max)+' 分':r.count+' 道题'}</td><td>${s.total?`<span class="pi-correct">${s.correct} 正确</span> / <span class="pi-wrong">${s.wrong} 失分</span>${s.unknown?`<small>${s.unknown} 待核</small>`:''}`:'尚未完成作答'}</td><td><div class="pi-row-actions">${r.kind==='practice'&&r.status!=='completed'?uxButton('继续答题','resume',r.id,'primary small'):''}${uxButton('逐题回看','study',r.kind+'|'+r.id,'small')}${r.kind==='paper'?piButton('原卷分析','analysis',r.id,'small'):''}</div></td></tr>`}).join('')||'<tr><td colspan="5">当前条件下没有记录。</td></tr>'}</tbody></table></div></section>`};
async function piShowRecords(node,paper){const rows=piNodeRows(node).filter(r=>!paper||r.a.paper===paper);modal(modalHead(N[node].name,paper?piPaperLabel(paper):'按当时题目与每次作答保留')+`<div class="table-wrap"><table class="pi-table"><thead><tr><th>题目</th><th>日期 / 来源</th><th>结果</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${piButton(r.q.title||r.a.qid,'attempt',r.a.id,'pi-text')}<small>${esc(r.a.qid)} · ${versionLabel(r.q)}</small></td><td>${piDate(r.a.at)}<small>${esc(piPaperLabel(r.a.paper||r.a.session))}</small>${r.a.paper?piButton('原卷分析','analysis',r.a.paper,'small'):''}</td><td>${displayPill(r.result)}<small>${piResultSource(r.a)}</small></td></tr>`).join('')||'<tr><td colspan="3">暂无对应记录</td></tr>'}</tbody></table></div><div class="modal-footer">${btn('关闭','close')}${piButton('只看相关错题','node-wrongs',node,'primary')}</div>`)}
knowledge=piKnowledge;wrongs=piWrongs;uxAfterRender=piGraphAfter;
const piPrepareBase=window.ShijiUX.prepare;
window.ShijiUX.prepare=async function(page,id,qid){if(page==='knowledge'&&!PI.knowledgeReady){PI.knowledgeReady=true;UX.mapView=user()?'summary':'graph';UX.mapDomain='all';UX.mapMode=user()?'personal':'shared'}await piPrepareBase(page,id,qid);if(page==='knowledge'&&UX.mapDomain!=='all')PI.domain=UX.mapDomain;if(user()&&['knowledge','insights'].includes(page))await getArchive();if(!user()&&page==='knowledge'&&UX.mapView==='summary')UX.mapView='graph'};
window.ShijiUX.afterRender=piGraphAfter;
document.addEventListener('change',e=>{const el=e.target.closest('[data-pi-filter]');if(!el)return;PI[el.dataset.piFilter]=el.value;if(el.dataset.piFilter.startsWith('wrong'))wrongPage=1;if(el.dataset.piFilter==='wrongDomain')PI.wrongNode='';void render()});
document.addEventListener('click',event=>{
 const el=event.target.closest('[data-list-page="wrong"]');
 if(!el||el.disabled)return;
 wrongPage=Number(el.dataset.page);void render();
});
const clearWrongPagination=clearPrivate;
clearPrivate=function(){wrongPage=1;return clearWrongPagination()};
document.addEventListener('click',async e=>{const el=e.target.closest('[data-pi-action]');if(!el)return;e.preventDefault();const k=el.dataset.piAction,v=el.dataset.value;try{
 if(!user()&&!['structure-node'].includes(k))return requireUser(()=>go('knowledge'));
 const close=()=>{if($('#modal').open){$('#modal').close();$('#modalBody').replaceChildren()}};
 if(k==='domain'){PI.domain=v;UX.mapDomain=v;UX.mapMode='personal';UX.mapView='summary';go('knowledge');await render()}
 if(k==='node'||k==='structure-node'){if(user()){PI.domain=piDomain(v);UX.mapMode='personal'}UX.mapDomain=piDomain(v);go('knowledge/'+v);await render()}
 if(k==='my-map'){UX.mapMode='personal';UX.mapView='summary';go('knowledge');await render()}
 if(k==='window'){const n=user().papers.length;PI.window=v==='latest'?0:v==='older'?Math.min(Math.max(0,n-1),PI.window+5):Math.max(0,PI.window-5);await render()}
 if(k==='node-records')await piShowRecords(v);
 if(k==='matrix'){const [node,paper]=v.split('|');await piShowRecords(node,paper)}
 if(k==='node-wrongs'){close();PI.wrongNode=v;PI.wrongDomain=piDomain(v);PI.wrongPaper='';PI.wrongSearch='';wrongTab='all';go('wrong');await render()}
 if(k==='paper-wrongs'){PI.wrongPaper=v;PI.wrongNode='';PI.wrongDomain='';PI.wrongSearch='';wrongTab='all';go('wrong');await render()}
 if(k.startsWith('wrong-')&&k!=='wrong-open')wrongPage=1;
 if(k==='wrong-reset'){PI.wrongDomain='';PI.wrongNode='';PI.wrongPaper='';PI.wrongSearch='';await render()}
 if(k==='wrong-tab'){wrongTab=v;await render()}
 if(k==='wrong-open')await piWrongOpen(v);
 if(k==='attempt'){close();go('attempt-question/'+v)}
 if(k==='analysis'){close();go('insights'+(v?'/'+v:''));await render()}
 if(k==='paper'){close();UX.tab='questions';UX.studyKey='paper/'+v;go('study/paper/'+v);await render()}
 if(k==='practice-node'){const g=generation,from=route();await loadCatalog(g);if(!isCurrent(g)||route()!==from)return;const ids=questions.filter(q=>q.node===v&&!unavailableQuestionIDs.has(q.id)).slice(0,5).map(q=>q.id);await openComposer(ids,N[v].name+' · 同类练习')}
 }catch(err){noticeError(err)}});

// Unified composer: previews contain prompts only; canonical snapshots load at save.
let CP=cpEmpty(),cpEpoch=0;
function cpEmpty(){return {mode:'exam',grade:'',nodes:[],count:6,ids:[],title:'我的练习',kind:'practice',options:{},snapshots:{},reason:'',page:1,busy:false,pending:null,error:''}}
const cpModes={exam:'按考试',grade:'按年级自选',topic:'按专题',wrong:'按错题',manual:'题库手选'};
const cpButton=(text,action,value='',cls='')=>`<button type="button" class="button ${cls}" data-cp="${action}" data-value="${esc(value)}">${text}</button>`;
function cpMeta(id){return CP.snapshots[id]||questionPrompts[id]||Q[id]}
function cpTitle(q){const title=typeof q?.title==='string'?q.title.trim():'';const stem=String(q?.statement||'').replace(/\s+/g,'');return !title||title.length>36||title.replace(/\s+/g,'')===stem?`${N[q?.node]?.name||'数学题'} · ${q?.id||'题目预览'}`:title}
function cpEligible(q){return !!q&&!unavailableQuestionIDs.has(q.id)&&q.version!=null}
function cpPool(){const nodeSet=new Set(CP.nodes);return questions.filter(q=>cpEligible(q)&&(!CP.grade||uxGrade(q)===CP.grade)&&nodeSet.has(q.node))}
function cpAvailableNodes(){return nodes.filter(n=>n.id!=='unknown'&&questions.some(q=>cpEligible(q)&&q.node===n.id&&(!CP.grade||uxGrade(q)===CP.grade)))}
function cpLoad(ids,title,options={}){
 const unique=[...new Set(ids)].slice(0,100);
 const historical=Object.fromEntries(unique.filter(id=>Q[id]?.version==null&&Q[id]?.statement!==undefined).map(id=>[id,structuredClone(Q[id])]));
 CP={...cpEmpty(),mode:'manual',ids:unique,title:title||'我的练习',options:structuredClone(options),snapshots:{...historical,...structuredClone(options.snapshots||{})},reason:options.retest?'原题复测：保留当时题目快照，新增作答单独记录。':options.preset?'来自系统试卷；可在保存前调整本次题序。':'由你从题库或知识点选择；不代表系统判定适合你的水平。'};
 if(ids.length>100)CP.reason+=' 本次保留前100道，请检查题目清单。';
 cpEpoch++;if($('#modal').open){$('#modal').close();$('#modalBody').replaceChildren()}go('compose/new');
}
openComposer=async function(ids,title='我的练习',options={}){cpLoad(ids,title,options)};
const cpOldCreate=uxCreate;
uxCreate=async function(ids,title,options={}){cpLoad(ids,title,options)};
const cpOldClear=clearPrivate;
clearPrivate=function(){CP=cpEmpty();cpEpoch++;cpOldClear()};
const cpOldPrepare=window.ShijiUX.prepare;
window.ShijiUX.prepare=async function(page,id,qid){
 await cpOldPrepare(page,id,qid);
 if(page!=='compose'||route()!=='compose/new')return;
 const epoch=cpEpoch,g=generation;
 const visible=CP.ids.slice((CP.page-1)*8,CP.page*8).filter(x=>!CP.snapshots[x]);
 for(let i=0;i<visible.length;i+=4){await Promise.all(visible.slice(i,i+4).map(x=>ensureQuestionPrompt(x)));if(epoch!==cpEpoch||!isCurrent(g))return}
 if(Object.keys(CP.snapshots).length&&user())await loadSnapshotAssets(Object.values(CP.snapshots));
};
const cpOldShell=renderShell;
renderShell=function(){
 cpOldShell();const group=$('#sidebar [aria-label="我的学习"]'),label=group?.querySelector('.nav-label');
 if(label)label.insertAdjacentHTML('afterend',navItem('自主组卷','compose','pen',route().split('/')[0]==='compose'));
 if(route().split('/')[0]==='compose'){$('#topbar .breadcrumb b').textContent='自主组卷';const pill=$('#topbar .breadcrumb .pill');if(pill)pill.textContent=route()==='compose/new'?'选题与预览':'我的卷子'}
};
const cpOldHome=home;
home=function(){return `<section class="cp-home-entry no-print"><div><strong>想练什么，自己组一份</strong><span>按年级、专题、错题选题，或从系统卷开始。</span></div><div class="inline"><button class="button primary" data-go="compose">自主组卷</button><button class="button" data-go="center">选系统试卷</button></div></section>`+cpOldHome()};
const cpOldBank=bank;
bank=function(){return `<div class="cp-bank-entry no-print">勾选题目后，可排序、移除并查看完整题干。${cpButton('用已选题组卷','selected','','primary small')}${cpButton('按当前筛选组卷','filtered','','small')}</div>`+cpOldBank()};
const cpOldWrongs=wrongs;
wrongs=function(){return (user()?`<div class="cp-bank-entry no-print"><strong>从错题开始组卷</strong>${cpButton('原题复测','wrong-original','','primary small')}${cpButton('同类巩固','wrong-similar','','small')}</div>`:'')+cpOldWrongs()};
function cpDifficultyLabel(q){
 const current=q.version_id&&questions.find(item=>item.id===q.id&&item.version_id===q.version_id);
 if(!current)return q.difficulty==null?'难度未标注':'原标注难度：'+q.difficulty;
 const level=bankDifficulty(current);
 if(!level)return '难度未评定';
 return (current.editor_difficulty!=null?'评定难度 · ':'难度 · ')+level+'级';
}
function cpCard(id,i){
 const q=cpMeta(id);if(!q)return `<article class="cp-question"><h3>第${i+1}题</h3><p role="alert">此题暂不可读取，请移除或重试。</p>${cpButton('移除','remove',id)}</article>`;
 const loaded=q.statement!==undefined;
 return `<article class="cp-question"><div class="panel-head"><div><span class="cp-q-number">第${i+1}题</span><h3>${esc(cpTitle(q))}</h3></div><div class="inline">${cpButton('上移','up',id,'small')}${cpButton('下移','down',id,'small')}${cpButton('移除','remove',id,'small')}</div></div><p class="cp-meta">${esc(N[q.node].name)} · ${esc(q.grade||'年级未标注')} · ${esc(cpDifficultyLabel(q))} · 用时未标注</p><div class="math-statement rich-math">${loaded?bankQuestionStatement(q)+renderOptions(q.options):'题干暂未载入。'}</div>${loaded?figureHTML(q):''}<details class="cp-metadata"><summary>题号、版本与来源</summary><p>${esc(q.id)} · ${versionLabel(q)}<br>${esc(q.source_label||q.source?.source_file||'来源未标注')}</p></details></article>`;
}
function cpPage(){
 const locked=CP.busy||!!CP.pending,disabled=locked?'disabled':'';
 const originalWrong=CP.mode==='wrong'&&!user();
 const choices=cpAvailableNodes(),pages=Math.max(1,Math.ceil(CP.ids.length/8));
 return heading('PAPER BUILDER / 自主组卷','把想练的题，组成自己的卷子','先选范围，再看题干、调整题序。保存卷子或开始作答时再登录。')+`<div class="cp-layout"><section class="panel cp-controls"><div class="cp-tabs" role="group" aria-label="组卷方式">${Object.entries(cpModes).map(([k,v])=>`<button type="button" class="button ${CP.mode===k?'primary':''}" data-cp="mode" data-value="${k}" aria-pressed="${CP.mode===k}" ${disabled}>${v}</button>`).join('')}</div><form id="cpScopeForm"><fieldset ${disabled}><label class="field">卷子名称<input class="input" id="cpTitle" maxlength="100" value="${esc(CP.title)}" required></label><label class="field">本次用途<select id="cpKind"><option value="practice" ${CP.kind==='practice'?'selected':''}>练习</option>${CP.options.retest?'':`<option value="exam" ${CP.kind==='exam'?'selected':''}>模拟考试</option>`}</select></label>${['grade','topic'].includes(CP.mode)?`<label class="field">年级${CP.mode==='topic'?'（可选）':''}<select id="cpGrade"><option value="">${CP.mode==='grade'?'请选择年级':'不限年级'}</option>${[6,7,8,9].map(g=>`<option value="${g}" ${CP.grade==g?'selected':''}>${g}年级</option>`).join('')}</select></label><label class="field">已学范围 / 专题 <small>至少选一个知识点，不按年级自动包含全部内容。</small></label><div class="cp-scope">${choices.map(n=>`<label class="check-label"><input type="checkbox" data-cp-node="${esc(n.id)}" ${CP.nodes.includes(n.id)?'checked':''}>${esc(n.name)}</label>`).join('')||'<p>该年级暂无可核实范围。</p>'}</div><label class="field">题量<input class="input" id="cpCount" type="number" min="1" max="20" value="${CP.count}"></label><p class="cp-meta">已选范围有 ${cpPool().length} 道候选；不足时只返回实际题目，不跨范围凑数。排序不表示难度递进。</p><button class="button primary" type="submit">按此范围选题</button>`:''}${CP.mode==='manual'?`<p>从题库勾选，或输入题号加入；当前最多100题。</p><div class="inline"><input class="input" id="cpQuestionID" value="${esc(CP.manualEntry||'')}" aria-label="加入的题号" placeholder="输入完整题号">${cpButton('加入','add')}</div><button type="button" class="button section-gap" data-go="bank">到题库选题</button>`:''}${CP.mode==='wrong'?originalWrong?`<p>错题属于个人信息，登录后按自己的记录选题。</p>${cpButton('登录查看我的错题','login-wrong','','primary')}`:`<p>原题复测使用原题快照；同类巩固使用相关知识点的当前题库题目。</p>${cpButton('选待复测的原题（'+Math.min(20,mistakes().filter(m=>!m.closed).length)+'题）','wrong-original','','primary')}${cpButton('选相关知识点新题','wrong-similar','','section-gap')}`:''}</fieldset></form><p class="cp-meta">编辑只影响本次新卷，原来的卷子和作答保留。</p></section><section class="cp-preview"><div class="panel cp-summary"><div class="panel-head"><h2>题目预览 <small>${CP.ids.length}题</small></h2><span class="pill">题干优先</span></div><p>${esc(CP.reason||'选好范围或手选题目后，在这里查看题面。')}</p><p class="cp-meta">不以个人正确率推定题目难度；未标注的信息保持未知。参考解答在开始后的题目页面按需展开。</p>${CP.error?`<p role="alert" class="cp-error">${esc(CP.error)}</p>`:''}${CP.pending?'<p role="status">保存尚未确认，请用下方按钮重试；不会重复建卷。</p>':''}<div class="inline">${cpButton(CP.pending?'重试保存卷子':user()?'保存卷子':'登录并保存卷子','save-draft','','primary')}${cpButton(CP.pending?'重试并开始':user()?'开始作答':'登录并开始作答','save-start')}</div></div>${CP.ids.length?CP.ids.slice((CP.page-1)*8,CP.page*8).map((id,i)=>cpCard(id,(CP.page-1)*8+i)).join(''):'<div class="panel empty"><h3>先选一组题</h3><p>年级和专题组卷需先确认已学范围；也可以从题库手选。</p></div>'}${pages>1?`<div class="cp-pagination">${cpButton('上一页','page',Math.max(1,CP.page-1))}<span>${CP.page} / ${pages} · 每页8题</span>${cpButton('下一页','page',Math.min(pages,CP.page+1))}</div>`:''}</section></div>`;
}
function cpReadForm(){if($('#cpTitle'))CP.title=$('#cpTitle').value.trim()||'我的练习';if($('#cpKind'))CP.kind=$('#cpKind').value;if($('#cpCount'))CP.count=Math.min(20,Math.max(1,Math.floor(Number($('#cpCount').value)||1)))}
async function cpWrong(original){
 if(!user()){CP.mode='wrong';go('compose/new');return}
 const name=$('#cpTitle')?.value.trim();
 const requestedName=name&&!['我的练习','我的错题复测','错题知识点 · 同类巩固'].includes(name)?name:null;
 const rows=mistakes().filter(m=>!m.closed),ids=rows.slice(0,20).map(m=>m.qid);
 if(original){const snaps=Object.fromEntries(rows.slice(0,20).filter(m=>m.latest?.question_snapshot).map(m=>[m.qid,structuredClone(m.latest.question_snapshot)]));cpLoad(ids,requestedName||'我的错题复测',{retest:true,snapshots:snaps});CP.mode='wrong';if(!ids.length)CP.reason='当前没有待复测的错题。'}
 else{const g=generation,from=route();await loadCatalog(g);if(!isCurrent(g)||from!==route())return;const excluded=new Set(rows.flatMap(m=>[m.qid,m.latest?.question_snapshot?.current_identity?.question_id].filter(Boolean)));const related=new Set(rows.map(m=>m.latest?.question_snapshot?.node||Q[m.qid]?.node).filter(n=>n&&n!=='unknown'));const candidates=questions.filter(q=>cpEligible(q)&&related.has(q.node)&&!excluded.has(q.id));cpLoad(candidates.slice(0,6).map(q=>q.id),requestedName||'错题知识点 · 同类巩固');CP.mode='wrong';CP.reason=`依据本账号待复测错题的知识点关联选题，排除原题；找到${candidates.length}道候选。本次不声称已判断你的薄弱程度。`;if(!rows.length)CP.reason='当前没有待复测错题，可按年级或专题安排练习。';if(rows.length&&!candidates.length)CP.reason='当前错题缺少可核实的相关题，暂不跨知识点补足。'}
 await render();
}
async function cpSave(start){
 if(CP.busy)return;
 try{cpReadForm()}catch(err){noticeError(err);return}if(!CP.ids.length){toast('请先选择题目。');return}
 if(!user()){
  const held={ids:[...CP.ids],title:CP.title,kind:CP.kind,options:structuredClone(CP.options),reason:CP.reason};
  return requireUser(async()=>{cpLoad(held.ids,held.title,held.options);CP.kind=held.kind;CP.reason=held.reason;await render();await cpSave(start)});
 }
 const g=generation,epoch=cpEpoch,target=user(),ids=[...CP.ids];CP.busy=true;CP.error='';
 document.querySelectorAll('[data-cp],#cpScopeForm fieldset').forEach(el=>el.disabled=true);
 try{
  await freshCheck();if(!isCurrent(g)||epoch!==cpEpoch||user()!==target)return;
  if(ids.some(id=>unavailableQuestionIDs.has(id)))throw Error('所选题有必要配图未获授权，请移除或换题。');
  if(!CP.pending){
   const snaps={};for(const id of ids){const q=CP.snapshots[id]||await ensureQuestion(id);if(!isCurrent(g)||epoch!==cpEpoch||user()!==target)return;if(!q?.statement)throw Error('题目暂不可读：'+id);snaps[id]=structuredClone(q)}
   const newEntry={id:uid(),title:CP.title,ids,snapshots:snaps,responses:{},status:start?'active':'draft',created:new Date().toISOString(),...(start?{started:new Date().toISOString()}:{}),source_type:(CP.options.preset?'preset:'+CP.options.preset:'custom')+':'+CP.kind,...(CP.options.retest?{retest:true}:{})};
   const original=CP.options.editSession;const current=original?target.sessions.find(s=>s.id===original.id):null;CP.pending=AdvancedComposerCandidate.prepare(original,current,newEntry,CP.options.plan||{});
  }
  const entry=CP.pending;const ix=target.sessions.findIndex(s=>s.id===entry.id);if(ix<0)target.sessions.push(structuredClone(entry));else if(CP.options.editSession){const cur=target.sessions[ix];if(JSON.stringify(cur)!==JSON.stringify(entry)&&JSON.stringify(cur)!==JSON.stringify(CP.options.editSession))throw Error('草稿已变化，请刷新');target.sessions[ix]=structuredClone(entry);}
  try{await save()}catch(error){if(!await composerRecoverSave(entry,g,epoch))throw error}
  if(!isCurrent(g)||epoch!==cpEpoch)return;
  const id=entry.id,wantStart=start,wasDraft=entry.status==='draft';CP=cpEmpty();cpEpoch++;selected.clear();
  if(wantStart){if(wasDraft)await startRun(id);else{go('run/'+id);await render()}}else{composerSaved(entry)}
  if(wantStart)toast('已开始，作答单独保存。');
 }catch(err){if(isCurrent(g)&&epoch===cpEpoch){CP.error=err.message;noticeError(err)}}finally{if(isCurrent(g)&&epoch===cpEpoch){CP.busy=false;await render()}}
}
function cpWire(){
 const form=$('#cpScopeForm');if(!form)return;
 const read=()=>{try{cpReadForm();return true}catch(err){noticeError(err);return false}};
 form.onsubmit=async e=>{e.preventDefault();if(CP.busy||CP.pending||!read())return;if(CP.mode==='grade'&&!CP.grade){toast('请先选择年级。');return}if(!CP.nodes.length){toast('请至少选择一个已学知识点。');return}CP.ids=cpPool().slice(0,CP.count).map(q=>q.id);CP.snapshots={};CP.options={...CP.options,plan:AdvancedComposerCandidate.plan(CP.options.plan||{})};CP.page=1;CP.reason=`按${CP.grade?CP.grade+'年级、':''}${CP.nodes.map(n=>N[n].name).join('、')}选题；请求${CP.count}题，实际找到${CP.ids.length}题。仅按所选范围和筛选条件选题，目标用时不参与自动配题。`;cpEpoch++;await render()};
 $('#cpTitle').oninput=read;$('#cpKind').onchange=read;
 if($('#cpGrade'))$('#cpGrade').onchange=async e=>{if(!read())return;CP.grade=e.target.value;CP.nodes=[];await render()};
 document.querySelectorAll('[data-cp-node]').forEach(el=>el.onchange=async()=>{if(!read())return;CP.nodes=[...document.querySelectorAll('[data-cp-node]:checked')].map(el=>el.dataset.cpNode);await render()});
}
const cpOldAfter=window.ShijiUX.afterRender;
window.ShijiUX.afterRender=function(page,id){cpOldAfter?.(page,id);if(page==='compose'&&id==='new')cpWire()};
document.addEventListener('click',async e=>{
 const button=e.target.closest('[data-cp]');if(!button)return;
 e.preventDefault();const action=button.dataset.cp,value=button.dataset.value;try{
 if(CP.busy){toast('正在保存，请稍候。');return}
 if(CP.pending&&!['save-start','save-draft'].includes(action)){toast('请先重试保存当前卷子。');return}
 if(action==='selected')return openComposer([...selected]);
 if(action==='filtered'){
  const list=filteredBankQuestions().filter(cpEligible),difficulty=filters.difficulty;
  const plan=difficulty?{
   difficulty_filter_basis:'effective',
   difficulty_filter:['labeled','unlabeled'].includes(difficulty)?difficulty:Number(difficulty),
  }:{};
  cpLoad(list.slice(0,20).map(q=>q.id),'题库筛选 · 我的练习',{plan});
  CP.reason='来自当前题库筛选，找到'+list.length+'题，本次取前'+CP.ids.length+'题；请预览确认已学范围。';
  return;
 }
 if(action==='wrong-original'||action==='wrong-similar')return await cpWrong(action==='wrong-original');
 if(action==='login-wrong')return requireUser(async()=>{CP.mode='wrong';go('compose/new');await render()});
 if(action==='save-start'||action==='save-draft')return await cpSave(action==='save-start');
 if(CP.busy||CP.pending){toast('请先等待或重试保存当前卷子。');return}
 cpReadForm();
 if(action==='mode'){if(CP.options.editSession){toast('可以在当前卷增删和调序。要更换组卷方式，请新建一份。');return}CP.mode=value;await render();return}
 if(action==='page'){CP.page=Number(value);cpEpoch++;await render();return}
 if(action==='add'){const id=$('#cpQuestionID').value.trim();if(!Q[id]||(!cpEligible(Q[id])&&!CP.snapshots[id])){toast('题号不存在或当前不能组卷。');return}if(CP.ids.length>=100){toast('一份卷子最多100题。');return}if(!CP.ids.includes(id))CP.ids.push(id);CP.page=Math.ceil(CP.ids.length/8);cpEpoch++;await render();return}
 const i=CP.ids.indexOf(value);if(i<0)return;
 if(action==='remove'){CP.ids.splice(i,1);delete CP.snapshots[value];CP.page=Math.min(CP.page,Math.max(1,Math.ceil(CP.ids.length/8)))}
 if(action==='up'&&i>0)[CP.ids[i-1],CP.ids[i]]=[CP.ids[i],CP.ids[i-1]];
 if(action==='down'&&i<CP.ids.length-1)[CP.ids[i+1],CP.ids[i]]=[CP.ids[i],CP.ids[i+1]];
 cpEpoch++;await render();
 }catch(err){noticeError(err)}
});

// Three understandable training areas; no short drill is relabelled as an exam.
let TC={area:'system',scene:'',term:'第一学期'};
const tcScenes={month1:'第一个月月考',midterm:'期中',month3:'第三个月月考',final:'期末',weekly:'周周练'};
const tcButton=(label,action,value='',cls='')=>`<button type="button" class="button ${cls}" data-tc="${action}" data-value="${esc(value)}">${label}</button>`;
const tcOriginalClear=clearPrivate;
clearPrivate=function(){TC={area:'system',scene:'',term:'第一学期'};tcOriginalClear()};
function tcScenePapers(scene){return UX.presets.filter(p=>p.available&&(!UX.grade||String(p.grade)===String(UX.grade))&&p.scene===scene&&p.term===TC.term)}
const tcOriginalCenter=uxCenter;
uxCenter=function(){
 const tabs=`<section class="panel tc-area"><div class="cp-tabs tc-tabs" role="group" aria-label="训练方式">${[['system','系统试卷'],['topic','专题训练'],['wrong','我的错题训练']].map(([id,label])=>`<button type="button" class="button ${TC.area===id?'primary':''}" data-tc="area" data-value="${id}" aria-pressed="${TC.area===id}">${label}</button>`).join('')}</div><p class="cp-meta">系统试卷按年级与学习进度组织；专题训练按知识点练；个人错题训练需要登录。</p></section>`;
 const title=heading('PAPERS / 试卷与训练','选择今天怎么练','按学习进度找一份卷子，针对一个专题练习，或回看自己的错题。',`<button class="button" data-go="compose">自主组卷</button>`);
 if(TC.area==='topic'){const whole=UX.presets;let topicHTML;try{UX.presets=whole.filter(p=>!p.scene);topicHTML=tcOriginalCenter()}finally{UX.presets=whole}return title+tabs+topicHTML.replace(heading('PRACTICE LIBRARY','试卷','选择一份已经准备好的卷子，也可以从题库自由选题。领取后，本次答案和进度只属于你。'),'').replace('练习类型','专题形式')+`<p class="cp-meta">专题、短练和综合练习保留在这里；系统阶段卷独立分类。</p>`}
 if(TC.area==='wrong')return title+tabs+`<section class="panel"><h2>从自己的错题安排下一次练习</h2><p>错题来自本账号的练习作答和校内试卷记录。原答保留，复测另记。</p>${user()?`<div class="inline">${cpButton('原题复测','wrong-original','','primary')}${cpButton('同类巩固','wrong-similar')}<button class="button" data-go="wrong">查看我的错题</button></div>`:`<p>登录后可查看自己的错题；访客仍可使用系统试卷和专题训练。</p>${cpButton('登录后开始错题训练','login-wrong','','primary')}`}</section>`;
 const label=UX.grade?UX.grade+'年级':'各年级',stage=TC.scene,listed=stage?tcScenePapers(stage):[],systemCount=Object.keys(tcScenes).reduce((n,key)=>n+tcScenePapers(key).length,0);
 return title+tabs+`<section class="panel"><div class="tc-selectors"><label class="field">年级<select data-tc-filter="grade"><option value="">全部年级</option>${[6,7,8,9].map(g=>`<option value="${g}" ${UX.grade==g?'selected':''}>${g}年级</option>`).join('')}</select></label><label class="field">学期<select data-tc-filter="term">${['第一学期','第二学期'].map(t=>`<option ${TC.term===t?'selected':''}>${t}</option>`).join('')}</select></label></div><h2>${label} · ${esc(TC.term)}</h2><div class="tc-scenes">${Object.entries(tcScenes).map(([id,name])=>`<button type="button" class="tc-scene ${stage===id?'is-selected':''}" data-tc="scene" data-value="${id}" aria-pressed="${stage===id}"><strong>${esc(UX.grade?UX.grade+'年级'+name:name)}</strong><span>${tcScenePapers(id).length} 份可用</span><small>${id==='weekly'?'按周次与范围组成连续练习':'按该阶段的已学范围与考试结构组织'}</small></button>`).join('')}</div></section>${stage&&listed.length?`<div class="ux-preset-grid">${listed.map(uxPaperCard).join('')}</div>`:`<section class="panel tc-supply-note"><h2>${stage?esc(label+' '+tcScenes[stage])+'：暂未提供该范围的卷子':(systemCount?'选择一种系统试卷':'阶段系统卷正在补齐')}</h2><p>${systemCount?'当前范围有 '+systemCount+' 份系统卷，请选择上方分类查看；尚未制作的阶段继续标明暂缺。':'本范围暂未提供阶段卷，可先做专题训练。期中、期末、月考与周练按明确范围制作，不用专题卷充数。'}</p><div class="inline">${tcButton('先做专题训练','area','topic','primary')}<button class="button" data-go="compose">按已学范围自主组卷</button></div></section>`}`;
};
document.addEventListener('click',async e=>{const b=e.target.closest('[data-tc]');if(!b)return;e.preventDefault();if(b.dataset.tc==='area'){
  const area=b.dataset.value;
  if(area==='shared')return go('center/shared');
  TC.area=area;
  if(route().split('/')[1]==='shared')return go('center');
 }if(b.dataset.tc==='scene')TC.scene=b.dataset.value;await render()});
document.addEventListener('change',async e=>{const type=e.target.dataset.tcFilter;if(!type)return;if(type==='grade'){UX.grade=e.target.value;UX.centerPage=1}if(type==='term')TC.term=e.target.value;await render()});

// The center requests one page of summaries; IDs and versions load on preview.
let PC={data:null,key:'',page:1,kind:'',time:'',q:'',preview:0};
const pcClear=clearPrivate;
clearPrivate=function(){PC={data:null,key:'',page:1,kind:'',time:'',q:'',preview:0};pcClear()};
function pcQuery(){const params=new URLSearchParams({area:TC.area==='system'?'system':'topic',page:String(PC.page),limit:'12'});if(UX.grade)params.set('grade',UX.grade);if(TC.area==='system'){params.set('term',TC.term);if(TC.scene)params.set('scene',TC.scene)}else{if(PC.kind)params.set('kind',PC.kind);if(PC.time)params.set('time',PC.time);if(PC.q)params.set('q',PC.q)}return params.toString()}
const pcPrepare=window.ShijiUX.prepare;
window.ShijiUX.prepare=async function(page,id,qid){
 await pcPrepare(page,id,qid);if(page!=='center'||id==='shared'||TC.area==='wrong')return;
 const query=pcQuery(),key=generation+':'+(learner||'public')+':'+query;if(PC.key===key&&PC.data)return;
 const g=generation,value=ctx?await privateRequest('/api/v1/learning/paper-catalog?'+query):await publicRequest('/api/v1/public/paper-catalog?'+query);
 if(!isCurrent(g)||pcQuery()!==query)return;PC.data=value;PC.page=value.page;PC.key=generation+':'+(learner||'public')+':'+pcQuery();
};
async function pcDetail(id,version){const g=generation,capture=ctx,target=learner,path='/papers/'+encodeURIComponent(id)+(version?'?version='+encodeURIComponent(version):'');const value=capture?await privateRequest('/api/v1/learning'+path,{},'records:read',g,capture,target):await publicRequest('/api/v1/public'+path);/* freshCheck refreshes ctx: compare authenticated identity and scope, not object reference. */if(!isCurrent(g)||(capture?(!ctx||learner!==target||!sameContext(ctx,capture,target,'records:read')):!!ctx))throw new DOMException('页面已切换','AbortError');const p=value.paper;UX.presets=UX.presets.filter(x=>x.id!==id).concat(p);return p}
const pcPreview=uxPresetPreview;
uxPresetPreview=async function(id){const g=generation,serial=++PC.preview,wanted=route(),summary=PC.data?.papers.find(p=>p.id===id)||UX.presets.find(p=>p.id===id);try{await pcDetail(id,summary?.version_id)}catch(err){if(!isCurrent(g)||serial!==PC.preview||route()!==wanted)return;if(err.status===409){PC.key='';PC.data=null;toast('这份卷子已更新，请从最新列表重新预览。');await render();return}throw err}if(!isCurrent(g)||serial!==PC.preview||route()!==wanted)return;await pcPreview(id)};
function pcCard(p){return `<article class="panel ux-preset-card"><div class="inline"><span class="pill">${p.grade}年级</span><span class="pill gray">${p.scene?tcScenes[p.scene]:esc(uxPaperKind(p))}</span></div><h2>${esc(p.title)}</h2><p>${esc(p.description||p.scope_note||'')}</p><p class="meta">${p.question_count} 道题${p.total_points?' · '+p.total_points+'分':''}${p.estimated_minutes?' · 编辑预计'+p.estimated_minutes+'分钟':' · 用时未标注'}</p>${p.objective_level?`<p class="cp-meta">编辑目标：${esc(p.objective_level)}（非实测难度）</p>`:''}<p class="revision-note">${p.node_ids.map(id=>esc(N[id].name)).join('、')}</p>${uxButton('预览这份卷子','preset',p.id,'primary')}</article>`}
uxCenter=function(){
 const data=PC.data||{papers:[],scene_counts:{},total:0,pages:1,page:1,topic_total:0,system_total:0};
 const title=heading('PAPERS / 试卷与训练','选择今天怎么练','按学习进度找一份卷子，针对一个专题练习，或回看自己的错题。',`<button class="button" data-go="compose">自主组卷</button>`);
 const area=route().split('/')[1]==='shared'?'shared':TC.area;
 const tabs=`<section class="panel tc-area"><div class="cp-tabs tc-tabs tc-tabs-four" role="group" aria-label="试卷分类">${[['system','系统试卷'],['topic','专题训练'],['wrong','我的错题训练'],['shared','用户分享']].map(([id,label])=>`<button type="button" class="button ${area===id?'primary':''}" data-tc="area" data-value="${id}" aria-pressed="${area===id}">${label}</button>`).join('')}</div></section>`;
 if(area==='shared')return title+tabs+shCenterContent();
 if(TC.area==='wrong')return title+tabs+`<section class="panel"><h2>从自己的错题安排下一次练习</h2><p>错题来自本账号的练习作答和校内试卷记录。原答保留，复测另记。</p>${user()?`<div class="inline">${cpButton('原题复测','wrong-original','','primary')}${cpButton('同类巩固','wrong-similar')}<button class="button" data-go="wrong">查看我的错题</button></div>`:`<p>登录后可查看自己的错题；访客仍可使用系统试卷和专题训练。</p>${cpButton('登录后开始错题训练','login-wrong','','primary')}`}</section>`;
 const grade=`<label class="field">年级<select data-tc-filter="grade"><option value="">全部年级</option>${[6,7,8,9].map(g=>`<option value="${g}" ${UX.grade==g?'selected':''}>${g}年级</option>`).join('')}</select></label>`;
 const controls=TC.area==='system'?`<div class="tc-selectors">${grade}<label class="field">学期<select data-tc-filter="term">${['第一学期','第二学期'].map(t=>`<option ${TC.term===t?'selected':''}>${t}</option>`).join('')}</select></label></div><h2>${UX.grade?UX.grade+'年级':'各年级'} · ${esc(TC.term)}</h2><div class="tc-scenes">${Object.entries(tcScenes).map(([id,name])=>`<button type="button" class="tc-scene ${TC.scene===id?'is-selected':''}" data-tc="scene" data-value="${id}" aria-pressed="${TC.scene===id}"><strong>${esc(UX.grade?UX.grade+'年级'+name:name)}</strong><span>${data.scene_counts[id]||0} 份可用</span><small>${id==='weekly'?'按次序与明确范围组成连续练习':'按明确已学范围与考试结构组织'}</small></button>`).join('')}</div><div class="inline section-gap">${tcButton('全部系统试卷','scene','')}${TC.scene?'<span>'+esc(tcScenes[TC.scene])+'</span>':''}</div>`:`<div class="ux-center-filters">${grade}<label class="field">专题形式<select data-pc-filter="kind"><option value="">全部形式</option>${['短练','专题','综合'].map(k=>`<option ${PC.kind===k?'selected':''}>${k}</option>`).join('')}</select></label><label class="field">编辑预计用时<select data-pc-filter="time"><option value="">全部时长</option><option value="10" ${PC.time==='10'?'selected':''}>10分钟以内</option><option value="20" ${PC.time==='20'?'selected':''}>11—20分钟</option><option value="long" ${PC.time==='long'?'selected':''}>20分钟以上</option></select></label><label class="field ux-center-search">查找专题<input class="input" data-pc-filter="q" value="${esc(PC.q)}" placeholder="名称或知识点，回车查询"></label></div>`;
 const empty=TC.area==='system'?`<section class="panel empty"><h2>${TC.scene?esc(tcScenes[TC.scene])+'：暂未提供该范围的卷子':'本范围系统卷正在补齐'}</h2><p>期中、期末、月考与周练按明确范围制作；没有的阶段如实暂缺。</p>${tcButton('先做专题训练','area','topic','primary')}<button class="button" data-go="compose">按已学范围自主组卷</button></section>`:`<section class="panel empty"><h2>没有符合这些条件的专题卷</h2><p>可调整年级、形式、用时或查找词。</p><button class="button" data-pc-reset>清除专题筛选</button></section>`;
 return title+tabs+`<section class="panel ux-center-filter-panel">${controls}<div class="ux-list-summary"><p>${TC.area==='system'?'本年级学期系统卷':'本年级专题卷'} ${TC.area==='system'?data.system_total:data.topic_total} 份 · 当前找到 <strong>${data.total}</strong> 份</p><span class="cp-meta">每页12份，预览时才加载题目</span></div>${(data.series||[]).length?'<div class="cp-meta">系列训练：'+data.series.map(s=>esc(s.title)+' · '+s.paper_count+'份（本筛选'+s.matched_count+'份）').join('；')+'</div>':''}</section><div class="ux-preset-grid">${data.papers.map(pcCard).join('')||empty}</div>${data.pages>1?`<nav class="ux-center-pagination no-print" aria-label="试卷分页"><button class="button small" data-pc-page="${Math.max(1,data.page-1)}" ${data.page===1?'disabled':''}>上一页</button><span>第 ${data.page} / ${data.pages} 页</span><button class="button small" data-pc-page="${Math.min(data.pages,data.page+1)}" ${data.page===data.pages?'disabled':''}>下一页</button></nav>`:''}<p class="revision-note">题目与完整参考解法保留，每次领取另存个人作答。编辑预计时间并非学生实测；未提供的期末、月考范围继续补核。</p>`;
};
document.addEventListener('click',e=>{if(e.target.closest('[data-tc]'))PC.page=1},true);
document.addEventListener('change',e=>{if(e.target.dataset.tcFilter)PC.page=1},true);
document.addEventListener('change',async e=>{const key=e.target.dataset.pcFilter;if(!key||key==='q')return;PC[key]=e.target.value;PC.page=1;await render()});
document.addEventListener('keydown',async e=>{if(e.target.dataset.pcFilter!=='q'||e.key!=='Enter')return;e.preventDefault();PC.q=e.target.value.trim();PC.page=1;await render()});
document.addEventListener('click',async e=>{const page=e.target.closest('[data-pc-page]'),reset=e.target.closest('[data-pc-reset]');if(!page&&!reset)return;e.preventDefault();if(page)PC.page=Number(page.dataset.pcPage);else{PC.kind='';PC.time='';PC.q='';UX.grade='';PC.page=1}await render()});

// Current reference content is separate from immutable historical snapshots.
let HR={serial:0,bindings:new Map(),returnTo:null,restore:null};
const hrClear=clearPrivate;
clearPrivate=function(){HR={serial:0,bindings:new Map(),returnTo:null,restore:null};hrClear()};
function hrCurrentID(snapshot){
 if(snapshot?.current_identity?.question_id)return snapshot.current_identity.question_id;
 if(snapshot?.version!=null&&Q[snapshot.id]?.version!=null)return snapshot.id;
 return null;
}
function hrPrune(){for(const [key,binding] of HR.bindings)if(!binding.box.isConnected)HR.bindings.delete(key)}
function hrMount(host,snapshot,paperID=null){
 if(!host||!snapshot||!user()||host.querySelector('.hr-reference'))return;
 hrPrune();
 const current=hrCurrentID(snapshot),key='hr-'+(++HR.serial),g=generation;
 const box=document.createElement('section');box.className='hr-reference no-print';box.dataset.hrKey=key;
 box.innerHTML=current?`<details data-hr-reference><summary>当前参考题面与解法</summary><div class="hr-reference-body"><p class="cp-meta">展开后查看当前参考；原题快照、原答与评分保留。</p></div></details>`:'<p class="cp-meta">暂未登记明确的当前参考关联，原记录继续保留。</p>';
 HR.bindings.set(key,{id:current,originalVersion:snapshot.version,g,learner,box,paperID});host.append(box);
}
function hrContent(q,binding){
 const answer=q.answer??q.reference_answer??'当前参考尚未提供答案。';
 const paper=user()?.papers.find(p=>p.id===binding.paperID),pdf=paper?assetFor(paper.local_pdf||paper.path||paper.file||''):null;
 return `<div class="hr-version-note">当前参考 ${esc(versionLabel(q))} · ${binding.originalVersion==null?'当时题目版本未记录':'原记录版本 v'+esc(binding.originalVersion)}。当前参考用于复盘，不改写当时记录。</div><h4>参考题面</h4><div class="math-statement rich-math">${bankMathText(q.statement||'当前参考未提供题面。')}${renderOptions(q.options)}</div>${figureHTML(q)}<h4>参考答案与解题过程</h4><div class="solution-content rich-math"><p><strong>${bankMathText(answer)}</strong></p>${bankMathText(q.solution||'当前参考尚未提供完整解法。')}</div>${figureHTML(q,'solution')}${paper?`<div class="section-gap">${assetLink(pdf,'对照原卷（可能含原答与批改）')}</div>`:''}`;
}
async function hrLoad(box,force=false){
 const binding=HR.bindings.get(box?.dataset.hrKey);if(!binding||!binding.id||!user())return;
 if(!force&&['loading','loaded'].includes(box.dataset.hrState))return;
 const body=box.querySelector('.hr-reference-body');if(!body)return;
 const live=()=>isCurrent(binding.g)&&learner===binding.learner&&box.isConnected&&HR.bindings.get(box.dataset.hrKey)===binding&&!!user();
 if(!live())return;box.dataset.hrState='loading';body.innerHTML='<p role="status">正在载入参考内容…</p>';
 try{
  const q=await ensureQuestion(binding.id);if(!live())return;
  body.innerHTML=hrContent(q,binding);box.dataset.hrState='loaded';
 }catch(err){
  if(!live())return;box.dataset.hrState='failed';body.innerHTML='<p role="alert">当前参考暂不可读，原记录仍保留。可稍后重试。</p><button type="button" class="button small" data-hr-retry>重试参考内容</button>';
 }
}
function hrHistoricalSnapshot(page,id,qid){
 if(page==='paper-question'){const p=user()?.papers.find(p=>p.id===id);return p?.snapshots?.[qid]}
 return user()?.attempts.find(a=>a.id===id)?.question_snapshot;
}
function hrReturnLabel(to){return to.startsWith('insights')?'返回来源分析':to.startsWith('knowledge')?'返回来源知识点':to.startsWith('wrong')?'返回错题集':to.startsWith('study')?'返回原卷回看':'返回来源记录'}
function hrAfterRender(page,id,qid){
 if(!user())return;hrPrune();
 if(['paper-question','attempt-question'].includes(page)){
  const paperID=page==='paper-question'?id:user().attempts.find(a=>a.id===id)?.paper;
  hrMount($('#main .question-sheet'),hrHistoricalSnapshot(page,id,qid),paperID);
  if(HR.returnTo?.g===generation&&HR.returnTo.route!==route()){
   const back=$('#main .back');if(back){back.removeAttribute('data-go');back.setAttribute('data-hr-return','');back.textContent=HR.returnTo.label||hrReturnLabel(HR.returnTo.route)}
  }
 }
 if(page==='study'&&id==='paper'){
  const p=user().papers.find(p=>p.id===qid);
  if(p)document.querySelectorAll('#main [data-action="historic-paper"]').forEach(button=>{
   const [paperID,questionID]=button.dataset.value.split('|');if(paperID===p.id)hrMount(button.closest('article'),p.snapshots[questionID],p.id);
  });
 }
 if(HR.restore?.g===generation&&HR.restore.route===route()){
  const restore=HR.restore;HR.restore=null;requestAnimationFrame(()=>{if(isCurrent(restore.g)&&route()===restore.route)window.scrollTo(0,restore.y)});
 }
}
const hrAfter=window.ShijiUX.afterRender;
window.ShijiUX.afterRender=function(page,id){const value=hrAfter?.(page,id);const parts=route().split('/');hrAfterRender(parts[0],parts[1],parts[2]);return value};
const hrWrongOpen=piWrongOpen;
piWrongOpen=async function(qid){
 const g=generation;await hrWrongOpen(qid);if(!isCurrent(g)||!user()||!$('#modal').open)return;
 const row=piWrongRows().find(m=>m.qid===qid);if(!row)return;
 const footer=$('#modalBody .modal-footer'),host=document.createElement('div');
 if(footer)footer.before(host);else $('#modalBody').append(host);hrMount(host,row.first.q,row.first.a.paper);
};
document.addEventListener('toggle',e=>{if(e.target.matches?.('[data-hr-reference]')&&e.target.open)void hrLoad(e.target.closest('.hr-reference'))},true);
document.addEventListener('click',e=>{
 const retry=e.target.closest('[data-hr-retry]');if(retry){e.preventDefault();void hrLoad(retry.closest('.hr-reference'),true);return}
 const back=e.target.closest('[data-hr-return]');if(back){
  e.preventDefault();if(HR.returnTo?.g!==generation||!user())return;const to={...HR.returnTo};HR.restore=to;go(to.route);return;
 }
 if(!user())return;
 const button=e.target.closest('[data-action],[data-pi-action],[data-go]');if(!button)return;
 const action=button.dataset.action,piAction=button.dataset.piAction,to=button.dataset.go||'';
 if(['historic-paper','historic-attempt'].includes(action)||piAction==='attempt'||to.startsWith('paper-question/')||to.startsWith('attempt-question/')){
  if(!['paper-question','attempt-question'].includes(route().split('/')[0]))HR.returnTo={route:route(),y:window.scrollY,g:generation,label:route().startsWith('study/')&&UX.tab==='analysis'?'返回本卷分析':hrReturnLabel(route())};
 }
},true);

// Account-owned historical observations remain distinct from inferred causes.
let DG={serial:0,bindings:new Map()};
const dgClear=clearPrivate;
clearPrivate=function(){DG={serial:0,bindings:new Map()};dgClear()};
function dgOriginalAttempt(a){return !!(a?.imported&&a.legacy_entity_id&&a.session_id)}
function dgArchiveAttempt(archive,a){
 if(!dgOriginalAttempt(a))return null;
 return archive?.personal_candidate?.Attempt?.find(r=>r.id===a.legacy_entity_id&&r.session_id===a.session_id)||null;
}
function dgRelatedAnalysis(archive,a){
 return (archive?.personal_candidate?.Analysis||[]).filter(r=>r.session_id===a.session_id).flatMap(r=>(r.raw_private_evidence?.items||[]).filter(item=>(item.question_ids||[]).includes(a.qid)));
}
function dgPrune(){for(const [key,b] of DG.bindings)if(!b.box.isConnected)DG.bindings.delete(key)}
function dgMount(host,attempt){
 if(!host||!user()||!dgOriginalAttempt(attempt)||host.querySelector('.dg-diagnosis'))return;
 dgPrune();const key='dg-'+(++DG.serial),box=document.createElement('section');box.className='dg-diagnosis no-print';box.dataset.dgKey=key;
 box.innerHTML='<details data-dg-diagnosis><summary>这次作答的原观察与复盘建议</summary><div class="dg-body"><p class="cp-meta">展开查看当时记录；可能原因与后续建议不代表已确认或已完成。</p></div></details>';
 DG.bindings.set(key,{box,attemptID:attempt.id,legacyID:attempt.legacy_entity_id,sessionID:attempt.session_id,g:generation,learner});host.append(box);
}
function dgText(value){return typeof value==='string'&&value.trim()?bankMathText(value).replace(/\n/g,'<br>'):'<span class="muted">原记录未提供。</span>'}
function dgContent(archive,a){
 const original=dgArchiveAttempt(archive,a);if(!original)return '<p>未找到与这次作答身份及原卷相符的原诊断，未套用其他记录。</p>';
 const raw=original.raw_private_evidence||{},labels=[['observed','原记录观察'],['possible_reason','原记录可能原因（尚未确认）'],['next_check','原建议后续核查（非已完成）'],['answer_verification','原答案核验记录']];
 const related=dgRelatedAnalysis(archive,a),paper=user()?.papers.find(p=>p.session_id===a.session_id);
 return '<p class="dg-note">以下为这次原始作答的记录，保留当时判断；不作为新的批改或本次复测结论。</p><div class="dg-grid">'+labels.map(([field,label])=>`<section><h4>${label}</h4><div class="rich-math" data-dg-field="${field}">${dgText(raw[field])}</div></section>`).join('')+'</div>'+ (related.length?`<section class="dg-related"><h4>本卷原分析中的关联</h4>${related.map(item=>`<details><summary>${esc(item.conclusion||'原分析')}</summary><h5>原分析依据</h5><div class="rich-math">${dgText(item.evidence)}</div><h5>原分析与建议</h5><div class="rich-math">${dgText(item.analysis)}</div></details>`).join('')}${paper?`<button type="button" class="button small" data-dg-analysis="${esc(paper.id)}">查看本卷原分析</button>`:''}</section>`:'<p class="cp-meta">原卷分析未将本题列为关联题，不补造关联。</p>');
}
async function dgLoad(box,force=false){
 const binding=DG.bindings.get(box?.dataset.dgKey);if(!binding||!user())return;
 if(!force&&['loading','loaded'].includes(box.dataset.dgState))return;
 const body=box.querySelector('.dg-body');if(!body)return;
 const live=()=>isCurrent(binding.g)&&learner===binding.learner&&box.isConnected&&DG.bindings.get(box.dataset.dgKey)===binding&&!!user();
 if(!live())return;box.dataset.dgState='loading';body.innerHTML='<p role="status">正在载入这次作答的原记录…</p>';
 try{
  const archive=await getArchive();if(!live())return;
  const a=user().attempts.find(a=>a.id===binding.attemptID&&a.legacy_entity_id===binding.legacyID&&a.session_id===binding.sessionID);
  if(!a){box.dataset.dgState='loaded';body.innerHTML='<p>原作答关联已变化，请从学习记录重新打开。</p>';return}
  body.innerHTML=dgContent(archive,a);box.dataset.dgState='loaded';
 }catch(err){if(!live())return;box.dataset.dgState='failed';body.innerHTML='<p role="alert">原诊断暂未载入，原作答仍保留。</p><button type="button" class="button small" data-dg-retry>重试原诊断</button>'}
}
function dgPaperAttempt(p,qid){return user()?.attempts.find(a=>dgOriginalAttempt(a)&&a.paper===p.id&&a.session_id===p.session_id&&a.qid===qid)}
function dgAfterRender(){
 if(!user())return;dgPrune();const [page,id,qid]=route().split('/');
 if(page==='paper-question'){const p=user().papers.find(p=>p.id===id);if(p)dgMount($('#main .question-sheet'),dgPaperAttempt(p,qid))}
 if(page==='attempt-question')dgMount($('#main .question-sheet'),user().attempts.find(a=>a.id===id));
 if(page==='study'&&id==='paper'){
  const p=user().papers.find(p=>p.id===qid);if(p)document.querySelectorAll('#main [data-action="historic-paper"]').forEach(button=>{
   const [pid,q]=button.dataset.value.split('|');if(pid===p.id)dgMount(button.closest('article'),dgPaperAttempt(p,q));
  });
 }
}
const dgAfter=window.ShijiUX.afterRender;
window.ShijiUX.afterRender=function(page,id){const value=dgAfter?.(page,id);dgAfterRender();return value};
const dgWrongOpen=piWrongOpen;
piWrongOpen=async function(qid){const g=generation;await dgWrongOpen(qid);if(!isCurrent(g)||!user()||!$('#modal').open)return;const row=piWrongRows().find(m=>m.qid===qid);if(!row)return;const footer=$('#modalBody .modal-footer'),host=document.createElement('div');if(footer)footer.before(host);else $('#modalBody').append(host);dgMount(host,row.first.a)};
const dgOriginalAnalysis=renderOriginalAnalysis;
renderOriginalAnalysis=function(raw){
 const content=dgOriginalAnalysis(raw);if(!user()||!archiveData)return content;
 const analysis=(archiveData.personal_candidate?.Analysis||[]).find(r=>r.raw_private_evidence===raw),paper=analysis&&user().papers.find(p=>p.session_id===analysis.session_id);
 if(!paper)return content;
 const items=(raw.items||[]).filter(item=>(item.question_ids||[]).length);
 return content+`<section class="panel dg-analysis-links no-print"><h3>按原分析关联回看题目</h3>${items.map(item=>`<div><p>${esc(item.conclusion||'原分析')}</p><div class="inline">${item.question_ids.map(qid=>paper.ids.includes(qid)?btn('第'+(paper.ids.indexOf(qid)+1)+'题','historic-paper','small',paper.id+'|'+qid):`<span class="muted">${esc(qid)}（未找到归档题面）</span>`).join('')}</div></div>`).join('')}</section>`;
};
document.addEventListener('toggle',e=>{if(e.target.matches?.('[data-dg-diagnosis]')&&e.target.open)void dgLoad(e.target.closest('.dg-diagnosis'))},true);
document.addEventListener('click',e=>{
 const retry=e.target.closest('[data-dg-retry]');if(retry){e.preventDefault();void dgLoad(retry.closest('.dg-diagnosis'),true);return}
 const button=e.target.closest('[data-dg-analysis]');if(!button||!user())return;e.preventDefault();const p=user().papers.find(p=>p.id===button.dataset.dgAnalysis);if(!p)return;
 if($('#modal').open){$('#modal').close();$('#modalBody').replaceChildren()}UX.studyKey='paper/'+p.id;UX.tab='analysis';go('study/paper/'+p.id);
});

// Save answers before checking; answer-time help and later review are separate.
let AF={busy:false};
const afClear=clearPrivate;
clearPrivate=function(){AF={busy:false};afClear()};
function afSession(id){return user()?.sessions.find(s=>s.id===id)}
function afEnsure(s){
 if(s.answer_flow)return s.answer_flow;
 const help={};for(const [qid,r] of Object.entries(s.responses))if(r.hint)help[qid]='legacy_unknown';
 return s.answer_flow={version:1,phase:'answering',submission_id:null,submitted_at:null,answers:{},help_before_submit:help,checked_after_submit:{}};
}
function afFlow(s){return s.answer_flow||{phase:'answering',help_before_submit:{},checked_after_submit:{}}}
function afEvents(s,qid){const f=afFlow(s);return f.help_before_submit[qid]==='legacy_unknown'?'此前查看过参考（时序未记录）':f.help_before_submit[qid]?'已记录作答中求助':f.checked_after_submit[qid]?'提交答案后核对参考':'尚未查看参考'}
function afReference(q){return `<div class="solution-content rich-math"><p><strong>参考答案：${bankMathText(q.answer??'未记录')}</strong></p>${bankMathText(q.solution||'原快照未提供完整解法。')}${figureHTML(q,'solution')}</div>`}
const afBaseRunner=runner;
runner=function(id){
 const original=afBaseRunner(id),s=afSession(id);if(!s||(!s.answer_flow&&s.status==='completed')||!original.includes('id="runnerForm"'))return original;
 const f=afFlow(s),checking=f.phase!=='answering',complete=s.status==='completed';
 return `<button class="back no-print" data-go="learning">返回学习档案</button>`+heading('PRACTICE / 本次练习',esc(s.title),`${s.ids.length}道题 · 题目保留领取时的版本`,btn('打印试卷','print-session','',s.id))+`<ol class="af-steps no-print" aria-label="作答阶段">${[['answering','填写答案'],['checking','核对与自评'],['completed_review','完成回看']].map(([key,text])=>`<li ${f.phase===key?'aria-current="step"':''}>${text}</li>`).join('')}</ol><p class="af-instruction no-print">${complete?'原答案、自评和参考查看记录已保存。再次练习会另建记录。':checking?'答案已提交并保留。可以查看完整参考解法，再选择自己的核对结果；过程未经过独立批改。':'填写答案即可，关键步骤和作答扫描均非必填。提交后再核对；作答中如需帮助，可以打开参考并保留求助记录。'}</p><form id="runnerForm" data-session="${esc(s.id)}" data-answer-flow="1">${s.ids.map((qid,i)=>{
  const q=s.snapshots[qid],r=s.responses[qid]||{},hint=!!r.hint;return `<article class="panel runner-card" data-af-question="${esc(qid)}"><div class="runner-title"><span>第${i+1}题 / ${s.ids.length}</span><span>${esc(qid)} · ${esc(versionLabel(q))}</span></div><div class="math-statement rich-math">${bankQuestionStatement(q)}${renderOptions(q.options)}${figureHTML(q)}</div><label class="field">${checking?'已提交的答案':'我的答案'}<textarea rows="3" data-af-answer ${checking?'readonly':''} placeholder="填写答案；关键步骤可选">${esc(checking?f.answers[qid]:r.answer||'')}</textarea></label>${checking?`<label class="field no-print">核对结果（自评）<select data-af-result ${complete||!String(f.answers[qid]||'').trim()?'disabled':''}>${Object.entries(resultNames).filter(([v])=>v!=='unknown').map(([value,name])=>`<option value="${value}" ${(r.result||'pending')===value?'selected':''}>${name}</option>`).join('')}</select></label>`:''}<label class="check-label no-print"><input type="checkbox" data-af-independent ${r.independent!==false&&!hint?'checked':''} ${complete||hint?'disabled':''}>自报提交前独立完成${hint?'（此前使用参考，已保留）':''}</label><p class="cp-meta no-print">${afEvents(s,qid)}</p><button type="button" class="button small no-print" data-af-reference="${esc(qid)}" data-af-session="${esc(s.id)}">${complete?'查看完整参考（完成后回看）':checking?'查看答案与完整解法（答后核对）':'需要帮助：查看参考'}</button><div data-af-reference-body="${esc(qid)}" class="af-reference no-print"></div></article>`
 }).join('')}<div class="runner-footer no-print"><span class="muted">保存状态以上方提示为准；自评不等于过程已核验。</span><div class="inline">${complete?btn('再练一次','repeat-session','',s.id):btn('保存并稍后继续','pause-run','',s.id)}${complete?'':checking?`<button type="button" class="button primary" data-af-complete="${esc(s.id)}">完成核对并保存</button>`:`<button type="button" class="button primary" data-af-submit="${esc(s.id)}">提交答案，进入核对</button>`}</div></div></form>`;
};
const afStoreRunner=storeRunner;
storeRunner=function(){
 const form=$('#runnerForm');if(!form?.dataset.answerFlow)return afStoreRunner();
 const s=afSession(form.dataset.session);if(!s||s.status==='completed')return Promise.resolve();const f=afEnsure(s),checking=f.phase!=='answering';
 form.querySelectorAll('[data-af-question]').forEach(row=>{
  const qid=row.dataset.afQuestion,old=s.responses[qid]||{},answer=checking?f.answers[qid]:row.querySelector('[data-af-answer]').value;
  s.responses[qid]={...old,answer,result:checking?(!answer.trim()?'blank':row.querySelector('[data-af-result]')?.value||'pending'):'pending',independent:!!answer.trim()&&row.querySelector('[data-af-independent]').checked&&!old.hint,hint:!!old.hint};
 });return save();
};
async function afSubmit(id){
 const g=generation,owner=learner,live=()=>isCurrent(g)&&learner===owner&&!!user();
 const s=afSession(id);if(!s||s.status==='completed')return;
 const f=afEnsure(s);if(f.phase!=='answering'){await save();if(live())await render();return}
 await storeRunner();if(!live())return;const current=afSession(id);if(!current)return;const flow=afEnsure(current);
 flow.phase='checking';flow.submission_id=uid();flow.submitted_at=new Date().toISOString();flow.answers={};
 for(const qid of current.ids){const r=current.responses[qid]||{answer:'',result:'pending',hint:false,independent:true};current.responses[qid]=r;flow.answers[qid]=r.answer||'';if(!flow.answers[qid].trim()){r.result='blank';r.independent=false}}
 await save();if(!live())return;await render();if(live())toast('答案已提交。现在可以核对参考并选择自评结果。');
}
async function afComplete(id){
 const g=generation,owner=learner,live=()=>isCurrent(g)&&learner===owner&&!!user();
 let s=afSession(id);if(!s)return;
 if(s.status==='completed'){await save();if(!live())return;await render();if(live())toast('本次记录已确认保存。');return}
 await storeRunner();if(!live())return;s=afSession(id);if(!s)return;const f=afEnsure(s);if(f.phase==='answering')return afSubmit(id);
 if(s.ids.some(qid=>!s.responses[qid]||['pending','unknown',undefined].includes(s.responses[qid].result))){toast('请完成逐题核对；没做的可选“未作答”。');return}
 const at=new Date().toISOString();
 s.ids.forEach((qid,index)=>{const aid='submitted:'+f.submission_id+':'+index;if(!user().attempts.some(a=>a.id===aid))user().attempts.push({id:aid,qid,version:s.snapshots[qid].version,question_snapshot:structuredClone(s.snapshots[qid]),...s.responses[qid],at,kind:s.retest?'复测':'练习',session:s.id})});
 s.status='completed';s.completed=at;f.phase='completed_review';await save();if(!live())return;await render();if(live())toast('答案与自评已保存，完整过程尚未独立核验。');
}
const afFinishRun=finishRun;
finishRun=async function(id){const s=afSession(id);if(s?.answer_flow||$('#runnerForm')?.dataset.answerFlow)return afComplete(id);return afFinishRun(id)};
async function afShowReference(id,qid){
 let s=afSession(id);if(!s||!s.ids.includes(qid))return;const g=generation,owner=learner;
 if(s.status!=='completed'){
  await storeRunner();if(!isCurrent(g)||learner!==owner)return;s=afSession(id);if(!s)return;const f=afEnsure(s),at=new Date().toISOString();
  if(f.phase==='answering'){s.responses[qid]={...(s.responses[qid]||{answer:'',result:'pending'}),hint:true,independent:false};f.help_before_submit[qid]??=at}
  else f.checked_after_submit[qid]??=at;
  await save();if(!isCurrent(g)||learner!==owner)return;s=afSession(id);
 }
 const form=$('#runnerForm');if(!form||form.dataset.session!==id)return;
 const row=[...form.querySelectorAll('[data-af-question]')].find(r=>r.dataset.afQuestion===qid);if(!row)return;
 row.querySelector('[data-af-reference-body]').innerHTML=afReference(s.snapshots[qid]);
 if(s.responses[qid]?.hint){const check=row.querySelector('[data-af-independent]');check.checked=false;check.disabled=true}
 row.querySelector('.cp-meta').textContent=afEvents(s,qid);
}
document.addEventListener('click',async e=>{
 const button=e.target.closest('[data-af-submit],[data-af-complete],[data-af-reference]');if(!button)return;e.preventDefault();if(AF.busy)return;const g=generation;AF.busy=true;button.disabled=true;
 try{if(button.dataset.afSubmit)await afSubmit(button.dataset.afSubmit);else if(button.dataset.afComplete)await afComplete(button.dataset.afComplete);else await afShowReference(button.dataset.afSession,button.dataset.afReference)}catch(err){if(isCurrent(g))noticeError(err)}finally{if(isCurrent(g)){AF.busy=false;if(button.isConnected)button.disabled=false}}
});

// Include completed personal practices without treating self-assessment as a grade.
let IA={kind:'all'};
const iaClear=clearPrivate;
clearPrivate=function(){IA={kind:'all'};iaClear()};
function iaPracticeRows(s){return user().attempts.filter(a=>a.session===s.id&&a.type!=='correction').map(a=>({a,result:viewResult(a.result),node:s.snapshots?.[a.qid]?.node||s.snapshots?.[a.qid]?.primary_node||s.snapshots?.[a.qid]?.knowledge?.primary||'unknown'}))}
function iaStats(rows){const correct=rows.filter(r=>r.result==='correct').length,wrong=rows.filter(r=>['wrong','partial','blank'].includes(r.result)).length;return {total:rows.length,correct,wrong,unknown:rows.length-correct-wrong}}
function iaRecords(){
 if(!user())return [];
 return [...user().papers.map(p=>({kind:'paper',id:p.id,title:p.title,date:p.date,status:'completed',count:p.ids.length,raw:p})),...user().sessions.map(s=>({kind:'practice',id:s.id,title:s.title,date:s.completed||s.created,status:s.status,count:s.ids.length,raw:s}))].sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
}
function iaPracticeDetail(s){
 const rows=iaPracticeRows(s),stats=iaStats(rows),f=s.answer_flow,complete=s.status==='completed',answered=Object.values(s.responses).filter(r=>String(r.answer||'').trim()).length;
 const before=f?Object.keys(f.help_before_submit).length:null,after=f?Object.keys(f.checked_after_submit).length:null;
 const actions=`<div class="inline">${uxButton(complete?'逐题回看':'继续这份练习','study','practice|'+s.id,'primary small')}${complete?uxButton('再练一份','repeat',s.id,'small'):''}</div>`;
 let html=`<section class="panel"><p class="eyebrow">MY PRACTICE / 我的练习</p><h2>${esc(s.title)}</h2><p>${piDate(s.created)} · ${s.ids.length}道题 · ${uxStatus(s.status)}</p>${actions}</section>`;
 if(!complete)return html+`<section class="panel"><h3>${f?.phase==='checking'?'已提交，待完成核对':'练习尚未完成'}</h3><p>已填写答案 ${answered} / ${s.ids.length} 道。未完成的练习不计为一次已完成学习记录，也不将尚未核对的题算作错误。</p>${actions}</section>`;
 html+=`<section class="panel"><h3>本次核对结果</h3><div class="pi-learning-summary"><span>${stats.total}条作答</span><span>${stats.correct}自评正确</span><span>${stats.wrong}失分 / 未作答</span>${stats.unknown?`<span>${stats.unknown}结果未知</span>`:''}</div><p class="pi-count-note">按题目作答次数计数，不是卷面分数或掌握程度；结果来自自评，完整解题过程尚未独立核验。</p><p class="cp-meta">${f?`作答前参考记录 ${before}题（其中旧记录时序未知 ${Object.values(f.help_before_submit).filter(v=>v==='legacy_unknown').length}题） · 提交后核对参考 ${after}题`:`曾记录查看参考 ${Object.values(s.responses).filter(r=>r.hint).length}题；原流程未区分查看时点。`}</p></section>`;
 const groups=new Map();for(const r of rows){if(!groups.has(r.node))groups.set(r.node,[]);groups.get(r.node).push(r)}
 html+=`<section class="panel"><h3>本卷知识分布</h3><div class="table-wrap"><table class="pi-table"><thead><tr><th>知识点</th><th>自评正确</th><th>失分 / 未作答</th><th>未知</th></tr></thead><tbody>${[...groups].map(([node,items])=>{const t=iaStats(items);return `<tr><td>${esc(N[node]?.name||'未归类')}</td><td>${t.correct}</td><td>${t.wrong}</td><td>${t.unknown||'—'}</td></tr>`}).join('')||'<tr><td colspan="4">尚无可核对的作答关联，未补造分析。</td></tr>'}</tbody></table></div></section>`;
 return html+`<section class="panel"><h3>逐题记录</h3><div class="table-wrap"><table class="pi-table ia-question-table"><thead><tr><th>题目 / 知识点</th><th>提交的答案</th><th>结果</th><th>操作</th></tr></thead><tbody>${rows.map(r=>`<tr><td>第${s.ids.indexOf(r.a.qid)+1}题<small>${esc(N[r.node]?.name||'未归类')}</small></td><td>${esc(r.a.answer||'未作答')}</td><td>${esc(resultNames[r.result]||'未知')}<small>自评 · 过程未验</small></td><td>${piButton('回看当次作答','attempt',r.a.id,'small')}</td></tr>`).join('')}</tbody></table></div></section>`;
}
const iaOriginalAnalysis=piAnalysisPage;
piAnalysisPage=function(id){
 if(!user())return iaOriginalAnalysis(id);
 const all=iaRecords(),rows=all.filter(r=>IA.kind==='all'||r.kind===IA.kind),selected=rows.find(r=>r.id===id)||rows[0];
 const headingHTML=heading('LEARNING ANALYSIS / 依据真实记录','学习分析','练习与校内试卷都能回看；原始批改、自评结果和过程核验保持区分。')+piMetrics();
 const tabs=`<section class="panel"><div class="cp-tabs" role="group" aria-label="分析记录类型">${[['all','全部学习'],['practice','我的练习'],['paper','校内试卷']].map(([value,label])=>`<button type="button" class="button ${IA.kind===value?'primary':''}" data-ia-kind="${value}" aria-pressed="${IA.kind===value}">${label}</button>`).join('')}</div><p class="cp-meta">${all.filter(r=>r.kind==='practice'&&r.status==='completed').length}份已完成练习 · ${all.filter(r=>r.kind==='paper').length}份校内试卷 · ${all.filter(r=>r.kind==='practice'&&r.status!=='completed').length}份待继续</p></section>`;
 if(!selected)return headingHTML+tabs+`<section class="panel empty"><h2>当前分类尚无学习记录</h2><p>可以先领取一份系统试卷，或自主组卷。完成后，结果会出现在这里。</p>${uxButton('挑选系统试卷','center','','primary')}<button class="button" data-go="compose">自主组卷</button></section>`;
 let detail;
 if(selected.kind==='practice')detail=iaPracticeDetail(selected.raw);
 else{const box=document.createElement('div');box.innerHTML=iaOriginalAnalysis(selected.id);detail=box.querySelector('.pi-analysis-detail')?.innerHTML||'<section class="panel">请从学习档案查看这份原卷。</section>'}
 return headingHTML+tabs+`<div class="pi-analysis-layout"><section class="panel pi-exam-summary"><h2>学习记录</h2><div class="table-wrap"><table class="pi-table"><thead><tr><th>名称 / 日期</th><th>类型</th><th>状态</th></tr></thead><tbody>${rows.map(r=>`<tr class="${r.id===selected.id?'active':''}"><td>${piButton(r.title,'analysis',r.id,'pi-text')}<small>${piDate(r.date)}</small></td><td>${r.kind==='paper'?'校内试卷':'练习'}</td><td>${r.kind==='paper'?'已归档':uxStatus(r.status)}</td></tr>`).join('')}</tbody></table></div></section><div class="pi-analysis-detail">${detail}</div></div>`;
};
const iaHome=home;
home=function(){
 const content=iaHome();if(!user())return content;
 const recent=iaRecords().find(r=>r.kind==='practice'&&r.status==='completed');if(!recent)return content;
 const s=iaStats(iaPracticeRows(recent.raw)),card=`<section class="panel ia-latest-practice"><div><p class="eyebrow">最近完成的练习</p><h2>${esc(recent.title)}</h2><p>${s.total}条作答 · ${s.correct}自评正确 · ${s.wrong}失分 / 未作答</p><small>自评不等于完整过程已核验。</small></div><button class="button" data-go="insights/${esc(recent.id)}">查看本次分析</button></section>`;
 const marker='<div class="ux-recommendations">';return content.includes(marker)?content.replace(marker,card+marker):content+card;
};
document.addEventListener('click',async e=>{const button=e.target.closest('[data-ia-kind]');if(!button||!user())return;e.preventDefault();IA.kind=button.dataset.iaKind;const rows=iaRecords().filter(r=>IA.kind==='all'||r.kind===IA.kind),id=route().split('/')[1],selected=rows.find(r=>r.id===id)||rows[0];if(selected)go('insights/'+selected.id);else await render()});

let LD={key:null,drafts:[],restoring:false,promise:Promise.resolve()};
const ldClear=clearPrivate;
clearPrivate=function(){LD={key:null,drafts:[],restoring:false,promise:Promise.resolve()};ldClear()};
const ldSave=save;
save=function(){if(!LD.restoring)return ldSave();const g=generation,target=learner,pending=LD.promise;return pending.then(()=>{if(!isCurrent(g)||learner!==target)throw new DOMException('旧保存已取消','AbortError');return ldSave()})};
const ldMerge=mergeHistoricalQuestions;
mergeHistoricalQuestions=function(){ldMerge();for(const s of user()?.sessions||[])for(const q of Object.values(s.snapshots||{}))if(q.snapshot_provenance==='restored_saved_legacy_draft')Q[q.id]=q};
const ldVersion=versionLabel;
versionLabel=function(q){return q?.snapshot_provenance==='restored_saved_legacy_draft'?`旧草稿本地版本 ${q.legacy_declared_version??'未记录'}（当前版对应未知）`:ldVersion(q)};
const ldPrepare=window.ShijiUX.prepare;
window.ShijiUX.prepare=async function(page,id,qid){
 await ldPrepare(page,id,qid);if(page!=='learning'||!user()||LD.key===learner)return;
 const g=generation,target=learner,value=await privateRequest('/api/v1/learners/'+encodeURIComponent(target)+'/legacy-drafts');
 if(!isCurrent(g)||learner!==target)return;LD.key=target;LD.drafts=value.drafts;
};
const ldLearning=uxLearning;
uxLearning=function(filter){return ldLearning(filter)};
function ldToolbar(s){return s?.legacy_draft?`<section class="panel ld-origin no-print"><div><strong>旧草稿恢复副本</strong><p class="cp-meta">题序与旧快照保留；原本地版本不等于当前题库版本。旧参考可能是摘要，当前参考另列。</p></div><div class="inline"><button type="button" class="button small" data-ld-copy="${esc(s.id)}">复制题目并编辑</button><button type="button" class="button small" data-ld-settings="${esc(s.id)}">查看原设置</button></div></section>`:''}
const ldRunner=runner;
runner=function(id){return ldToolbar(afSession(id))+ldRunner(id)};
const ldStudy=uxStudy;
uxStudy=function(kind,id){return (kind==='practice'?ldToolbar(afSession(id)):'')+ldStudy(kind,id)};
const ldReference=afReference;
afReference=function(q){if(q?.snapshot_provenance!=='restored_saved_legacy_draft')return ldReference(q);return `<section class="solution-content rich-math"><h4>旧草稿原参考（可能是摘要）</h4><p>${esc(versionLabel(q))}</p><p><strong>${bankMathText(q.answer||'原记录未提供答案')}</strong></p>${bankMathText(q.solution||'原记录未提供解法。')}</section>`};
const ldShowReference=afShowReference;
afShowReference=async function(id,qid){
 const g=generation,target=learner;await ldShowReference(id,qid);if(!isCurrent(g)||learner!==target)return;
 const s=afSession(id),q=s?.snapshots[qid];if(q?.snapshot_provenance!=='restored_saved_legacy_draft')return;
 const form=$('#runnerForm'),row=form?.dataset.session===id?[...form.querySelectorAll('[data-af-question]')].find(r=>r.dataset.afQuestion===qid):null,body=row?.querySelector('[data-af-reference-body]');if(!body)return;
 const live=()=>isCurrent(g)&&learner===target&&body.isConnected&&!!user();
 if(!q.current_identity?.question_id){body.insertAdjacentHTML('beforeend','<p class="cp-meta">原记录未登记明确的当前题目关联，未自动猜测。</p>');return}
 try{const current=await ensureQuestion(q.current_identity.question_id);if(!live())return;body.insertAdjacentHTML('beforeend',`<section class="ld-current-reference"><h4>当前参考题目与完整解法</h4><p class="cp-meta">${esc(versionLabel(current))} · 与旧快照可能不同，不改写原草稿。</p><div class="math-statement rich-math">${bankMathText(current.statement)}${renderOptions(current.options)}${figureHTML(current)}</div>${ldReference(current)}</section>`)}
 catch(err){if(live())body.insertAdjacentHTML('beforeend','<p role="status">当前参考暂不可读，旧草稿仍保留。可稍后再次打开参考。</p>')}
};
async function ldRestore(id){
 if(!user()||LD.restoring)return;const g=generation,target=learner,wanted=route();LD.restoring=true;
 const work=(async()=>{
  await writeSerial;if(!isCurrent(g)||learner!==target)throw new DOMException('旧恢复已取消','AbortError');
  if(saveState==='conflict'||saveState==='failed')throw Error('请先处理未保存的学习内容，再恢复旧草稿。');
  const value=await privateRequest('/api/v1/learners/'+encodeURIComponent(target)+'/legacy-drafts/restore',{method:'POST',body:JSON.stringify({legacy_draft_id:id,expected_revision:revision})},'records:write');
  if(!isCurrent(g)||learner!==target)throw new DOMException('旧恢复已取消','AbortError');
  const restored=value.workspace.sessions.find(s=>s.id===value.restored_session_id);if(!restored)throw Error('恢复结果缺少草稿，请重新读取服务记录。');
  if(!user().sessions.some(s=>s.id===restored.id))user().sessions.push(restored);
  revision=value.revision;mergeHistoricalQuestions();LD.drafts=LD.drafts.map(d=>d.id===id?{...d,restored_session_id:restored.id,state:restored.status}:d);saveState='idle';paintSaveState();return restored.id;
 })();LD.promise=work;
 try{const sessionID=await work;if(!isCurrent(g)||learner!==target)return;if(route()===wanted)go('study/practice/'+sessionID);else toast('旧草稿已恢复，可以在学习档案中继续。')}
 catch(err){if(isCurrent(g)&&learner===target){saveState=err.status===409?'conflict':'failed';paintSaveState();noticeError(err)}}
 finally{if(isCurrent(g)&&learner===target)LD.restoring=false}
}
document.addEventListener('click',async e=>{
 const restore=e.target.closest('[data-ld-restore]');if(restore){e.preventDefault();restore.disabled=true;try{await ldRestore(restore.dataset.ldRestore)}finally{if(restore.isConnected)restore.disabled=false}return}
 const copy=e.target.closest('[data-ld-copy]');if(copy&&user()){e.preventDefault();const s=afSession(copy.dataset.ldCopy);if(s)cpLoad(s.ids,s.title+' · 编辑副本',{snapshots:s.snapshots});return}
 const settings=e.target.closest('[data-ld-settings]');if(settings&&user()){e.preventDefault();const s=afSession(settings.dataset.ldSettings);if(s?.legacy_draft)modal(modalHead('原草稿设置','这些是原归档值，不改写为新的学习结论。')+`<pre class="raw-audit">${esc(JSON.stringify(s.legacy_draft.metadata,null,2))}</pre><div class="modal-footer">${btn('关闭','close')}</div>`)}
});

/* Knowledge explanation, guest onboarding and compact public-card presentation. */
const KH_CONTENT=[{"id":"organization","title":"知识体系如何组织","text":"目录依据国内初高中数学课程主干，并单列竞赛拓展主题。六个领域是本站的导航组织，不是课标原文的六分法，也不代表已验证的先修关系。目录可以继续细分。","source_refs":["S1","S6"]},{"id":"directory","title":"79个知识节点是什么意思","text":"当前目录登记79个知识节点，分属6个领域。切换学习范围或领域后，页面只展示所选范围；目录数量、题目数量与个人作答次数是不同指标。无作答记录表示暂无评价依据，不等于没有学过或不会。","source_refs":["S1","S2","S5"]},{"id":"counts","title":"正确、失分与未知","text":"统计按作答记录计算。明确正确归入正确；部分失分、错误或未作答归入失分栏；未知或待核单列，不按错误或0分处理。记录正确率=正确次数÷（正确次数+失分次数）；没有明确结果时显示—。题目分值与记录次数不同。","source_refs":["S3"]},{"id":"verification","title":"自评和原始批改","text":"自评结果是本人核对后的记录，不等于完整解题过程已独立核验。原始批改保留当时结果；核验方法未知时继续标明未知，不因有图片就认定已核过程。查看标准解法与是否独立完成另有记录。","source_refs":["S3","S7"]},{"id":"history","title":"累计与最近5次怎样读","text":"累计列包含考试与练习，一道题多次尝试分别计数，新的订正不会把原考试失分改成正确。日期分组列按原卷日期顺序展示当前最多5份原卷的对应结果，可切换更早或更新窗口；不是最近5天，也不是最近5次练习。—表示该分组没有对应记录或无可计算结果，不能据此断言未学。","source_refs":["S3","S4","S7"]},{"id":"privacy","title":"公开结构与我的表现","text":"无需登录可查看知识目录与结构图。登录后的个人视图再叠加本账号作答、原卷关联和错题证据；图的分类颜色和记录标记不代表能力等级，也不会显示他人的学习记录。","source_refs":["S5"]},{"id":"methods","title":"方法参考的适用边界","text":"本站借鉴按知识点组织作答证据与下一步学习的思路，没有实现或验证ALEKS自适应诊断模型。测评方法说明用于理解边界：本站记录未经人群常模校准，不能把不同试卷成绩直接解释为能力变化。","source_refs":["S6"]},{"id":"not-mastery","title":"记录不等于掌握","text":"题目难度、是否独立、核对方式和间隔都会影响理解结果。少量正确记录、目录覆盖或颜色阈值都不能单独证明掌握；旧版家庭关注色标不是研究验证的掌握标准。","source_refs":["S6","S7"]}];
function khHelp(){
 const personal=!!user()&&UX.mapMode==='personal';
 const items=KH_CONTENT.filter(x=>personal||['organization','directory','privacy','methods','not-mastery'].includes(x.id));
 return `<details class="panel kh-help"><summary>知识体系与统计说明 <span>依据、来源和阅读方法</span></summary><div class="kh-help-grid">${items.map(x=>{
  const title=x.id==='directory'?`${nodes.filter(n=>n.id!=='unknown').length}个知识节点是什么意思`:x.title;
  const text=x.id==='directory'?x.text.replace('79个知识节点',nodes.filter(n=>n.id!=='unknown').length+'个知识节点').replace('6个领域',PI_DOMAINS.length+'个领域'):x.text;
  return `<section><h3>${esc(title)}</h3><p>${esc(text)}</p></section>`;
 }).join('')}</div><section class="kh-methods"><h3>参考来源</h3><p>目录以国内初高中数学主干及竞赛拓展组织；本站的六领域用于导航。下列资料保留为测评方法参考，不代表本站采用了对应的诊断模型。</p><ul><li><a href="https://www.aleks.com/about_aleks/Science_Behind_ALEKS.pdf" target="_blank" rel="noopener noreferrer">The Assessment of Knowledge, in Theory and in Practice（知识空间理论与 ALEKS）</a></li><li><a href="https://nces.ed.gov/nationsreportcard/tdw/analysis/scaling_irt.aspx" target="_blank" rel="noopener noreferrer">NAEP Technical Documentation · Item Response Theory</a></li></ul><details><summary>旧版方法说明与当前统计的区别</summary><p>旧版家庭色标将低于80%的知识点作为关注项、低于70%标红；这是家庭自定提示，不是研究验证的掌握标准。当前页面按明确正确、失分和待核记录分别显示，颜色也不表示能力等级。考试原结果与新的练习、订正分开保留，不将不同试卷的分数直接解释为能力变化。</p></details></section></details>`;
}
const khKnowledge=knowledge;
knowledge=function(id){return khKnowledge(id)+khHelp()};
const khAccounts=openAccounts;
openAccounts=function(){
 if(authBusy)return khAccounts();
 khAccounts();const form=$('#loginForm');if(!form)return;
 const field=$('#loginEmail');if(field)field.value='';
 const note=form.querySelector('.revision-note');if(note)note.textContent='本地版由使用这台电脑的管理员创建账号。请向管理员索取你自己的用户名和初始口令；已有账号可直接登录。';
 if(!form.querySelector('.kh-guest-note'))form.insertAdjacentHTML('afterbegin','<p class="kh-guest-note">浏览公共题库、系统试卷和知识结构无需账号。保存卷子、作答与错题记录时再登录。</p>');
};
function khCardTitle(p){
 let title=String(p.title||'未命名试卷');
 const grade=String(p.grade||'');
 if(grade){const chinese={6:'六',7:'七',8:'八',9:'九'}[grade];title=title.replace(new RegExp('^(?:'+grade+'|'+chinese+')年级[·\\s]*'),'')}
 for(const term of ['第一学期','第二学期'])if(title.startsWith(term))title=title.slice(term.length).replace(/^[·\s]+/,'');
 return title||String(p.title||'试卷');
}
pcCard=function(p){return `<article class="panel ux-preset-card kh-paper-card"><div class="inline"><span class="pill">${esc(p.grade)}年级${p.term?' · '+esc(p.term):''}</span><span class="pill gray">${p.scene?esc(tcScenes[p.scene]):esc(uxPaperKind(p))}</span></div><h2 title="${esc(p.title)}">${esc(khCardTitle(p))}</h2><p class="kh-card-description">${esc(p.description||p.scope_note||'')}</p><p class="meta">${p.question_count} 道题${p.total_points?' · '+p.total_points+'分':''}${p.estimated_minutes?' · 编辑预计'+p.estimated_minutes+'分钟':' · 用时未标注'}</p>${p.objective_level?`<p class="cp-meta">编辑目标：${esc(p.objective_level)}（非实测难度）</p>`:''}<p class="revision-note">${p.node_ids.map(id=>esc(N[id]?.name||id)).join('、')}</p><div class="kh-card-action">${uxButton('预览这份卷子','preset',p.id,'primary')}</div></article>`};

/* Candidate only: load after learning-ux.js. Product owner applies SAVE-PATCHES.json. */
(function(root){'use strict';
const clone=x=>JSON.parse(JSON.stringify(x));
const effectiveChoices=[[1,'难度 1 级'],[2,'难度 2 级'],[3,'难度 3 级'],[4,'难度 4 级'],[5,'难度 5 级'],['labeled','仅已评定'],['unlabeled','仅未评定']];
const legacyDifficultyChoice='legacy-original';
function plan(v={}){
 const p={target_minutes:null,planned_date:null,goal:'',difficulty_filter:null,requested_count:null,personal_filter:'all',...v};
 const fields=['target_minutes','planned_date','goal','difficulty_filter','difficulty_filter_basis','requested_count','personal_filter','source_draft_id'];
 if(Object.keys(p).some(k=>!fields.includes(k)))throw Error('未知计划字段');
 if(Object.hasOwn(p,'difficulty_filter_basis')&&(p.difficulty_filter_basis!=='effective'||
  p.difficulty_filter!==null&&!effectiveChoices.some(([value])=>value===p.difficulty_filter)))throw Error('难度筛选无效');
 for(const [k,max] of [['target_minutes',300],['requested_count',30]]){
  if(p[k]!==null&&(!Number.isInteger(p[k])||p[k]<1||p[k]>max))throw Error(k+'必须为有效整数');
 }
 if(p.planned_date!==null){
  const s=p.planned_date,d=new Date(s+'T00:00:00Z');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(+d)||d.toISOString().slice(0,10)!==s)throw Error('计划日期无效');
 }
 if(typeof p.goal!=='string'||p.goal.length>160)throw Error('目标最多160字');
 if(!['all','unseen','wrong','seen'].includes(p.personal_filter))throw Error('个人状态无效');
 return p;
}
function editable(s){return s?.status==='draft'&&!Object.keys(s.responses||{}).length&&!s.answer_flow&&!s.legacy_draft}
function filtered(rows,p,done=[],wrong=[]){
 const a=new Set(done),b=new Set(wrong);
 return rows.filter(q=>{
  const filter=p.difficulty_filter;
  const difficultyMatch=filter===null||(p.difficulty_filter_basis==='effective'
   ?matchesBankLabel(bankDifficulty(q),String(filter))
   :q.difficulty===filter);
  return difficultyMatch&&(p.personal_filter==='all'||p.personal_filter==='unseen'&&!a.has(q.id)
   ||p.personal_filter==='seen'&&a.has(q.id)||p.personal_filter==='wrong'&&b.has(q.id));
 });
}
function difficultyPlanLabel(p){
 if(p.difficulty_filter==null)return '';
 if(p.difficulty_filter_basis!=='effective')return '旧草稿原标注 · '+String(p.difficulty_filter);
 return effectiveChoices.find(([value])=>value===p.difficulty_filter)?.[1]||'';
}
function difficultyPlanField(p){
 const legacy=p.difficulty_filter!=null&&p.difficulty_filter_basis!=='effective';
 const current=legacy?legacyDifficultyChoice:p.difficulty_filter==null?'':JSON.stringify(p.difficulty_filter);
 const options=bankOption('','不限（含未评定）',current)+
  (legacy?bankOption(legacyDifficultyChoice,difficultyPlanLabel(p),current):'')+
  effectiveChoices.map(([value,text])=>bankOption(JSON.stringify(value),text,current)).join('');
 return '<label class="field">难度<select id="acDifficulty">'+options+'</select></label>';
}
function prepare(saved,current,entry,p){p=plan(p);if(!saved)return {...entry,plan:p};if(!editable(saved)||!editable(current)||JSON.stringify(saved)!==JSON.stringify(current))throw Error('草稿已变化，请刷新');return {...clone(saved),title:entry.title,ids:clone(entry.ids),snapshots:clone(entry.snapshots),plan:p}}
const api={plan,editable,filtered,prepare};root.AdvancedComposerCandidate=api;
if(typeof cpPage!=='function')return;
const empty=cpEmpty;cpEmpty=function(){const s=empty();s.options.plan=plan();return s};
const load=cpLoad;cpLoad=function(ids,title,options={}){load(ids,title,options);CP.options.plan=plan(options.plan||{});if(options.editSession){CP.options.editSession=clone(options.editSession)}CP.count=CP.options.plan.requested_count||CP.count};
const page=cpPage;
cpPage=function(){
 const p=plan(CP.options.plan||{});
 let html=page().replace('max="20"','max="30"');
 if(CP.options.editSession)html=html.replace('id="cpKind"','id="cpKind" disabled');
 const savedFilter=difficultyPlanLabel(p);
 const difficulty=(['grade','topic'].includes(CP.mode)||CP.options.editSession)?difficultyPlanField(p)
  :savedFilter?'<p class="cp-meta">选题筛选：'+esc(savedFilter)+'</p>':'';
 const fields=`<section class="ac-plan"><h3>练习计划</h3>${difficulty}<label class="field">个人范围<select id="acPersonal" ${user()?'':'disabled'}>${[['all','全部'],['unseen','尚未做过'],['wrong','待订正/复测'],['seen','已经做过']].map(([v,t])=>`<option value="${v}" ${p.personal_filter===v?'selected':''}>${t}</option>`).join('')}</select></label><label class="field">目标练习分钟（可选）<input id="acMinutes" type="number" min="1" max="300" value="${p.target_minutes??''}"></label><small>本人目标，不是单题用时合计；当前无可靠单题时长，不能按分钟自动配题。</small><label class="field">计划日期（可选）<input id="acDate" type="date" value="${esc(p.planned_date||'')}"></label><label class="field">目标备注<input id="acGoal" maxlength="160" value="${esc(p.goal)}"></label></section>`;
 return html.replace('</fieldset>',fields+'</fieldset>');
};
const read=cpReadForm;
cpReadForm=function(){
 const rawCount=$('#cpCount')?.value;
 read();
 const old=CP.options.plan||{},difficulty=$('#acDifficulty');
 const v={...old,target_minutes:$('#acMinutes')?.value?Number($('#acMinutes').value):null,
  planned_date:$('#acDate')?.value||null,goal:$('#acGoal')?.value||'',
  personal_filter:user()?($('#acPersonal')?.value||'all'):'all',
  requested_count:rawCount?Number(rawCount):(old.requested_count??null)};
 if(difficulty&&difficulty.value!==legacyDifficultyChoice){
  v.difficulty_filter=difficulty.value?JSON.parse(difficulty.value):null;
  if(difficulty.value)v.difficulty_filter_basis='effective';
  else delete v.difficulty_filter_basis;
 }
 CP.options.plan=plan(v);
 if(v.requested_count!==null)CP.count=v.requested_count;
};
const pool=cpPool;cpPool=function(){return filtered(pool(),plan(CP.options.plan||{}),user()?attempts().map(a=>a.qid):[],user()?mistakes().filter(m=>!m.closed).map(m=>m.qid):[])};
const wire=cpWire;cpWire=function(){wire();for(const id of ['acDifficulty','acPersonal','acMinutes','acDate','acGoal']){const e=$('#'+id);if(e)e.onchange=async()=>{try{cpReadForm();if(['acDifficulty','acPersonal'].includes(id)){if(CP.ids.length)CP.reason='筛选条件已更新，请重新按范围选题；右侧仍保留上次选题。';await render()}}catch(err){toast(err.message)}}}for(const id of ['cpCount','acMinutes','acDate','acGoal']){const input=$('#'+id);if(input)input.oninput=()=>{try{cpReadForm()}catch(err){CP.error=err.message}}}};
const study=uxStudy;uxStudy=function(kind,id){let html=study(kind,id);if(kind!=='practice'||!user())return html;const s=user().sessions.find(x=>x.id===id);if(!s)return html;const p=s.plan||{},box=`<section class="panel ac-saved-plan"><h2>本次计划</h2><p>${p.target_minutes?'目标 '+esc(String(p.target_minutes))+' 分钟':'目标用时未设置'} · ${p.planned_date?esc(p.planned_date):'未设日期'}</p><p>${esc(p.goal||'未设目标备注')}</p>${difficultyPlanLabel(p)?'<p>选题筛选：'+esc(difficultyPlanLabel(p))+'</p>':''}${editable(s)?`<button data-ac-session="${esc(id)}" data-ac-mode="edit" class="button">编辑空草稿</button>`:''}<button data-ac-session="${esc(id)}" data-ac-mode="copy" class="button">复制为新草稿</button></section>`;return html+box};
document.addEventListener('click',async e=>{const el=e.target.closest('[data-ac-session]');if(!el)return;e.preventDefault();const s=user()?.sessions.find(x=>x.id===el.dataset.acSession);if(!s)return;const edit=el.dataset.acMode==='edit';if(edit&&!editable(s)){toast('只能编辑未作答的普通草稿');return}const p=plan({...s.plan,source_draft_id:s.id});cpLoad(s.ids,edit?s.title:s.title.slice(0,94)+' · 副本',{snapshots:clone(s.snapshots),plan:p,retest:!!s.retest,examDefinition:s.exam_definition,...(edit?{editSession:clone(s)}:{})});CP.kind=String(s.source_type||'').endsWith(':exam')?'exam':'practice';await render()});
})(window);

/* Read-only A4 printing and own-account Markdown reports. */
const PE_SPACE={compact:24,standard:42,loose:65};
let PE=null;
const peClear=clearPrivate;
clearPrivate=function(){PE=null;peClear()};
function peFigures(q){
 const refs=q.figure_refs||[];
 if(!Array.isArray(refs)){
  if(Object.values(refs).some(Boolean))throw Error('这道旧题只有原卷扫描引用，不能当成不含原答的空白题图打印。请从原卷入口查看。');
  return '';
 }
 if(q.version==null&&refs.length)throw Error('这道旧题引用了可能含原答的扫描页，暂不能打印为空白试卷。');
 const seen=new Set();
 return refs.filter(r=>r.purpose==='question_figure_candidate').map(r=>{
  const a=assetFor(r);if(!a?.available||!/^image\//.test(a.mime)||!a.url?.startsWith('/api/'))throw Error('必要题图暂不可打印，请先核对配图权限或文件。');
  const key=a.content_sha256||a.id||r.asset_id;if(seen.has(key))return '';seen.add(key);
  return `<figure><img src="${esc(a.url+(/svg/.test(a.mime)?'?image=1':''))}" alt="题目配图"></figure>`;
 }).join('');
}
function peHTML(title,rows,spacing){
 if(!(spacing in PE_SPACE))throw Error('请选择有效的作答留白。');
 return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${esc(title)}</title><link rel="stylesheet" href="/app/style.css"><style>@page{size:A4;margin:16mm}html,body{background:white!important;color:#111!important;margin:0;padding:0;font-family:"Microsoft YaHei",sans-serif;font-size:11pt;line-height:1.7}.pe-paper{margin:0 auto;padding:0;max-width:178mm}h1{font-size:17pt;line-height:1.5;margin:0 0 5mm}h2{font-size:12pt;line-height:1.6;margin:0 0 3mm;break-after:avoid}.pe-question{margin:6mm 0;break-inside:avoid;page-break-inside:avoid}.pe-statement{font-size:11pt;line-height:1.8;overflow-wrap:anywhere}.pe-space{height:${PE_SPACE[spacing]}mm;break-inside:avoid;border-bottom:1px dotted #ddd}.pe-paper figure{margin:3mm 0;break-inside:avoid}.pe-paper img{display:block;max-width:100%;max-height:70mm;object-fit:contain}.pe-paper .options{display:grid;grid-template-columns:1fr 1fr;gap:2mm}.pe-paper math{max-width:100%}.pe-paper .math-block{overflow:visible}.pe-info{font-size:10pt;color:#555;border-bottom:1px solid #ccc;padding-bottom:4mm;margin-bottom:6mm}@media screen{body{background:#eee!important;padding:12px}.pe-paper{background:white;box-sizing:border-box;min-height:265mm;padding:8mm;max-width:210mm}}@media print{.pe-paper{max-width:none}.pe-info{display:block}}</style></head><body><article class="pe-paper"><h1>${esc(title)}</h1><p class="pe-info">姓名：____________　日期：____________　共${rows.length}题</p>${rows.map((q,i)=>`<section class="pe-question"><h2>第${i+1}题 <small>${esc(q.id)}</small></h2><div class="pe-statement rich-math">${bankMathText(q.statement||'')}${renderOptions(q.options)}</div>${peFigures(q)}<div class="pe-space" aria-label="作答留白"></div></section>`).join('')}</article></body></html>`;
}
async function peOpen(title,rows,examDefinition=null){
 const g=generation,target=learner;if(user())await freshCheck();if(!isCurrent(g)||learner!==target)return;
 if(user())await loadSnapshotAssets(rows);if(!isCurrent(g)||learner!==target)return;
 PE={title,rows:structuredClone(rows),examDefinition:examDefinition?structuredClone(examDefinition):null,g,learner:target,token:0};
 modal(modalHead('打印空白试卷','只读打印题干、选项和必要题图，不启动练习、不改变作答。')+`<div class="pe-print-controls"><label class="field">作答留白<select id="peSpacing"><option value="compact">紧凑 · 24mm</option><option value="standard" selected>标准 · 42mm</option><option value="loose">宽松 · 65mm</option></select></label><button type="button" class="button primary" data-pe-print disabled>打印 / 保存为PDF</button></div><p class="cp-meta" id="peStatus" role="status">正在准备题面与配图…</p><iframe id="peFrame" title="A4空白试卷预览" sandbox="allow-same-origin allow-modals"></iframe>`);
 $('#peSpacing').onchange=()=>void peRefresh().catch(noticeError);await peRefresh();
}
async function peRefresh(){
 const state=PE,frame=$('#peFrame');if(!state||!frame)return;const token=++state.token;
 const live=()=>PE===state&&state.token===token&&isCurrent(state.g)&&learner===state.learner&&frame.isConnected;
 const button=$('[data-pe-print]'),status=$('#peStatus');button.disabled=true;status.textContent='正在准备题面与配图…';
 try{
  const html=peHTML(state.title,state.rows,$('#peSpacing').value,state.examDefinition);
  await new Promise((resolve,reject)=>{frame.onload=resolve;frame.onerror=()=>reject(Error('预览无法载入'));frame.srcdoc=html});if(!live())return;
  const doc=frame.contentDocument;await Promise.all([...doc.images].map(async image=>{image.loading='eager';await image.decode();if(!image.naturalWidth)throw Error('必要题图加载失败。')}));
  if(doc.fonts)await doc.fonts.ready;if(!live())return;button.disabled=false;status.textContent='A4预览已准备。打印不会改变练习状态；可在打印窗口保存为PDF。';
 }catch(err){if(live()){status.textContent='未准备完成：'+err.message;button.disabled=true}throw err}
}
printPractice=async function(id){const s=user()?.sessions.find(s=>s.id===id);if(!s)return;await peOpen(s.title,s.ids.map(q=>s.snapshots[q]),s.exam_definition)};
function peClean(value){
 let text=value==null?'未记录 / 未知':String(value);
 text=text.replace(/\b[A-Za-z]:[\\/][^\s\n<>]*/g,'[本机路径省略]').replace(/(?:https?:\/\/|\/api\/|app\/sources\/)[^\s<>]+/g,'[请从受控入口查看]');
 return text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}
function peFactText(a){return `核验方法：${peClean(a.method)}；核验范围：${peClean(a.verification_scope)}；过程核验：${peClean(a.process_review_status)}`}
async function peDownload(kind,includeAnswer,includeCurrent){
 if(!user())return requireUser(()=>peReportDialog(kind));const g=generation,target=learner;await freshCheck();if(!isCurrent(g)||learner!==target)return;
 const archive=await getArchive();if(!isCurrent(g)||learner!==target)return;
 const facts=piFacts(),counts=piCount(facts);let output='';
 if(kind==='wrong'){
  const rows=piWrongRows();output='# 我的错题集\n\n按本账号所有曾失分题目整理；原失分保留，复测和订正另记。原版本、核验方式未知时不推测。\n\n'+`共${rows.length}道曾失分题。\n\n`;
  for(let i=0;i<rows.length;i++){
   const m=rows[i],a=m.first.a,q=m.q;output+=`## ${i+1}. ${peClean(q.title||m.qid)}\n\n题号：${peClean(m.qid)}\n\n原题版本：${peClean(versionLabel(q))}\n\n来源：${peClean(piPaperLabel(a.paper||a.session))}；日期：${peClean(a.at)}\n\n原结果：${peClean(resultNames[viewResult(a.result)]||viewResult(a.result))}；得分：${peClean(a.earned)} / ${peClean(a.max)}\n\n${peFactText(a)}\n\n### 原题记录\n\n${peClean(q.statement)}\n\n`;
   if(q.options)output+='选项：\n\n'+(Array.isArray(q.options)?q.options:Object.entries(q.options).map(([key,value])=>key+' '+value)).map(x=>peClean(typeof x==='string'?x:JSON.stringify(x))).join('\n\n')+'\n\n';
   if(includeAnswer)output+='### 这次原始作答\n\n'+peClean(a.answer)+'\n\n';
   output+='### 原记录参考（可能是摘要）\n\n答案：'+peClean(q.answer)+'\n\n'+peClean(q.solution)+'\n\n';
   const original=dgArchiveAttempt(archive,a)?.raw_private_evidence;
   if(original)for(const [field,label] of [['observed','原记录观察'],['possible_reason','原可能原因（未确认）'],['next_check','原后续建议（非已完成）']])if(original[field])output+='### '+label+'\n\n'+peClean(original[field])+'\n\n';
   if(includeCurrent){const id=hrCurrentID(q);if(id){try{const current=await ensureQuestion(id);if(!isCurrent(g)||learner!==target)return;output+='### 当前完整参考（不冒充当时版本）\n\n'+peClean(current.id)+' · '+peClean(versionLabel(current))+'\n\n'+peClean(current.statement)+'\n\n答案：'+peClean(current.answer??current.reference_answer)+'\n\n'+peClean(current.solution)+'\n\n'}catch(err){if(!isCurrent(g)||learner!==target)return;output+='当前参考暂不可读；请从本账号题目入口重新查看。\n\n'}}}
   output+='配图与原卷：请从本账号受控题目/原卷入口查看；本报告不嵌入私人路径或访问令牌。\n\n';
  }
 }else{
  output='# 我的学习分析\n\n本账号记录汇总，不将自评或少量记录解释为掌握程度；原考试分数、原分析和新的练习分开保留。\n\n'+`累计：${counts.total}次作答，${counts.correct}正确，${counts.wrong}失分，${counts.unknown}待核；记录正确率${piRate(counts.rate)}。\n\n`;
  output+='## 我的原卷\n\n';
  for(const p of user().papers){const c=piCount(facts.filter(r=>r.a.paper===p.id));output+=`### ${peClean(p.title)}\n\n日期：${peClean(p.date)}；原始成绩：${peClean(p.earned)} / ${peClean(p.max)}；${c.correct}正确 / ${c.wrong}失分 / ${c.unknown}待核。\n\n`;
   for(const row of piAnalysisRows(p))for(const item of row.raw_private_evidence?.items||[])output+=`#### ${peClean(item.conclusion)}\n\n原依据：${peClean(item.evidence)}\n\n原分析与建议（非新增确认）：${peClean(item.analysis)}\n\n关联题号：${(item.question_ids||[]).map(peClean).join('、')}\n\n`;
  }
  output+='## 我的练习\n\n';for(const s of user().sessions){const c=piCount(iaPracticeRows(s));output+=`### ${peClean(s.title)}\n\n${s.ids.length}题；状态：${({draft:'未开始',active:'进行中',completed:'已完成'})[s.status]}。${s.status==='completed'?`本次记录：${c.correct}正确 / ${c.wrong}失分 / ${c.unknown}待核；自评与过程核验分开。`:'尚未完成，不据空答案生成错题或分数。'}\n\n`}
 }
 await freshCheck();if(!isCurrent(g)||learner!==target||!user())return;
 const url=URL.createObjectURL(new Blob([output],{type:'text/markdown;charset=utf-8'})),a=document.createElement('a');
 try{a.href=url;a.download=kind==='wrong'?'拾级-我的错题集.md':'拾级-我的学习分析.md';a.click()}finally{setTimeout(()=>URL.revokeObjectURL(url),1000)}toast('Markdown报告已下载，只包含当前账号记录。');
}
function peReportDialog(kind){
 if(!user())return requireUser(()=>peReportDialog(kind));
 modal(modalHead(kind==='wrong'?'导出我的错题集':'导出我的学习分析','下载为Markdown，原始记录保持不变。')+`<p>仅导出当前账号内容。配图和原卷通过本站受控入口查看，不嵌入私人路径或访问令牌。</p>${kind==='wrong'?'<label class="check-label"><input id="peIncludeAnswer" type="checkbox">附这次原始作答（默认不附）</label><label class="check-label"><input id="peIncludeCurrent" type="checkbox" checked>附当前完整参考，与旧版本明确分开</label>':''}<div class="modal-footer"><button type="button" class="button primary" data-pe-download="${kind}">下载Markdown</button>${btn('关闭','close')}</div><p class="cp-meta" id="peExportStatus" role="status"></p>`);
}
const peWrongPage=wrongs;
wrongs=function(){const content=peWrongPage();return user()?`<div class="pe-export-toolbar no-print"><button type="button" class="button small" data-pe-report="wrong">导出全部错题（Markdown）</button></div>`+content:content};
const peAnalysis=piAnalysisPage;
piAnalysisPage=function(id){const content=peAnalysis(id);return user()?`<div class="pe-export-toolbar no-print"><button type="button" class="button small" data-pe-report="analysis">导出学习分析（Markdown）</button></div>`+content:content};
const peCP=cpPage;
cpPage=function(){const content=peCP();return CP.ids.length?`<div class="pe-export-toolbar no-print"><button type="button" class="button small" data-pe-compose-print>打印当前空白试卷</button></div>`+content:content};
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-pe-print],[data-pe-report],[data-pe-download],[data-pe-compose-print]');if(!b)return;e.preventDefault();
 try{
  if(b.hasAttribute('data-pe-report'))return peReportDialog(b.dataset.peReport);
  if(b.hasAttribute('data-pe-download')){b.disabled=true;$('#peExportStatus').textContent='正在整理当前账号报告…';try{await peDownload(b.dataset.peDownload,!!$('#peIncludeAnswer')?.checked,!!$('#peIncludeCurrent')?.checked);if(b.isConnected)$('#peExportStatus').textContent='已完成下载。'}finally{if(b.isConnected)b.disabled=false}return}
  if(b.hasAttribute('data-pe-compose-print')){cpReadForm();const g=generation,epoch=cpEpoch,rows=[];for(const id of CP.ids){rows.push(CP.snapshots[id]||await ensureQuestion(id));if(!isCurrent(g)||epoch!==cpEpoch)return}return await peOpen(CP.title,rows,CP.options.autoExam?.definition)}
  const state=PE;if(!state||!isCurrent(state.g)||learner!==state.learner)return;if(user())await freshCheck();if(PE!==state||!isCurrent(state.g)||learner!==state.learner)return;const frame=$('#peFrame');if(frame?.contentWindow)frame.contentWindow.print();
 }catch(err){noticeError(err)}
});

/* User-selected old-format files produce blank definitions, never graded facts. */
let LFI=null;
const lfiClear=clearPrivate;
clearPrivate=function(){LFI=null;lfiClear()};
function lfiError(err){
 const s=err.message||String(err);
 if(/stale_revision|409|conflict/i.test(s))return '档案已变化，未覆盖现有记录。请关闭后刷新，再重新预检。';
 if(/version|canonical|snapshot|figure|structure|compatible/i.test(s))return '旧题版本、完整快照或配图无法与当前公共定义核实，本次未导入。已归档的旧草稿可使用“从旧版继续”；不会用当前题目冒充未知旧版。';
 return '未导入：'+s;
}
function lfiOpen(){
 if(!user())return requireUser(lfiOpen);if(saveState!=='idle'){toast('请先确认当前保存已完成，再导入。');return}
 const state={g:generation,learner,raw:null,preview:null,revision,token:0};LFI=state;
 modal(modalHead('导入旧版训练文件','先预检，确认后只新增空白草稿。')+`<p>支持旧版 version 1 的训练备份（JSON，最多2MB）。仅接收可核实的当前公共题定义；未知历史版本和自定义改题暂不通过此入口。</p><p>文件内旧作答保存在本账号的导入原件中，不自动变为新的作答或批改结果；已有记录不会被覆盖。</p><label class="field">选择旧版训练备份<input id="lfiFile" type="file" accept="application/json,.json"></label><div id="lfiPreview" role="status"></div><div class="modal-footer"><button type="button" class="button primary" data-lfi-commit disabled>先选择文件并预检</button>${btn('关闭','close')}</div>`);
 $('#lfiFile').onchange=async e=>{
  const file=e.target.files[0],box=$('#lfiPreview'),button=$('[data-lfi-commit]'),token=++state.token;
  const live=()=>LFI===state&&state.token===token&&isCurrent(state.g)&&learner===state.learner&&box.isConnected;
  state.raw=null;state.preview=null;button.disabled=true;if(!file)return;
  try{if(file.size>2000000)throw Error('文件超过2MB，请按卷拆分备份。');box.textContent='正在预检…';const raw=await file.text();if(!live())return;
   state.revision=revision;const value=await privateRequest('/api/v1/learners/'+encodeURIComponent(learner)+'/legacy-training-imports',{method:'POST',body:JSON.stringify({raw_json:raw,expected_revision:state.revision,commit:false})},'records:write');if(!live())return;
   state.raw=raw;state.preview=value;box.innerHTML=`<p>${value.already_imported?'同一文件已导入，重复确认不会重置草稿。':'可新增'+value.new_draft_count+'份空白草稿。'}</p><ul>${value.summary.map(s=>`<li>${esc(s.title)}：${s.question_count}题；${s.original_response_count}条旧作答仅保留在导入原件。</li>`).join('')}</ul>`;button.textContent=value.already_imported?'查看已导入结果':'确认导入空白草稿';button.disabled=false;
  }catch(err){if(live())box.textContent=lfiError(err)}finally{if(live())e.target.value=''}
 };
}
async function lfiCommit(button){
 const state=LFI;if(!state?.raw||!state.preview||!isCurrent(state.g)||learner!==state.learner)return;button.disabled=true;
 try{const value=await privateRequest('/api/v1/learners/'+encodeURIComponent(learner)+'/legacy-training-imports',{method:'POST',body:JSON.stringify({raw_json:state.raw,expected_revision:state.revision,commit:true})},'records:write');if(LFI!==state||!isCurrent(state.g)||learner!==state.learner)return;
  if(value.fingerprint!==state.preview.fingerprint)throw Error('导入文件指纹发生变化，未采用返回数据。');
  for(const id of value.added_sessions){const s=value.workspace.sessions.find(s=>s.id===id);if(s&&!user().sessions.some(x=>x.id===id))user().sessions.push(s)}
  revision=value.revision;mergeHistoricalQuestions();LFI=null;$('#modal').close();$('#modalBody').replaceChildren();go('learning/practice');await render();toast(value.already_imported?'原导入草稿已保留，没有重复创建。':'空白草稿已导入，旧作答未计入新记录。');
 }catch(err){if(LFI===state&&isCurrent(state.g)&&learner===state.learner){$('#lfiPreview').textContent=lfiError(err);button.disabled=false}}
}
async function lfiReceipts(){
 if(!user())return;const g=generation,target=learner,value=await privateRequest('/api/v1/learners/'+encodeURIComponent(learner)+'/legacy-training-imports');if(!isCurrent(g)||learner!==target)return;
 modal(modalHead('旧版文件导入记录','这里保存本人上传的原件，不作为已核验的旧作答。')+`<div>${value.imports.map(x=>`<section class="soft-note"><p>${x.summary.map(s=>esc(s.title)+' · '+s.question_count+'题').join('；')}</p><button class="button small" data-lfi-source="${x.fingerprint}">查看导入原件</button></section>`).join('')||'<p>尚未通过此入口导入旧版文件。</p>'}</div><div class="modal-footer">${btn('关闭','close')}</div>`);
}
const lfiLearning=uxLearning;
uxLearning=function(id){const content=lfiLearning(id);return user()?`<div class="pe-export-toolbar no-print"><button type="button" class="button small" data-lfi-open>导入旧版训练</button><button type="button" class="button small" data-lfi-receipts>查看导入记录</button></div>`+content:content};
document.addEventListener('click',async e=>{
 const button=e.target.closest('[data-lfi-open],[data-lfi-commit],[data-lfi-receipts],[data-lfi-source]');if(!button)return;e.preventDefault();
 try{if(button.hasAttribute('data-lfi-open'))return lfiOpen();if(button.hasAttribute('data-lfi-commit'))return await lfiCommit(button);if(button.hasAttribute('data-lfi-receipts'))return await lfiReceipts();
  const g=generation,target=learner,value=await privateRequest('/api/v1/learners/'+encodeURIComponent(learner)+'/legacy-training-imports/'+button.dataset.lfiSource);if(!isCurrent(g)||learner!==target)return;modal(modalHead('本人导入原件','用户上传内容，未推定原批改真实性或账号身份。')+`<pre class="raw-audit">${esc(JSON.stringify(value.source,null,2))}</pre><div class="modal-footer">${btn('关闭','close')}</div>`);
 }catch(err){noticeError(err)}
});

/* Candidate only: root wires social route and loads after learning-ux.js. */
'use strict';
const SH={data:null,error:'',ticket:0,shareTicket:0,key:''};
const shEscape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const shPath=()=>{const raw=location.hash.replace(/^#/,'').split('?');return {parts:raw[0].split('/').map(x=>{try{return decodeURIComponent(x)}catch{return x}}),params:new URLSearchParams(raw[1]||'')}};
const shPublic=path=>publicRequest(path);
const shPrivate=(path,body)=>privateRequest(path,body?{method:'POST',body:JSON.stringify({...body,idempotency_key:body.idempotency_key||'social:'+crypto.randomUUID()})}:{},body?'records:write':'records:read');
const shButton=(label,action,value='',disabled=false)=>`<button type="button" class="button small" data-sh-action="${action}" data-sh-value="${shEscape(value)}" ${disabled?'disabled':''}>${shEscape(label)}</button>`;
const shFeedbackType=v=>({feedback:'普通反馈',report:'举报'}[v]||'反馈');
const shFeedbackState=v=>({open:'待处理',resolved:'已处理',dismissed:'已关闭'}[v]||'状态未标注');
function shCard(p,headingLevel=2){
 const headingTag=headingLevel===3?'h3':'h2';
 const author=shEscape(p.author?.nickname||'匿名作者');
 const authorLabel=p.author?.slug?`<a data-share-nav href="#social/profile/${encodeURIComponent(p.author.slug)}">${author}</a>`:author;
 return `<article class="panel"><${headingTag}><a data-share-nav href="#social/paper/${encodeURIComponent(p.id)}?version=${encodeURIComponent(p.version_id)}">${shEscape(p.title)}</a></${headingTag}>${p.description?`<p>${shEscape(p.description)}</p>`:''}<small>${shEscape(p.grade)}年级 · ${p.question_count}题 · ${authorLabel}</small></article>`;
}

document.addEventListener('click',event=>{
 const link=event.target.closest('a[data-share-nav]');
 if(!link||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
 event.preventDefault();
 go(link.getAttribute('href').slice(1));
});

function shReadPublicPage(page=1){
 return shPublic('/api/v1/public/shared-papers?page='+page);
}

const shHome=home;
home=function(){return shHome()+'<section class="sh-home" aria-label="用户分享" data-home-shares hidden></section>'};

async function shShowHomeShares(){
 const section=$('[data-home-shares]');
 if(!section)return;
 // The homepage is usable while this optional section loads.
 try{
  const data=await shReadPublicPage();
  if(route()!=='home'||!section.isConnected||!data.items.length)return;
  section.innerHTML=`<div class="ux-featured-header"><h2>用户分享</h2><a data-share-nav href="#center/shared">查看全部</a></div><div class="sh-grid">${data.items.slice(0,3).map(p=>shCard(p,3)).join('')}</div>`;
  section.hidden=false;
 }catch{
  // A share-list failure must not block the rest of the homepage.
 }
}

let shCenterResult=null;
async function shLoadCenter(rawPage){
 const ticket=renderSerial, hash=location.hash, g=generation;
 const page=/^[1-9][0-9]{0,4}$|^100000$/.test(rawPage||'')?Number(rawPage):1;
 let result;
 try{
  let data=await shReadPublicPage(page);
  const last=Math.max(1,Math.ceil(data.total/data.page_size));
  if(page>last)data=await shReadPublicPage(last);
  result={data};
 }catch{result={error:true}}
 if(ticket===renderSerial&&g===generation&&hash===location.hash)shCenterResult=result;
}

function shCenterContent(){
 if(shCenterResult?.error)return `<section class="panel" role="alert"><p>用户分享暂时无法加载。</p>${shButton('重试','reload')}</section>`;
 const data=shCenterResult?.data;
 if(!data?.items.length)return '<section class="panel empty"><h2>暂时还没有公开分享的试卷</h2></section>';
 const pages=Math.ceil(data.total/data.page_size);
 const pageLink=(page,label)=>`<a class="button small" href="#center/shared${page>1?'/'+page:''}">${label}</a>`;
 const pagination=pages>1?`<nav class="ux-center-pagination" aria-label="用户分享分页">${data.page>1?pageLink(data.page-1,'上一页'):''}<span>第 ${data.page} / ${pages} 页</span>${data.page<pages?pageLink(data.page+1,'下一页'):''}</nav>`:'';
 return `<div class="sh-grid">${data.items.map(p=>shCard(p)).join('')}</div>`+pagination;
}
async function shLoad(){const {parts,params}=shPath(),kind=parts[1]||'community',id=parts[2],g=generation,t=++SH.ticket,key=location.hash;SH.key=key;SH.error='';let data;
 try{
  if(kind==='paper'){if(!id||!params.get('version'))throw Error('缺少明确作品版本，请从目录打开。');const token=params.get('token');data=await(user()?shPrivate:shPublic)('/api/v1/'+(user()?'':'public/')+'shared-papers/'+encodeURIComponent(id)+'/versions/'+encodeURIComponent(params.get('version'))+(token?'?token='+encodeURIComponent(token):''));}
  else if(kind==='profile')data=await shPublic('/api/v1/public/profiles/'+encodeURIComponent(id||''));
  else if(!user())data={login_required:true};
  else if(kind==='settings')data=await shPrivate('/api/v1/me/profile');
  else if(kind==='relations'){const [favorites,follows,blocks,feedback]=await Promise.all(['favorites','follows','blocks','feedback'].map(k=>shPrivate('/api/v1/me/'+k)));data={favorites,follows,blocks,feedback};}
  else if(kind==='notifications')data=await shPrivate('/api/v1/me/notifications');
  else if(kind==='moderation')data=await shPrivate('/api/v1/social/moderation');
  else throw Error('页面不存在');
  if(g!==generation||t!==SH.ticket||key!==location.hash)return;SH.data=data;
 }catch(e){if(g===generation&&t===SH.ticket){SH.data=null;SH.error=/not_found|404|403|owner_required/.test(e.message||'')?'这份分享暂未开放，或已被撤回、暂停。':e.message||'加载失败';}}
}
function socialPage(){const {parts}=shPath(),kind=parts[1],d=SH.data;const top=`<div class="sh-nav"><a href="#center/shared">浏览用户分享</a>${user()?'<a href="#social/settings">公开主页与隐私</a><a href="#social/notifications">通知</a><a href="#social/relations">收藏、关注与反馈</a>':''}</div>`;
 if(SH.error)return top+`<section class="panel" role="alert">${shEscape(SH.error)}${shButton('重试','reload')}</section>`;
 if(!d)return top+'<p role="status">正在加载…</p>';
 if(d.login_required)return top+'<section class="panel">这部分仅属于本人，请先登录。'+shButton('登录','login')+'</section>';
 if(kind==='paper'){const v=d.definition;return top+heading('BLANK PAPER',shEscape(v.title),'固定题目版本 · '+v.ids.length+'题')+`<section class="panel"><p>${shEscape(v.description)}</p><p>作者：${d.author?.slug?`<a href="#social/profile/${encodeURIComponent(d.author.slug)}">${shEscape(d.author.nickname)}</a>`:shEscape(d.author?.nickname||'匿名作者')}</p><p>${shEscape(v.grade)}年级${v.estimated_minutes?' · 作者估计'+v.estimated_minutes+'分钟':''}</p><p>开始会另建自己的学习记录，不改作者的卷子。${d.allow_copy?'允许复制并编辑。':'作者未允许复制编辑。'}</p><div class="sh-nav">${shButton('开始自己的练习','start',d.id)}${shButton('复制并编辑','copy',d.id,!d.allow_copy)}${shButton('收藏','favorite',d.id)}${shButton('反馈','feedback',d.id)}${shButton('举报','report',d.id)}</div></section>${v.questions.map((q,i)=>`<article class="panel sh-question"><h2>第${i+1}题 · ${shEscape(N[q.node]?.name||'数学题')}</h2>${q.source_label?`<p class="cp-meta">出处：${shEscape(q.source_label)}</p>`:''}<div class="rich-math">${bankMathText(q.statement||'')}${renderOptions(q.options)}</div>${shFigures(q,'question_figure_candidate')}<details data-sh-reference="${shEscape(q.id)}"><summary>核对标准答案与解法</summary><div data-sh-reference-body>展开后加载本题参考。</div></details></article>`).join('')}<p class="revision-note">本页只载题干，展开后单独读取已冻结版本的本题答案与解法。</p>`;}
 if(kind==='settings')return top+heading('PUBLIC PROFILE','公开主页与隐私','默认关闭；公开昵称与简介独立填写，不从私人姓名或登录名复制。')+`<form id="shProfile" class="panel"><label class="field">主页短名<input name="slug" pattern="[a-z0-9][a-z0-9_-]{2,39}" value="${shEscape(d.slug||'')}"></label><label class="field">公开昵称<input name="nickname" maxlength="80" value="${shEscape(d.nickname||'')}"></label><label class="field">公开简介<textarea name="bio" maxlength="1000">${shEscape(d.bio||'')}</textarea></label><label><input type="checkbox" name="publications_paused" ${d.publications_paused?'checked':''}>暂停本人全部公开与链接分享（旧版本同样关闭）</label><label><input type="checkbox" name="enabled" ${d.enabled?'checked':''}>开启公开主页（仅展示公开作品）</label><button class="button primary">保存</button>${d.slug?`<a href="#social/profile/${encodeURIComponent(d.slug)}">以访客视角查看（公共接口）</a>`:''}</form><section class="panel"><p>关注只通知新公开作品，不发送学习行为。无评论、私信或小组。</p>${shButton(d.publications_paused?'恢复我的全部分享':'暂停我的全部分享','pause-own',String(!d.publications_paused))}</section>`;
 if(kind==='profile')return top+heading('PUBLIC PROFILE',shEscape(d.nickname),shEscape(d.bio))+`<div class="sh-nav">${shButton('关注新公开作品','follow',d.slug)}${shButton('拉黑','block',d.slug)}</div>`+d.works.map(p=>shCard(p)).join('');
 if(kind==='relations')return top+heading('MY RELATIONS','收藏、关注与反馈','仅本人可读。撤回作品不再开放，关系解除不影响历史学习副本。')+`<section class="panel"><h2>收藏</h2>${d.favorites.items.map(p=>`<p>${p.available?`<a href="#social/paper/${encodeURIComponent(p.id)}?version=${encodeURIComponent(p.version_id)}${p.link_token?'&token='+encodeURIComponent(p.link_token):''}">打开收藏作品</a>`:'已撤回或暂不可访问'} ${shButton('取消收藏','remove-favorite',p.id)}</p>`).join('')}</section><section class="panel"><h2>关注</h2>${d.follows.targets.map(p=>`<p>${shEscape(p.nickname)} ${shButton('取消关注','unfollow',p.slug)}</p>`).join('')}<h2>拉黑</h2>${d.blocks.targets.map(p=>`<p>${shEscape(p.nickname)} ${shButton('解除拉黑','unblock',p.slug)}</p>`).join('')}</section><section class="panel"><h2>我提交的反馈与举报</h2>${d.feedback.sent.map(f=>`<p>${shEscape(shFeedbackType(f.kind))} · ${shEscape(f.text)} · ${shEscape(shFeedbackState(f.status))}</p>`).join('')}<h2>我收到的普通反馈</h2>${d.feedback.received.map(f=>`<p>${shEscape(f.text)} · ${shEscape(shFeedbackState(f.status))}</p>`).join('')}</section>`;
 if(kind==='notifications')return top+heading('NOTIFICATIONS','我的通知','仅本人可读，不含他人的学习行为。')+d.items.map(n=>{let p;try{p=JSON.parse(n.payload)}catch{p={}}return `<article class="panel"><p>${shEscape(p.title||'新公开作品')}</p><small>${n.read?'已读':'未读'}</small>${shButton('标记已读','read',n.id)}</article>`}).join('');
 if(kind==='moderation')return top+heading('MODERATION','分享处置','仅主账号管理员可用。')+shButton(d.publications_paused?'恢复全局分享':'暂停全局分享','global-pause')+d.feedback.map(f=>`<article class="panel"><p>${shEscape(shFeedbackType(f.kind))} · ${shEscape(f.text)}</p><small>${shEscape(shFeedbackState(f.status))}</small>${shButton('已处理','resolve',f.id)}</article>`).join('');
 return top+'<p>页面不存在。</p>';
}
function shFigures(q,purpose){const {parts,params}=shPath();return(q.figure_refs||[]).filter(r=>r.purpose===purpose).filter((r,i,refs)=>refs.findIndex(x=>x.asset_id===r.asset_id)===i).map(r=>{const url='/api/v1/'+(user()?'':'public/')+'shared-papers/'+encodeURIComponent(parts[2])+'/versions/'+encodeURIComponent(params.get('version'))+'/assets/'+encodeURIComponent(r.asset_id)+(params.get('token')?'?token='+encodeURIComponent(params.get('token')):'');return `<figure class="question-figure"><img loading="lazy" src="${shEscape(url)}" alt="必要配图"></figure>`}).join('');}
function shShareLabel(publication){
 return {link:'仅链接可见',public:'公开',private:'已关闭分享'}[publication.visibility]||'仅自己可见';
}
function shComposerShareControl(row){
 const publications=row.publications||[];
 if(publications.length){
  const current=publications.find(p=>p.visibility==='public')||publications.find(p=>p.visibility==='link')||publications[0];
  return '<span class="pill gray">'+shEscape(shShareLabel(current))+'</span> '+shButton('管理分享','publish-modal',row.session_id);
 }
 if(row.can_share)return shButton('开启分享','publish-modal',row.session_id);
 return row.share_reason?'<small class="cp-meta">'+shEscape(row.share_reason)+'</small>':'';
}
function configuredShareBase(){
 if(location.protocol!=='https:')return location.origin+location.pathname;
 const origin=document.querySelector('meta[name="shiji-public-origin"]')?.content;
 if(origin!==location.origin)throw Error('站点的 HTTPS 地址尚未配置，无法生成链接。');
 return origin+'/app/';
}
function shShareHref(publication){
 const query=new URLSearchParams({version:publication.version_id});
 if(publication.visibility==='link')query.set('token',publication.link_token);
 return configuredShareBase()+'#social/paper/'+encodeURIComponent(publication.id)+'?'+query;
}
function shSharePublishForm(row,publication){
 const title=publication?.title||row.title||'';
 const session=user()?.sessions.find(s=>s.id===row.session_id);
 const grades=[...new Set(Object.values(session?.snapshots||{}).map(s=>Number(uxGrade(s))).filter(g=>[6,7,8,9].includes(g)))];
 const grade=Number(publication?.grade||row.grade||(grades.length===1?grades[0]:''));
 const duration=publication?.estimated_minutes||row.estimated_minutes||'';
 return '<form data-sh-publish'+(publication?' data-sh-existing="'+shEscape(publication.id)+'"':'')+'>'
  +'<label class="field">分享标题<input name="title" required maxlength="100" value="'+shEscape(title.slice(0,100))+'"></label>'
  +'<label class="field">说明（可选）<textarea name="description" maxlength="3000">'+shEscape(publication?.description||'')+'</textarea></label>'
  +'<label class="field">年级<select name="grade" required><option value="">请选择</option>'+[6,7,8,9].map(g=>'<option value="'+g+'"'+(g===grade?' selected':'')+'>'+g+'年级</option>').join('')+'</select></label>'
  +'<label class="field">建议用时（可选）<input name="minutes" type="number" min="1" max="300" value="'+shEscape(duration)+'"></label>'
  +'<label class="field">可见范围<select name="visibility"><option value="link"'+(publication?.visibility==='public'?'':' selected')+'>仅链接可见</option>'
  +'<option value="public"'+(publication?.visibility==='public'?' selected':'')+'>公开</option></select></label>'
  +'<label class="check-label"><input name="allow_copy" type="checkbox"'+(publication?.allow_copy?' checked':'')+'>允许复制后再编辑</label>'
  +'<p class="cp-meta">公开卷会进入系统试卷的用户分享。仅链接可见时，只有拿到链接的人能打开。</p>'
  +'<button class="button primary" type="submit">'+(publication?'发布当前题目版本':'开启分享')+'</button></form>';
}
function shShareCard(row,publication){
 const viewable=publication.available!==false&&publication.visibility!=='private';
 const href=viewable?shShareHref(publication):'';
 const allowedVisibility=row.library_state==='trashed'?['private']:['private','link','public'];
 return '<section class="panel sh-manage-card"><h3>'+shEscape(publication.title)+'</h3><p>'+shEscape(shShareLabel(publication))
  +(publication.available===false?' · 题目或配图暂不可用':'')+'</p>'
  +(href?'<label class="field">分享链接<input data-sh-link readonly value="'+shEscape(href)+'"></label><div class="sh-nav">'
   +'<button type="button" class="button small" data-sh-copy-link>复制链接</button>'
   +'<a class="button small" href="'+shEscape(href)+'" target="_blank" rel="noopener">预览分享页</a></div>':'')
  +'<form data-sh-policy="'+shEscape(publication.id)+'"><label class="field">可见范围<select name="visibility">'
  +allowedVisibility.map(v=>'<option value="'+v+'"'+(publication.visibility===v?' selected':'')+'>'
   +({private:'仅自己可见',link:'仅链接可见',public:'公开'}[v])+'</option>').join('')
  +'</select></label><label class="check-label"><input name="allow_copy" type="checkbox"'+(publication.allow_copy?' checked':'')+'>允许复制后再编辑</label>'
  +'<div class="modal-footer"><button class="button" type="submit" data-share-intent="save">保存分享设置</button>'
  +(publication.visibility!=='private'?'<button class="button" type="submit" data-share-intent="withdraw">撤回分享</button>':'')+'</div></form>'
  +(row.can_share?'<details><summary>用当前卷发布新版本</summary>'+shSharePublishForm(row,publication)+'</details>':'')
  +'</section>';
}
async function shShare(sessionID){
 if(!user())return requireUser(()=>shShare(sessionID));
 const g=generation,target=learner,hash=location.hash,ticket=++SH.shareTicket;
 const stillHere=()=>g===generation&&learner===target&&hash===location.hash&&ticket===SH.shareTicket;
 try{
  const data=await shPrivate('/api/v1/learners/'+encodeURIComponent(target)+'/composer-library');
  if(!stillHere())return;
  const row=data.items.find(s=>s.session_id===sessionID);
  if(!row)throw Error('这份卷子暂不可管理。');
  const publications=row.publications||[];
  const heading=publications.length?'管理分享':'开启分享';
  const warning=row.can_share?'':('<p class="cp-meta">'+shEscape(row.share_reason||'当前题目不符合分享条件。')+'</p>');
  const content=modalHead(heading,'分享空白卷。个人作答、成绩和校内原卷保留在账号内。')
   +'<div data-sh-manager>'+warning
   +(publications.length?publications.map(p=>shShareCard(row,p)).join(''):(row.can_share?shSharePublishForm(row):''))
   +'<p data-sh-feedback role="status"></p></div>';
  const dialog=$('#modal');
  if(dialog.open)$('#modalBody').innerHTML=content;else modal(content);
  const manager=$('[data-sh-manager]'),feedback=manager.querySelector('[data-sh-feedback]');
  manager.addEventListener('click',async e=>{
   const button=e.target.closest('[data-sh-copy-link]');
   if(!button)return;
   const input=button.closest('.sh-manage-card').querySelector('[data-sh-link]');
   try{await navigator.clipboard.writeText(input.value);if(stillHere())feedback.textContent='分享链接已复制。'}
   catch{input.focus();input.select();feedback.textContent='链接已选中，可以复制。'}
  });
  let saving=false;
  manager.addEventListener('submit',async e=>{
   const form=e.target;
   if(!form.matches('[data-sh-publish],[data-sh-policy]'))return;
   e.preventDefault();
   if(saving||!stillHere())return;
   const fields=new FormData(form),withdraw=e.submitter?.dataset.shareIntent==='withdraw';
   const publication=publications.find(p=>p.id===(form.dataset.shExisting||form.dataset.shPolicy));
   const visibility=withdraw?'private':fields.get('visibility');
   let path,body;
   if(form.hasAttribute('data-sh-policy')){
    if(!publication)return;
    path='/api/v1/shared-papers/'+encodeURIComponent(publication.id)+'/policy';
    body={visibility,allow_copy:withdraw?publication.allow_copy:fields.has('allow_copy'),expected_revision:publication.revision};
   }else{
    const metadata={title:String(fields.get('title')||'').trim(),description:String(fields.get('description')||''),
     grade:Number(fields.get('grade')),visibility,allow_copy:fields.has('allow_copy')};
    if(!metadata.title){feedback.textContent='请输入分享标题。';return;}
    if(fields.get('minutes'))metadata.estimated_minutes=Number(fields.get('minutes'));
    path='/api/v1/learners/'+encodeURIComponent(target)+'/publications';
    body={session_id:sessionID,metadata,...(publication?{publication_id:publication.id,expected_revision:publication.revision}:{})};
   }
   const signature=JSON.stringify(body);
   if(form.dataset.bodySignature!==signature){form.dataset.bodySignature=signature;form.dataset.requestKey='social:'+crypto.randomUUID();}
   saving=true;
   feedback.textContent='正在保存…';
   const buttons=[...manager.querySelectorAll('button')].filter(button=>!button.disabled);
   buttons.forEach(button=>button.disabled=true);
   try{
    await shPrivate(path,{...body,idempotency_key:form.dataset.requestKey});
    if(!stillHere())return;
    toast(withdraw?'已撤回分享。':(form.hasAttribute('data-sh-policy')?'分享设置已保存。':'空白卷已分享。'));
    await render();
    if(stillHere()&&dialog.open&&manager.isConnected)await shShare(sessionID);
   }catch(error){
    if(stillHere()&&manager.isConnected)feedback.textContent=error.status===409?'分享状态已变化。关闭后重新打开即可查看最新状态。':(error.message||'分享更新失败，请重试。');
   }finally{
    saving=false;
    if(manager.isConnected)buttons.forEach(button=>button.disabled=false);
   }
  });
 }catch(error){
  if(stillHere())noticeError(error);
 }
}
document.addEventListener('click',event=>{
 const control=event.target.closest('[data-sh-action="publish-modal"]');
 if(!control||event.defaultPrevented)return;
 event.preventDefault();
 void shShare(control.dataset.shValue);
});
async function shMutation(action,value,element){const g=generation,target=learner,oldKey=location.hash;const current=()=>g===generation&&learner===target;const d=SH.data,{params}=shPath();if(!user()){const resumeHash=location.hash;requireUser(async()=>{location.hash=resumeHash;await shLoad();await shMutation(action,value,null)});return}const requestKey=element?.dataset.shKey||(element?(element.dataset.shKey='social:'+crypto.randomUUID()):'social:'+crypto.randomUUID());const send=(p,b)=>shPrivate(p,{...b,idempotency_key:requestKey});if(element)element.disabled=true;
 try{
  if(action==='start'||action==='copy'){
   const selected=params.get('version'),token=params.get('token');if(!selected)throw Error('请选择明确的分享版本。');if(saveState!=='idle')throw Error('请先等待个人记录保存完成，再开始新的卷子。');
   const query=token?'?token='+encodeURIComponent(token):'';
   const chosen=await shPrivate('/api/v1/shared-papers/'+encodeURIComponent(value)+'/versions/'+encodeURIComponent(selected)+query);
   if(!current()||location.hash!==oldKey)return;if(chosen.id!==value||chosen.definition?.version_id!==selected)throw Error('分享版本无法确认，请重新打开原链接。');
   const w=await shPrivate('/api/v1/learners/'+encodeURIComponent(target)+'/workspace');if(!current()||location.hash!==oldKey)return;
   const out=await send('/api/v1/shared-papers/'+encodeURIComponent(value)+'/'+action+query,{learner_id:target,version_id:chosen.definition.version_id,expected_revision:w.revision});
   if(!current()||location.hash!==oldKey)return;if(!await hydrateWorkspace(target,g,oldKey))return;
   if(action==='start')await startRun(out.session_id);else go('study/practice/'+out.session_id);return;
  }
  if(action==='favorite')await send('/api/v1/me/favorites'+(params.get('token')?'?token='+encodeURIComponent(params.get('token')):''),{target:value,enabled:true});
  if(action==='follow'||action==='block')await send('/api/v1/me/'+(action==='follow'?'follows':'blocks'),{target:value,enabled:true});
  if(action==='read')await send('/api/v1/me/notifications',{notification_id:value});
  if(action==='feedback'||action==='report'){const text=prompt(action==='report'?'举报原因（作者不会看到举报者身份）':'给作者的普通反馈');if(text===null)return;if(!text.trim()||text.length>2000)throw Error('请输入1—2000字。');await send('/api/v1/me/feedback',{publication_id:value,kind:action==='report'?'report':'feedback',text});}
  if(action==='pause-own'){const profile=await shPrivate('/api/v1/me/profile');if(!current())return;await send('/api/v1/me/profile',{slug:profile.slug||'',nickname:profile.nickname||'',bio:profile.bio||'',enabled:!!profile.enabled,publications_paused:value==='true',expected_revision:profile.revision||0});}
  if(action==='remove-favorite'||action==='unfollow'||action==='unblock'){await send('/api/v1/me/'+({ 'remove-favorite':'favorites',unfollow:'follows',unblock:'blocks'}[action]),{target:value,enabled:false});}
  if(action==='global-pause')await send('/api/v1/social/moderation',{operation:'pause',paused:!d.publications_paused});
  if(action==='resolve'){const f=d.feedback.find(f=>f.id===value);await send('/api/v1/social/moderation',{operation:'feedback',feedback_id:value,status:'resolved',expected_revision:f.revision});}
  if(current()&&oldKey===location.hash){toast('操作已保存。');await render();}
 }catch(e){if(current())noticeError(e)}finally{if(current()&&element?.isConnected)element.disabled=false;}
}
async function hydrateWorkspace(target=learner,g=generation,expectedHash=location.hash){const v=await shPrivate('/api/v1/learners/'+encodeURIComponent(target)+'/workspace');if(g!==generation||target!==learner||expectedHash!==location.hash)return false;db.users[db.current]=v.workspace;revision=v.revision;mergeHistoricalQuestions();return true;}
const shBasePrepare=window.ShijiUX.prepare,shBaseAfter=window.ShijiUX.afterRender;
window.ShijiUX.prepare=async function(page,...rest){await shBasePrepare?.call(this,page,...rest);if(page==='social')await shLoad();else if(page==='center'&&rest[0]==='shared')await shLoadCenter(rest[1]);};
window.ShijiUX.afterRender=function(...args){shBaseAfter?.apply(this,args);if(args[0]==='home')void shShowHomeShares();document.querySelectorAll('[data-sh-reference]').forEach(el=>el.ontoggle=async()=>{if(!el.open||el.dataset.loaded)return;const g=generation,key=location.hash,{parts,params}=shPath();try{const url='/api/v1/'+(user()?'':'public/')+'shared-papers/'+encodeURIComponent(parts[2])+'/versions/'+encodeURIComponent(params.get('version'))+'?view=reference&qid='+encodeURIComponent(el.dataset.shReference)+(params.get('token')?'&token='+encodeURIComponent(params.get('token')):'');const data=await(user()?shPrivate:shPublic)(url);if(g!==generation||key!==location.hash||!el.isConnected)return;const q=data.question;el.querySelector('[data-sh-reference-body]').innerHTML='<p>'+bankMathText(q.answer||q.reference_answer||'未提供')+'</p>'+bankMathText(q.solution||'未提供完整解法')+shFigures(q,'solution_figure_candidate');el.dataset.loaded='1'}catch(e){if(g===generation&&el.isConnected)el.querySelector('[data-sh-reference-body]').textContent='加载失败，请收起后重试。'}});document.querySelectorAll('[data-sh-action]:not([data-sh-action="publish-modal"])').forEach(el=>el.onclick=()=>{const a=el.dataset.shAction;if(a==='reload')return render();if(a==='login')return openAccounts();return shMutation(a,el.dataset.shValue,el)});const profile=document.querySelector('#shProfile');if(profile)profile.onsubmit=async e=>{e.preventDefault();const g=generation,f=new FormData(profile);try{await shPrivate('/api/v1/me/profile',{slug:f.get('slug'),nickname:f.get('nickname'),bio:f.get('bio'),enabled:f.has('enabled'),publications_paused:f.has('publications_paused'),expected_revision:SH.data.revision||0});if(g===generation)await render()}catch(e){if(g===generation)noticeError(e)}};};
const shClear=clearPrivate;clearPrivate=function(...args){SH.ticket++;SH.shareTicket++;SH.data=null;SH.error='';SH.key='';shCenterResult=null;return shClear(...args);};
const shSettings=settings;settings=function(...args){return shSettings(...args)+(user()?`<section class="panel"><h2>分享与公开隐私</h2><div class="sh-nav"><a href="#social/settings">公开主页与隐私</a><a href="#social/notifications">本人通知</a>${ctx?.account?.protected_primary?'<a href="#social/moderation">分享与举报处置</a>':''}</div></section>`:'');};

// Social breadcrumb describes the actual public/private surface.
const shBreadcrumbShell=renderShell;
renderShell=function(...args){shBreadcrumbShell(...args);if(!route().startsWith('social/'))return;const kind=route().split('/')[1],label={paper:'分享的试卷',profile:'公开主页',settings:'公开主页与隐私',notifications:'本人通知',relations:'收藏、关注与反馈',moderation:'分享处置'}[kind]||'分享',title=$('#topbar .breadcrumb b'),badge=$('#topbar .breadcrumb .pill'),shared=['paper','profile'].includes(kind);if(title)title.textContent=label;if(badge){badge.textContent=shared?'公共内容':'个人空间';badge.className='pill '+(shared?'green':'orange')}};

void bootstrap();

// Exam-first entry: public template summaries, followed by the existing private composer.
let EC={grade:'6',term:'第一学期',scene:'midterm',key:'',data:null,error:'',busy:false,ticket:0};
const ecScenes={month1:'第一个月月考',midterm:'期中考试',month3:'第三个月月考',final:'期末考试',weekly:'周周练'};
function ecKey(){return [generation,learner||'public',EC.grade,EC.term,EC.scene].join('|')}
function ecLabel(){return EC.grade+'年级'+(EC.term==='第一学期'?'上学期':'下学期')+' · '+ecScenes[EC.scene]}
function ecButton(label,action,id='',cls=''){return `<button type="button" class="button ${cls}" data-ec="${action}" data-value="${esc(id)}" ${EC.busy?'disabled':''}>${label}</button>`}
const ecClear=clearPrivate;
clearPrivate=function(...args){EC={grade:'6',term:'第一学期',scene:'midterm',key:'',data:null,error:'',busy:false,ticket:EC.ticket+1};return ecClear(...args)};
const ecPrepare=window.ShijiUX.prepare;
window.ShijiUX.prepare=async function(page,...args){
 await ecPrepare(page,...args);if(page!=='compose'||route()!=='compose/new'||CP.mode!=='exam')return;
 const key=ecKey();if(EC.key===key&&EC.data)return;
 const g=generation,target=learner,ticket=++EC.ticket;
 const query=new URLSearchParams({area:'system',grade:EC.grade,term:EC.term,scene:EC.scene,limit:'24'});
 EC.error='';
 try{const value=ctx?await privateRequest('/api/v1/learning/paper-catalog?'+query):await publicRequest('/api/v1/public/paper-catalog?'+query);if(!isCurrent(g)||learner!==target||ticket!==EC.ticket||ecKey()!==key||route()!=='compose/new'||CP.mode!=='exam')return;EC.data=value;EC.key=key}
 catch(err){if(isCurrent(g)&&ticket===EC.ticket&&ecKey()===key){EC.data=null;EC.error='卷子目录暂未载入，请重试。'}}
};
function ecModes(){return `<div class="ec-modes" role="group" aria-label="组卷方式">${Object.entries(cpModes).map(([k,v])=>`<button type="button" class="button ${CP.mode===k?'primary':''}" data-cp="mode" data-value="${k}" aria-pressed="${CP.mode===k}" ${CP.busy||CP.pending?'disabled':''}>${v}</button>`).join('')}</div>`}
function ecTemplate(p){return `<article class="ec-template"><div class="inline"><span class="pill">已有系统卷</span><span class="pill gray">${esc(p.grade)}年级 · ${esc(p.term)}</span></div><h3>${esc(p.title)}</h3><p class="ec-template-meta">${p.question_count}题${p.total_points?' · 原模板'+p.total_points+'分':''}${p.estimated_minutes?' · 建议'+p.estimated_minutes+'分钟':''}</p><div class="ec-scope-note"><strong>先确认考试范围</strong><p>${esc(p.scope_note||p.description||'请先预览题目确认是否符合已学范围。')}</p></div><p class="ec-next-copy">载入后可增删题目、调整题序，再保存或打印。</p>${ecButton(p.available?'用这份卷子开始组卷':'当前有题目暂不可用','load',p.id,'primary')}</article>`}
function ecPage(){
 const papers=EC.data?.papers||[];
 return heading('PAPER BUILDER / 自主组卷','你想组一份什么卷子？','先说考试目标，再确认范围和题目；也可以按专题、错题或题库手选。')+
 ecModes()+`<section class="panel ec-target"><h2>按考试组卷</h2><div class="ec-selectors"><label class="field">年级<select id="ecGrade" ${EC.busy?'disabled':''}>${[6,7,8,9].map(g=>`<option value="${g}" ${EC.grade==g?'selected':''}>${g}年级</option>`).join('')}</select></label><label class="field">学期<select id="ecTerm" ${EC.busy?'disabled':''}>${[['第一学期','上学期'],['第二学期','下学期']].map(([v,t])=>`<option value="${v}" ${EC.term===v?'selected':''}>${t}</option>`).join('')}</select></label><label class="field">考试阶段<select id="ecScene" ${EC.busy?'disabled':''}>${Object.entries(ecScenes).map(([v,t])=>`<option value="${v}" ${EC.scene===v?'selected':''}>${t}</option>`).join('')}</select></label></div><p class="ec-target-summary"><strong>${esc(ecLabel())}</strong><span>确认已有卷的课程范围，再载入修改。</span></p></section>`+
 (CP.ids.length?`<div class="ec-held"><span>已选的${CP.ids.length}道题仍然保留。</span>${ecButton('返回编辑当前题单','resume')}</div>`:'')+
 (EC.error?`<section class="panel" role="alert"><p>${esc(EC.error)}</p>${ecButton('重试载入目录','retry')}</section>`:!EC.data?'<section class="panel" role="status">正在读取此范围的卷子…</section>':papers.length?`<section class="ec-matches"><div class="panel-head"><h2>可作为起点的卷子</h2><span class="meta">${papers.length}份匹配</span></div><div class="ec-template-grid">${papers.map(ecTemplate).join('')}</div></section>`:`<section class="panel ec-empty"><h2>这个范围暂时没有现成卷</h2><p>可调整年级、学期或阶段，或改用“按年级自选”确认已学知识点后选题。</p><button type="button" class="button" data-cp="mode" data-value="grade">按已学范围自行选题</button></section>`)+
 `<section class="ec-how"><h2>组好以后怎么用？</h2><ol><li><strong>确认范围</strong><span>同年级的教学进度也可能不同。</span></li><li><strong>预览与调整</strong><span>保留完整题干，增删并调整题序。</span></li><li><strong>保存或打印</strong><span>浏览和选题无需登录，保存到本人档案时登录。</span></li></ol></section>`;
}
const ecComposerPage=cpPage;
const ecReadForm=cpReadForm;
cpReadForm=function(...args){if(!$('#cpScopeForm'))return;return ecReadForm(...args)};
cpPage=function(...args){
 if(CP.mode==='exam')return ecPage();
 const html=ecComposerPage(...args),origin=CP.options.examTarget;
 if(!origin)return html;
 const exact=JSON.stringify(CP.ids)===JSON.stringify(origin.ids);
 const banner=`<section class="panel ec-origin"><div><strong>${esc(origin.label)}</strong><p>起点：${esc(origin.title)}</p><small>${exact?'原模板题单未改，共'+CP.ids.length+'题'+(origin.total_points?'；模板分值'+origin.total_points+'分':''):'当前'+CP.ids.length+'题；题单已调整，原模板总分不再代表本卷分值。'}${origin.minutes?' · 原模板建议'+origin.minutes+'分钟':''}</small></div>${ecButton('重新选择考试目标','target')}</section>`;
 return banner+html;
};
const ecAfter=window.ShijiUX.afterRender;
window.ShijiUX.afterRender=function(page,...args){ecAfter?.(page,...args);if(page!=='compose'||route()!=='compose/new'||CP.mode!=='exam')return;
 for(const [id,key] of [['ecGrade','grade'],['ecTerm','term'],['ecScene','scene']]){const input=$('#'+id);if(input)input.onchange=async()=>{if(EC.busy||CP.busy||CP.pending)return;EC[key]=input.value;EC.data=null;EC.key='';EC.ticket++;await render()}}
};
async function ecLoad(id,confirmed=false){
 if(EC.busy||CP.busy||CP.pending)return;
 const summary=EC.data?.papers.find(p=>p.id===id);if(!summary?.available){toast('当前卷子不可用，请调整条件。');return}
 if(CP.ids.length&&!confirmed){modal(modalHead('用新卷替换当前未保存题单？','这只替换当前编辑区，不改变已保存的卷子和作答。')+`<div class="modal-footer">${btn('保留当前题单','close')}${ecButton('替换并载入','confirm',id,'primary')}</div>`);return}
 const g=generation,target=learner,epoch=cpEpoch,key=ecKey(),ticket=++EC.ticket,label=ecLabel();EC.busy=true;
 document.querySelectorAll('[data-ec],#ecGrade,#ecTerm,#ecScene,[data-cp="mode"]').forEach(el=>el.disabled=true);
 try{const p=await pcDetail(id,summary.version_id);if(!isCurrent(g)||target!==learner||epoch!==cpEpoch||ticket!==EC.ticket||ecKey()!==key||route()!=='compose/new'||CP.mode!=='exam')return;
  if(!p.available)throw Error('当前卷子暂不可用。');
  const origin={label,title:p.title,ids:[...p.ids],total_points:p.total_points||null,minutes:p.estimated_minutes||null};
  cpLoad(p.ids,p.title,{preset:p.id,examTarget:origin,plan:{target_minutes:p.estimated_minutes||null,goal:(p.scope_note||'').slice(0,160)}});CP.kind='exam';
  CP.reason='以已有系统卷为起点：'+(p.scope_note||p.description||'请确认已学范围。')+' 下面可逐题预览与调整；参考解答按需展开。';await render();
 }catch(err){if(isCurrent(g)&&ticket===EC.ticket){if(err.status===409){EC.key='';EC.data=null}EC.error=err.status===409?'模板已更新，请重新选择。':err.message;toast(EC.error)}}
 finally{if(isCurrent(g)&&ticket===EC.ticket){EC.busy=false;await render()}}
}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-ec]');if(!b)return;e.preventDefault();if(CP.busy||CP.pending||EC.busy)return;
 const a=b.dataset.ec;
 if(a==='load'||a==='confirm')return ecLoad(b.dataset.value,a==='confirm');
 if(a==='target'){try{cpReadForm()}catch(err){toast(err.message);return}CP.mode='exam';await render();return}
 if(a==='resume'){CP.mode='manual';await render();return}
 if(a==='retry'){EC.key='';EC.data=null;await render()}
});

// Rule-generated exams keep editorial scores apart from observed student results.
let AE={rules:null,key:'',view:'',sourceFilters:new Map(),variants:new Map(),busy:false,ticket:0,error:'',notice:''};
function aeIDs(d){return d.sections.flatMap(s=>s.items.map(q=>q.id))}
function aeCurrent(){return CP.options.autoExam?.definition||null}
function aeMatchingRules(target){
 return AE.rules?.blueprints.filter(rule=>rule.grade===Number(target.grade)&&rule.term===target.term&&rule.scene===target.scene)||[];
}
function aeVariantID(rule){return rule.variant?.id||'regular'}
function aeScopeKey(target){return [target.grade,target.term,target.scene].join('|')}
function aeCurrentVariants(target){
 const latest=new Map();
 for(const rule of aeMatchingRules(target)){
  const key=aeVariantID(rule);
  if(rule.preferred||!latest.get(key)?.preferred)latest.set(key,rule);
 }
 return [...latest.values()];
}
function aePreferredRule(target){
 const variants=aeCurrentVariants(target);
 const selected=target.variant?.id||AE.variants.get(aeScopeKey(target));
 return variants.find(rule=>aeVariantID(rule)===selected)||variants[0];
}
function aeRule(){return aePreferredRule(EC)}
function aeVariantControls(target,rule){
 const variants=aeCurrentVariants(target);
 if(variants.length<2)return '';
 const label=target.scene==='weekly'?'周练主题':'课程范围版本';
 return `<label class="field ae-rule-variant">${label}<select data-ae-variant ${AE.busy||EC.busy?'disabled':''}>${variants.map(option=>`<option value="${esc(aeVariantID(option))}" ${option.id===rule.id?'selected':''}>${esc(option.variant?.label||'常规版')}</option>`).join('')}</select></label>`;
}
function aeKind(rule){return rule.scene==='weekly'?'practice':'exam'}
function aeSourceFilter(rule){return AE.sourceFilters.get(rule.id)||''}
function aeScope(d){return ['G6-T1-MID-AUTO-ORDINARY-01','G6-T1-MID-AUTO-CROSS-SERIES-01'].includes(d.blueprint_id||d.id)?'有理数与数轴、绝对值、整除与公因数、实际应用；计算题为有理数加减混合。':d.scope_note}
function aeSourceRule(rule){
 const option=rule.source_options?.find(source=>source.name===aeSourceFilter(rule));
 return option?{...rule,...option}:rule;
}
function aeSourceControls(rule){if(!rule?.source_policy)return '';const total=rule.pool_question_count??Object.values(rule.source_counts||{}).reduce((a,b)=>a+b,0);return `<div class="ae-source-controls"><label class="field">题库来源<select data-ae-source="${esc(rule.id)}" ${AE.busy||CP.busy||CP.pending?'disabled':''}><option value="">全部适用书系（${total}道去重题）</option>${(rule.source_options||[]).map(s=>`<option value="${esc(s.name)}" ${aeSourceFilter(rule)===s.name?'selected':''}>${esc(s.name)}（${s.pool_question_count??Object.values(s.source_counts||{}).reduce((a,b)=>a+b,0)}题${s.available?'':'，部分题型不足'}）</option>`).join('')}</select></label><p class="cp-meta">默认从各书系的适用题中选题；限定书系后，题源不足会明确提示。</p></div>`}
function aePrintDefinition(d,minutes){return d?{...d,print_minutes:Number.isInteger(minutes)&&minutes>=1&&minutes<=300?minutes:d.estimated_minutes}:null}
function aeMeta(id){return CP.snapshots[id]||questionPrompts[id]||Q[id]}
function aeRows(d){return (AE.view==='all'?d.sections:d.sections.filter(s=>s.id===(AE.view||d.sections[0].id))).flatMap(s=>s.items.map(q=>({...q,section:s})))}
function aeButton(text,action,value='',cls=''){return `<button type="button" class="button ${cls}" data-ae="${action}" data-value="${esc(value)}" ${AE.busy||CP.busy||CP.pending?'disabled':''}>${text}</button>`}
function aeOverview(d){
 const graded=d.total_points>0;
 const tags={};
 for(const section of d.sections)for(const question of section.items)tags[question.scope_tag]=(tags[question.scope_tag]||0)+1;
 const rows=d.sections.map(s=>`<tr><th>${esc(s.title)}</th><td>${s.items.length}</td>${graded?`<td>${s.points}分</td><td>${s.items.length*s.points}分</td>`:''}</tr>`).join('');
 const note=graded?'分值为本卷编排，尚未批改。同规则生成保持结构与范围。':'按本次周练主题组织题目，可在学习档案回看作答。';
 return `<section class="panel ae-overview"><div class="panel-head"><h2>整卷结构</h2><strong>${d.question_count}题${graded?' · 编排满分'+d.total_points+'分':''}</strong></div><div class="table-wrap"><table><thead><tr><th>部分</th><th>题数</th>${graded?'<th>每题</th><th>合计</th>':''}</tr></thead><tbody>${rows}</tbody></table></div><details class="ae-topic-distribution"><summary>本卷知识点分布</summary><div>${Object.entries(tags).map(([tag,count])=>`<span class="pill gray">${esc(tag)} ${count}题</span>`).join('')}</div></details><p class="cp-meta">${note}</p></section>`;
}
const crossSeriesOverview=aeOverview;
aeOverview=function(d){let html=crossSeriesOverview(d);const counts={};for(const s of d.sections)for(const q of s.items)if(q.source_series)counts[q.source_series]=(counts[q.source_series]||0)+1;if(Object.keys(counts).length){const source=`<div class="ae-paper-sources"><strong>本卷题目来源</strong><div>${Object.entries(counts).sort(([a],[b])=>a.localeCompare(b)).map(([name,count])=>`<span class="pill gray">${esc(name)} ${count}题</span>`).join('')}</div><small>${d.source_filter?.length?'本卷已限定来源：'+esc(d.source_filter.join('、')):'从全部适用书系选题'}</small></div>`;html=html.replace('<p class="cp-meta">',source+'<p class="cp-meta">')}return html};
const aeClear=clearPrivate;clearPrivate=function(...args){AE={rules:null,key:'',view:'',sourceFilters:new Map(),variants:new Map(),busy:false,ticket:AE.ticket+1,error:'',notice:''};return aeClear(...args)};
const aePrepare=window.ShijiUX.prepare;
window.ShijiUX.prepare=async function(page,...args){
 await aePrepare(page,...args);if(page!=='compose'||route()!=='compose/new')return;
 if(!['exam','autoexam'].includes(CP.mode))return;
 const g=generation,target=learner,epoch=cpEpoch,renderTicket=renderSerial;
 const scope=CP.mode==='autoexam'?aeCurrent():EC;
 if(!scope)return;
 const query=new URLSearchParams({grade:scope.grade,term:scope.term,scene:scope.scene}).toString();
 const key=[g,target||'public',query].join(':');
 if(AE.key!==key||!AE.rules){
  const current=()=>isCurrent(g)&&learner===target&&cpEpoch===epoch&&renderSerial===renderTicket&&route()==='compose/new';
  try{
   const value=ctx?await privateRequest('/api/v1/learning/exam-blueprints?'+query):await publicRequest('/api/v1/public/exam-blueprints?'+query);
   if(!current())return;
   AE.rules=value;AE.key=key;AE.error='';
  }catch{
   if(!current())return;
   AE.rules=null;AE.error='自动组卷规则暂不可读取，请稍后重试。';
  }
 }
 const d=aeCurrent();if(CP.mode!=='autoexam'||!d)return;
 const visible=aeRows(d).filter(q=>!CP.snapshots[q.id]);
 for(let i=0;i<visible.length;i+=4){await Promise.all(visible.slice(i,i+4).map(q=>ensureQuestionPrompt(q.id)));if(!isCurrent(g)||learner!==target||cpEpoch!==epoch)return}
};
const aeTargetPage=ecPage;
ecPage=function(){
 const html=aeTargetPage(),base=aeRule();if(!base)return html+(AE.error?`<p role="alert">${esc(AE.error)}</p>`:'');const r=aeSourceRule(base);
 const card=`<section class="panel ae-generate"><div class="inline"><span class="pill">自动组卷</span><span class="pill gray">常规版</span></div><h2>按考试规则，组一份新卷</h2><p>${esc(aeScope(r))}</p><details class="cp-metadata"><summary>查看适用范围说明</summary><p>${esc(r.scope_note)}</p></details>${aeVariantControls(EC,base)}${aeSourceControls(base)}<div class="ae-rule-sections">${r.sections.map(s=>`<div><strong>${esc(s.title)}</strong><span>${s.count}题${r.total_points>0?' × '+s.points+'分':''}</span><small>可选${s.available_count}题</small></div>`).join('')}</div><p class="ae-rule-summary"><strong>${r.question_count}题${r.total_points>0?' · '+r.total_points+'分':''}</strong><span>建议${r.estimated_minutes}分钟</span></p><p class="cp-meta">可换同类题、重组整卷；题源不足会明确提示。</p>${aeButton(r.available?'按此规则生成新卷':'查看题源缺口','generate',r.id,'primary')}${AE.error?`<p role="alert">${esc(AE.error)}</p>`:''}</section>`;
 const marker=CP.ids.length?'<div class="ec-held">':'<section class="ec-matches">';const at=html.indexOf(marker);return at>=0?html.slice(0,at)+card+html.slice(at):html+card;
};
const aeLoad=cpLoad;
cpLoad=function(ids,title,options={}){aeLoad(ids,title,options);const d=options.autoExam?.definition||options.examDefinition;if(d){CP.options.autoExam={definition:structuredClone(d)};CP.mode='autoexam';AE.view=d.sections[0].id;AE.sourceFilters.set(d.blueprint_id,d.source_filter?.[0]||'');AE.variants.set(aeScopeKey(d),aeVariantID(d));CP.kind=aeKind(d)}};
const aePrepareSession=AdvancedComposerCandidate.prepare;
AdvancedComposerCandidate.prepare=function(saved,current,entry,plan){const value=aePrepareSession(saved,current,entry,plan),d=aeCurrent();delete value.exam_definition;if(d){if(JSON.stringify(aeIDs(d))!==JSON.stringify(entry.ids))throw Error('自动卷的题单结构已变化，请重新生成，或转为自由组卷。');value.exam_definition=structuredClone(d);if(!saved)value.source_type='auto-exam:'+d.blueprint_id+':'+aeKind(d)}return value};
function aeQuestion(item,index,d){
 const q=aeMeta(item.id),s=item.section;if(!q)return `<section class="panel" role="alert">第${index+1}题暂不可读。</section>`;
 return `<article class="panel ae-question"><div class="panel-head"><h3>第${index+1}题 · ${esc(s.title)}${d.total_points>0?` <small>${s.points}分</small>`:''}</h3>${aeButton('换一道同类题','swap',item.id,'small')}</div><p class="cp-meta">${item.source_series?esc(item.source_series)+' · ':''}${esc(item.scope_tag)} · ${esc(q.difficulty==null?'原难度未标注':'原难度标签 '+q.difficulty)}</p><div class="math-statement rich-math">${q.statement!==undefined?bankQuestionStatement(q)+renderOptions(q.options):'题干正在载入…'}</div>${q.statement!==undefined?figureHTML(q):''}<details class="cp-metadata"><summary>题号、版本与来源</summary><p>${esc(q.id)} · ${versionLabel(q)}<br>${esc(q.source_label||'来源未标注')}${item.curriculum_alignment?`<br>原书标注 ${esc(item.curriculum_alignment.original_grade)} 年级，本卷按现行教材 ${esc(item.curriculum_alignment.section)} 选用。`:''}</p></details></article>`;
}
function aePage(){
 const d=aeCurrent();if(!d)return '<section class="panel">请重新选择考试规则。</section>';
 const p=CP.options.plan||{},all=aeIDs(d),rows=aeRows(d);const preferred=aePreferredRule(d),legacy=preferred&&preferred.version_id!==d.blueprint_version;
 const legacyNote=legacy?'<p class="ae-notice">这份卷沿用保存时的题池与规则。重新选择考试目标可使用当前规则。</p>':'';
 return heading('AUTO PAPER / 按考试规则组卷',d.grade===6&&d.term==='第一学期'&&d.scene==='midterm'?'六上期中 · 常规版自动组卷':d.title,aeScope(d))+legacyNote+(CP.options.editSession?'<p class="ae-notice">正在编辑未作答草稿；保存会更新这份草稿，已完成记录保留。</p>':'')+
 `<div class="ae-toolbar no-print">${aeButton('重新组一卷','generate',d.blueprint_id)}${aeButton('更换考试目标','target')}${aeButton('转为自由组卷','free-request')}</div>`+aeSourceControls(AE.rules?.blueprints.find(r=>r.id===d.blueprint_id))+
 `<section class="panel"><form id="cpScopeForm"><fieldset ${CP.busy||CP.pending||AE.busy?'disabled':''}><div class="ae-name-row"><label class="field">卷子名称<input id="cpTitle" class="input" maxlength="100" value="${esc(CP.title)}"></label><label class="field">本次计划用时（分钟）<input id="acMinutes" type="number" min="1" max="300" value="${p.target_minutes??d.estimated_minutes}"></label></div><select id="cpKind" hidden><option value="${aeKind(d)}" selected>${d.scene==='weekly'?'练习':'模拟考试'}</option></select><details class="ae-plan"><summary>计划日期与目标备注</summary><label class="field">计划日期<input id="acDate" type="date" value="${esc(p.planned_date||'')}"></label><label class="field">目标备注<input id="acGoal" maxlength="160" value="${esc(p.goal||'')}"></label></details></fieldset></form></section>`+
 aeOverview(d)+`<div class="panel ae-save no-print"><div><strong>预览后，保存这份自己的卷子</strong><p>生成、换题和打印预览都不创建学习记录；保存或开始时才写入本人档案。</p></div><div class="inline">${cpButton(CP.pending?'重试保存卷子':user()?'保存卷子':'登录并保存卷子','save-draft','','primary')}${cpButton(CP.pending?'重试并开始':user()?'开始作答':'登录并开始作答','save-start')}${aeButton('打印空白试卷','print')}</div></div>`+
 `${CP.error||AE.error?`<p class="cp-error" role="alert">${esc(CP.error||AE.error)}</p>`:''}${AE.notice?`<p class="ae-notice" role="status">${esc(AE.notice)}</p>`:''}`+
 `<div class="ae-section-tabs no-print" role="group" aria-label="预览试卷部分">${d.sections.map(s=>`<button type="button" class="button ${(AE.view||d.sections[0].id)===s.id?'primary':''}" data-ae="view" data-value="${esc(s.id)}" aria-pressed="${(AE.view||d.sections[0].id)===s.id}">${esc(s.title)} ${s.items.length}题</button>`).join('')}<button type="button" class="button ${AE.view==='all'?'primary':''}" data-ae="view" data-value="all" aria-pressed="${AE.view==='all'}">整卷题目</button></div>`+
 rows.map(q=>aeQuestion(q,all.indexOf(q.id),d)).join('')+`<details class="panel cp-metadata"><summary>适用范围与版本</summary><p>${esc(d.scope_note)}</p><p>${esc(d.blueprint_id)} · ${esc(d.blueprint_version)}<br>${esc(d.definition_id)}</p><p>建议时长为编辑建议，常规为编辑目标，不由个人正确率决定；数学题及完整参考解法沿用已验收版本。编辑分值与学生实际得分分开保存。</p></details>`;
}
const aeComposerPage=cpPage;cpPage=function(...args){return CP.mode==='autoexam'&&aeCurrent()?aePage():aeComposerPage(...args)};
const aeAfter=window.ShijiUX.afterRender;
window.ShijiUX.afterRender=function(page,...args){aeAfter?.(page,...args);if(page==='compose'&&route()==='compose/new'&&CP.mode==='autoexam'&&$('#cpScopeForm'))$('#cpScopeForm').onsubmit=e=>e.preventDefault();if(page==='compose'&&route()==='compose/new'){
  const picker=$('[data-ae-variant]');
  if(picker)picker.onchange=async()=>{
   if(AE.busy||EC.busy||CP.busy||CP.pending)return;
   AE.variants.set(aeScopeKey(EC),picker.value);AE.ticket++;AE.error='';await render();
  };
 }if(page==='compose'&&route()==='compose/new')document.querySelectorAll('[data-ae-source]').forEach(input=>input.onchange=async()=>{if(AE.busy||CP.busy||CP.pending)return;try{cpReadForm()}catch(err){toast(err.message);return}AE.sourceFilters.set(input.dataset.aeSource,input.value);AE.ticket++;AE.error='';AE.notice=aeCurrent()?'来源条件已改变，重新组一卷后生效；当前题单保留。':'';await render()})};
function aeMessage(err){const codes={exam_pool_shortage:'当前题池不足以满足试卷结构，未生成不完整卷。',exam_no_replacement:'这个细知识点暂时没有尚未使用的同类题，保留原题。',exam_blueprint_version_changed:'组卷规则已有更新，请重新选择考试目标。',exam_question_version_changed:'题池中的题目版本发生变化，需要重新核实后才能使用。'};let text=codes[err.code]||err.message||'本次操作未完成，原题单保留。';const shortages=err.details?.sections||(err.details?.required!==undefined?[err.details]:[]);if(shortages.length)text+=' '+shortages.map(s=>(AE.rules?.blueprints.flatMap(r=>r.sections).find(x=>x.id===s.section_id)?.title||s.section_id||'该部分')+(s.scope_family?'的指定知识范围':'')+'需要'+s.required+'题，当前可用'+s.available+'题。').join(' ');return text;}
function aeRequest(path,params){if(path==='exam-swap'){const options={method:'POST',body:JSON.stringify({...params,definition:JSON.parse(params.definition)})};return ctx?privateRequest('/api/v1/learning/'+path,options):publicRequest('/api/v1/public/'+path,options)}const query=new URLSearchParams(params);return ctx?privateRequest('/api/v1/learning/'+path+'?'+query):publicRequest('/api/v1/public/'+path+'?'+query)}
async function aeGenerate(id,confirmed=false){
 if(AE.busy||CP.busy||CP.pending)return;try{cpReadForm()}catch(err){toast(err.message);return}
 const r=AE.rules?.blueprints.find(x=>x.id===id);if(!r){toast('请重新读取当前考试规则。');return}
 if(CP.ids.length&&!confirmed){modal(modalHead('重新生成当前未保存题单？','新题单会替换当前编辑区。已保存的卷子与历史作答保留。')+`<div class="modal-footer">${btn('保留当前题单','close')}${aeButton('确认生成新题单','generate-confirm',id,'primary')}</div>`);return}
 const g=generation,target=learner,epoch=cpEpoch,ticket=++AE.ticket,wanted=route(),old=aeCurrent(),sameRule=old?.blueprint_version===r.version_id,title=sameRule?CP.title:r.title,plan=sameRule?structuredClone(CP.options.plan):{target_minutes:r.estimated_minutes,requested_count:r.question_count,goal:r.scope_note.slice(0,160)},previous=[...CP.ids],editSession=sameRule&&CP.options.editSession?structuredClone(CP.options.editSession):null;
 AE.busy=true;EC.busy=true;AE.error='';document.querySelectorAll('[data-ae],[data-ae-source],[data-ae-variant],[data-cp],#ecGrade,#ecTerm,#ecScene,#cpScopeForm fieldset').forEach(el=>el.disabled=true);
 try{const out=await aeRequest('exam-candidate',{blueprint_id:r.id,blueprint_version:r.version_id,seed:crypto.randomUUID(),previous:previous.join(','),...(r.source_policy?{sources:aeSourceFilter(r)}:{})});if(!isCurrent(g)||learner!==target||epoch!==cpEpoch||ticket!==AE.ticket||route()!==wanted)return;
  const d=out.definition;cpLoad(aeIDs(d),title,{autoExam:{definition:d},plan,...(editSession?{editSession}:{})});CP.kind=aeKind(d);CP.reason='由已编审规则配题，编排分值不代表实际得分。';AE.view=d.sections[0].id;AE.notice=previous.length?'新卷已生成，本次有'+out.new_questions_vs_previous+'道题与上一题单不同。':'新卷已生成；请先预览题目，再保存或开始。';
 }catch(err){if(isCurrent(g)&&ticket===AE.ticket){AE.error=aeMessage(err);toast(AE.error)}}
 finally{if(isCurrent(g)&&ticket===AE.ticket){AE.busy=false;EC.busy=false;await render()}}
}
async function aeSwap(id){
 if(AE.busy||CP.busy||CP.pending||!aeCurrent())return;try{cpReadForm()}catch(err){toast(err.message);return}
 const g=generation,target=learner,epoch=cpEpoch,ticket=++AE.ticket,wanted=route();AE.busy=true;AE.error='';document.querySelectorAll('[data-ae],[data-ae-source],[data-cp],#cpScopeForm fieldset').forEach(el=>el.disabled=true);
 try{const out=await aeRequest('exam-swap',{definition:JSON.stringify(aeCurrent()),question_id:id,seed:crypto.randomUUID()});if(!isCurrent(g)||learner!==target||epoch!==cpEpoch||ticket!==AE.ticket||route()!==wanted)return;CP.options.autoExam.definition=out.definition;CP.ids=aeIDs(out.definition);delete CP.snapshots[id];cpEpoch++;AE.notice='已换为同一编排部分的另一道题，题数与分值保持。';}
 catch(err){if(isCurrent(g)&&ticket===AE.ticket){AE.error=aeMessage(err);toast(AE.error)}}
 finally{if(isCurrent(g)&&ticket===AE.ticket){AE.busy=false;await render()}}
}
function aeFree(mode='manual'){try{cpReadForm()}catch(err){toast(err.message);return}delete CP.options.autoExam;delete CP.options.examDefinition;CP.mode=mode;CP.reason='已转为自由组卷；原自动卷分值不再作为当前卷的总分。';cpEpoch++;void render()}
document.addEventListener('click',async e=>{const mode=e.target.closest('[data-cp="mode"]'),resume=e.target.closest('[data-ec="resume"]');if(!aeCurrent())return;
 if(mode&&mode.dataset.value!=='exam'){e.preventDefault();e.stopImmediatePropagation();if(AE.busy||CP.busy||CP.pending)return;modal(modalHead('转为自由组卷？','可自由增删与调序；自动卷的结构和分值编排将不再应用，原已保存记录保留。')+`<div class="modal-footer">${btn('保留自动卷','close')}${aeButton('转为自由组卷','free',mode.dataset.value,'primary')}</div>`)}
 if(resume){e.preventDefault();e.stopImmediatePropagation();CP.mode='autoexam';await render()}
},true);
document.addEventListener('click',async e=>{const b=e.target.closest('[data-ae]');if(!b)return;e.preventDefault();if(AE.busy||CP.busy||CP.pending)return;const a=b.dataset.ae,v=b.dataset.value;
 if(a==='generate')return aeGenerate(v);
 if(a==='generate-confirm'){$('#modal').close();$('#modalBody').replaceChildren();return aeGenerate(v,true)}
 if(a==='swap')return aeSwap(v);
 if(a==='view'){try{cpReadForm()}catch(err){toast(err.message);return}AE.view=v;cpEpoch++;await render();return}
 if(a==='target'){
  try{cpReadForm()}catch(err){toast(err.message);return}
  const prior=aeCurrent();
  if(prior){EC.grade=String(prior.grade);EC.term=prior.term;EC.scene=prior.scene;}
  CP.mode='exam';AE.error='';await render();return;
 }
 if(a==='free-request'){modal(modalHead('转为自由组卷？','可自由增删题目；本次自动卷的题型与分值编排不再应用。')+`<div class="modal-footer">${btn('保留自动卷','close')}${aeButton('转为自由组卷','free','manual','primary')}</div>`);return}
 if(a==='free'){$('#modal').close();$('#modalBody').replaceChildren();aeFree(v||'manual');return}
 if(a==='print'){try{cpReadForm();const g=generation,epoch=cpEpoch,rows=[];for(const id of CP.ids){rows.push(CP.snapshots[id]||await ensureQuestion(id));if(!isCurrent(g)||cpEpoch!==epoch)return}await peOpen(CP.title,rows,aePrintDefinition(aeCurrent(),CP.options.plan?.target_minutes))}catch(err){noticeError(err)}}
});
const aeStudy=uxStudy;uxStudy=function(kind,id){const html=aeStudy(kind,id),s=kind==='practice'?user()?.sessions.find(s=>s.id===id):null;return s?.exam_definition?html+aeOverview(s.exam_definition):html};
const aePrintPractice=printPractice;printPractice=async function(id){const s=user()?.sessions.find(s=>s.id===id);if(!s?.exam_definition)return aePrintPractice(id);return peOpen(s.title,s.ids.map(q=>s.snapshots[q]),aePrintDefinition(s.exam_definition,s.plan?.target_minutes))};
const aePrintHTML=peHTML;
peHTML=function(title,rows,spacing,definition=null){
 let html=aePrintHTML(title,rows,spacing);if(!definition||JSON.stringify(rows.map(q=>q.id))!==JSON.stringify(aeIDs(definition)))return html;
 const graded=definition.total_points>0;
 const info=`<p class="pe-info">${graded?'满分：'+definition.total_points+'分　':''}共${definition.question_count}题　计划用时：${definition.print_minutes??definition.estimated_minutes}分钟<br>考试范围：${esc(aeScope(definition))}</p>`;html=html.replace('</h1>','</h1>'+info);
 let offset=0;for(const section of definition.sections){for(let j=0;j<section.items.length;j++){const item=section.items[j],i=offset+j,old=`<section class="pe-question"><h2>第${i+1}题 <small>${esc(item.id)}</small></h2>`;const group=j===0?`<h2 class="pe-section-title">${esc(section.title)}（${section.items.length}题${graded?'，共'+section.items.length*section.points+'分':''}）</h2>`:'';html=html.replace(old,group+`<section class="pe-question"><h2>第${i+1}题${graded?'（'+section.points+'分）':''}</h2>`)}offset+=section.items.length}return html;
};

// Saved papers and their visibility live in the signed-in learner's workspace.
let composerLibrary = newComposerLibrary();
function newComposerLibrary(){
 return {rows:[],visibilityLoaded:false,query:'',status:'',error:'',receipt:null,selected:'',busy:false};
}
const clearBeforeComposerLibrary=clearPrivate;
clearPrivate=function(...args){composerLibrary=newComposerLibrary();return clearBeforeComposerLibrary(...args)};
function composerLibraryPath(target=learner){return '/api/v1/learners/'+encodeURIComponent(target)+'/composer-library'}
function composerLibraryButton(label,action,id='',style=''){
 return `<button type="button" class="button ${style}" data-cl="${action}" data-value="${esc(id)}">${label}</button>`;
}
function composerRoute(view=''){
 return view==='shared'||view==='trash'||view==='archived'?'compose/'+view:'compose';
}
function composerView(){return route().split('/')[1]||''}
const prepareBeforeComposerLibrary=window.ShijiUX.prepare;
window.ShijiUX.prepare=async function(page,id,qid){
 await prepareBeforeComposerLibrary(page,id,qid);
 const list=page==='compose'&&id!=='new';
 const needsVisibility=['home','learning','practice','insights','study','run'].includes(page)&&!composerLibrary.visibilityLoaded;
 if((!list&&!needsVisibility)||!user())return;
 const current=renderSerial,g=generation;
 try{
  const data=await privateRequest(composerLibraryPath());
  const localRevision=revision;
  if(current===renderSerial&&isCurrent(g)&&saveState==='idle'&&data.workspace_revision!==revision){
   const readOnly=!!workspaceFirstView;
   const fresh=await privateRequest(workspacePath(learner,readOnly?'first-view-v1':'snapshot-pool-v1'));
   if(current===renderSerial&&isCurrent(g)&&saveState==='idle'&&revision===localRevision&&readOnly===!!workspaceFirstView){
    installReadWorkspace(fresh,ctx.account.id);
    if(!workspaceFirstView)mergeHistoricalQuestions();
   }
  }
  if(current===renderSerial&&isCurrent(g)){composerLibrary.rows=data.items;composerLibrary.visibilityLoaded=true;composerLibrary.error='';composerLibrary.revision=data.workspace_revision}
 }catch(error){
  if(list&&current===renderSerial&&isCurrent(g))composerLibrary.error=error.message;
 }
};
function composerStatus(row){return {draft:'未开始',active:'进行中',completed:'已完成'}[row.status]||'未开始'}
function composerSource(row){
 if(row.retest)return '原题复测';
 if(row.source_type?.startsWith('auto-exam:'))return row.source_type.endsWith(':exam')?'按考试规则组卷':'周周练';
 if(row.source_type?.startsWith('preset:'))return '以系统卷为起点';
 if(row.source_type==='restored_legacy_draft')return '历史草稿';
 return '自主组卷';
}
function composerLibraryRow(row){
 const id=row.session_id,isNew=composerLibrary.selected===id,canManage=row.library_state==='listed',
  name=canManage?composerLibraryButton(esc(row.title),'preview',id,'cl-paper-title'):esc(row.title);
 const actions=canManage?[
  row.status==='completed'?`<button type="button" class="button primary small" data-go="study/practice/${esc(id)}">查看结果</button>`:
   `<button type="button" class="button primary small" data-action="run" data-value="${esc(id)}">${row.status==='active'?'继续作答':'开始作答'}</button>`,
  row.can_edit?composerLibraryButton('编辑 / 改名','edit',id,'small'):'',
  composerLibraryButton('预览','preview',id,'small'),
  shComposerShareControl(row),
  `<details class="cl-more"><summary>更多操作</summary><div>
   ${composerLibraryButton('复制为新卷','copy',id,'small')}
   <button type="button" class="button small" data-action="print-session" data-value="${esc(id)}">打印空白卷</button>
   ${row.can_trash||(row.status==='draft'&&!row.started&&row.publications.some(p=>p.visibility!=='private'))?composerLibraryButton('移入回收站','trash',id,'small'):row.can_archive?composerLibraryButton('归档','archive',id,'small'):''}
  </div></details>`
 ].join(''):composerLibraryButton('恢复到我的卷子','restore',id,'small')+(row.library_state==='archived'&&row.publications.length?shComposerShareControl(row):'');
 return `<article class="panel cl-paper${isNew?' cl-paper-recent':''}" data-cl-paper="${esc(id)}"${isNew?' tabindex="-1"':''}>
  <div class="cl-paper-info"><h2>${name}</h2><div class="cl-paper-meta">
   <span class="pill ${row.status==='completed'?'green':'gray'}">${composerStatus(row)}</span>
   <span>${row.question_count} 题</span><span>${composerSource(row)}</span><time datetime="${esc(row.created)}">${esc(piDate(row.created))}</time>
  </div></div><div class="cl-paper-actions">${actions}</div></article>`;
}
function composerLibraryRows(){
 const view=composerView(),q=composerLibrary.query.trim().toLocaleLowerCase(),status=composerLibrary.status;
 const rows=composerLibrary.rows.filter(row=>{
  if(view==='shared'?row.library_state==='trashed':row.library_state!==(view==='trash'?'trashed':view==='archived'?'archived':'listed'))return false;
  if(view==='shared'&&!row.publications.some(p=>p.visibility==='link'||p.visibility==='public'))return false;
  return (!q||row.title.toLocaleLowerCase().includes(q))&&(!status||row.status===status);
 }).sort((a,b)=>Number(b.session_id===composerLibrary.selected)-Number(a.session_id===composerLibrary.selected)||String(b.created).localeCompare(String(a.created)));
 if(rows.length)return rows.map(composerLibraryRow).join('');
 const empty=q||status?'没有符合条件的卷子':({shared:'还没有已分享的卷子',trash:'回收站是空的',archived:'还没有归档的卷子'}[view]||'还没有组过卷子');
 return `<section class="panel empty"><h2>${empty}</h2>${!view&&!q&&!status?'<p>可以从待复测的错题、已经学过的专题或考试范围开始。</p>':''}</section>`;
}
function composerLibraryPage(){
 const view=composerView(),message=composerLibrary.receipt;
 const title={shared:'已分享的卷子',archived:'已归档的卷子',trash:'回收站'}[view]||'我的卷子';
 const head=heading('自主组卷',title,'',composerLibraryButton('＋ 新建卷子','new','','primary'));
 if(!user())return head+`<section class="panel empty"><h2>登录后就能看到自己的卷子</h2>${composerLibraryButton('登录','login','','primary')}</section>`;
 const links=[['','全部卷子'],['shared','已分享'],['archived','已归档'],['trash','回收站']];
 return head+(message&&!view?`<p class="soft-note cl-receipt" role="status">已保存《${esc(message.title)}》 · ${message.count} 题 · 未开始</p>`:'')+
 `<section class="panel cl-toolbar no-print"><div class="cl-tabs" aria-label="卷子视图">${links.map(([key,label])=>composerLibraryButton(label,'view',key,key===view?'soft small':'small')).join('')}</div><div class="cl-filters">
  <label class="field">查找卷子<input id="clQuery" class="input" type="search" value="${esc(composerLibrary.query)}" placeholder="卷子名称"></label>
  <label class="field">状态<select id="clStatus">${[['','全部状态'],['draft','未开始'],['active','进行中'],['completed','已完成']].map(([key,label])=>`<option value="${key}" ${key===composerLibrary.status?'selected':''}>${label}</option>`).join('')}</select></label>
 </div></section>`+(composerLibrary.error?`<section class="panel" role="alert">卷子暂未载入。${composerLibraryButton('重试','reload')}</section>`:
 `<section id="clRows" class="cl-rows" aria-label="卷子列表">${composerLibraryRows()}</section>`);
}
const editorBeforeComposerLibrary=cpPage;
cpPage=function(...args){
 if(composerView()!=='new')return composerLibraryPage();
 return composerLibraryButton('返回我的卷子','back','','back no-print')+
  (CP.ids.length&&!CP.busy&&!CP.pending?`<p class="cl-editor-status">已选 ${CP.ids.length} 题 · ${CP.options.editSession?'保存后更新原卷':'尚未保存'}</p>`:'')+editorBeforeComposerLibrary(...args);
};
function composerSaved(entry){
 composerLibrary.query='';composerLibrary.status='';composerLibrary.receipt={title:entry.title,count:entry.ids.length};
 composerLibrary.selected=entry.id;go('compose');
}
async function composerRecoverSave(entry,g,epoch){
 if(!isCurrent(g)||cpEpoch!==epoch||!ctx)return false;
 try{
  const fresh=await privateRequest('/api/v1/learners/'+encodeURIComponent(learner)+'/workspace');
  const actual=fresh.workspace.sessions.find(session=>session.id===entry.id);
  if(!actual||!isCurrent(g)||cpEpoch!==epoch)return false;
  const fields=['title','ids','snapshots','status','retest','source_type','plan','exam_definition'];
  if(fields.some(key=>stable(actual[key])!==stable(entry[key])))return false;
  revision=fresh.revision;db.users[db.current]=fresh.workspace;saveState='idle';paintSaveState();return true;
 }catch{return false;}
}
const afterBeforeComposerLibrary=window.ShijiUX.afterRender;
window.ShijiUX.afterRender=function(page,id){
 afterBeforeComposerLibrary(page,id);
 if(page!=='compose'||id==='new')return;
 if(location.hash==='#social/mine'){location.replace('#compose/shared');return;}
 const filter=()=>{const box=$('#clRows');if(box){box.innerHTML=composerLibraryRows();if(window.ShijiUX.bindShareControls)window.ShijiUX.bindShareControls(box)}};
 const input=$('#clQuery'),status=$('#clStatus');
 if(input)input.oninput=()=>{composerLibrary.query=input.value;filter()};
 if(status)status.onchange=()=>{composerLibrary.status=status.value;filter()};
 if(composerLibrary.receipt)$('#clRows .cl-paper-recent')?.focus({preventScroll:true});
};
async function composerPreview(id){
 const session=user()?.sessions.find(x=>x.id===id);if(!session)return;
 const g=generation,path=route();await loadSnapshotAssets(Object.values(session.snapshots||{}));
 if(!isCurrent(g)||route()!==path)return;
 const questionsHtml=session.ids.map((qid,i)=>{
  const q=session.snapshots[qid];
  return `<article class="cl-preview-paper"><h3>第 ${i+1} 题</h3>${q?.statement?`<div class="math-statement rich-math">${bankQuestionStatement(q)}${renderOptions(q.options)}</div>${figureHTML(q)}`:'<p>本卷未保存该题的完整题面。</p>'}</article>`;
 }).join('');
 modal(modalHead(session.title,session.ids.length+' 题 · 空白卷预览')+`<div class="cl-preview-content">${questionsHtml}</div><div class="modal-footer">${btn('关闭','close')}${btn('打印空白卷','print-session','',id)}</div>`);
}
function composerOpenSession(session,edit){
 if(edit&&!AdvancedComposerCandidate.editable(session)){toast('这份卷已开始作答，可以复制为新卷。');return}
 const plan=edit?session.plan||{}:{...session.plan,source_draft_id:session.id};
 cpLoad(session.ids,edit?session.title:session.title.slice(0,93)+' · 副本',{
  snapshots:session.snapshots,plan,retest:!!session.retest,examDefinition:session.exam_definition,
  ...(edit?{editSession:session}:{})
 });
 CP.kind=session.source_type?.endsWith(':exam')?'exam':'practice';
}
async function composerChangeState(row,action){
 if(composerLibrary.busy)return;
 const g=generation;composerLibrary.busy=true;
 try{
  await privateRequest(composerLibraryPath(),{method:'POST',body:JSON.stringify({session_id:row.session_id,action,
    expected_workspace_revision:composerLibrary.revision,expected_row_revision:row.row_revision})},'records:write');
  if(!isCurrent(g))return;
  $('#modal').close();$('#modalBody').replaceChildren();composerLibrary.receipt=null;
  await render();toast({trash:'已移入回收站，可以恢复。',archive:'已归档，学习记录仍可回看。',restore:'已恢复到我的卷子。'}[action]);
 }catch(error){
  if(isCurrent(g)){if(error.status===409){$('#modal').close();await render();toast('卷子状态已变化，请查看最新状态后重试。')}else noticeError(error)}
 }finally{if(isCurrent(g))composerLibrary.busy=false;}
}
document.addEventListener('click',async event=>{
 const button=event.target.closest('[data-cl]');if(!button)return;
 const action=button.dataset.cl,id=button.dataset.value;
 if(action==='login'){const destination=route();return requireUser(()=>go(destination));}
 if(action==='reload')return render();
 if(action==='view'){composerLibrary.query='';composerLibrary.status='';composerLibrary.receipt=null;return go(composerRoute(id));}
 if(CP.busy||CP.pending||composerLibrary.busy)return toast('保存进行中，请稍候或重试。');
 if(action==='new'){CP=cpEmpty();cpEpoch++;return go('compose/new');}
 if(action==='back')return go('compose');
 const row=composerLibrary.rows.find(x=>x.session_id===id);if(!row||!user())return;
 try{
  if(['edit','copy','preview'].includes(action)){
   const session=user().sessions.find(x=>x.id===id);
   if(!session){toast('该卷来自另一页面，请刷新后打开。');return}
   if(action==='preview')return await composerPreview(id);
   return composerOpenSession(session,action==='edit');
  }
  if(action==='trash'){
   if(row.publications.some(p=>p.visibility==='link'||p.visibility==='public')){
    toast('请先在这份卷子上撤回分享，再移入回收站。');return;
   }
   modal(modalHead('移入回收站',`《${esc(row.title)}》可以从回收站恢复。`)+`<div class="modal-footer">${btn('取消','close')}${composerLibraryButton('确认移入回收站','confirm-trash',id,'primary')}</div>`);
   return;
  }
  if(action==='confirm-trash'||action==='archive'||action==='restore')return composerChangeState(row,action==='confirm-trash'?'trash':action);
 }catch(error){noticeError(error);}
});

function composerInTrash(id){return composerLibrary.rows.some(row=>row.session_id===id&&row.library_state==='trashed')}
function composerInListing(id){return !composerLibrary.rows.some(row=>row.session_id===id&&row.library_state!=='listed')}
function composerTrashNotice(){
 return heading('自主组卷','这份卷子已移入回收站','恢复后可以继续编辑、预览或作答。',`<button type="button" class="button primary" data-go="compose/trash">打开回收站</button>`);
}
const runnerBeforeComposerTrash=runner;
runner=function(id){return composerInTrash(id)?composerTrashNotice():runnerBeforeComposerTrash(id)};
const studyBeforeComposerTrash=uxStudy;
uxStudy=function(kind,id){return kind==='practice'&&composerInTrash(id)?composerTrashNotice():studyBeforeComposerTrash(kind,id)};

/* Local account lifecycle UI. Original account/session and learning flows remain authoritative. */
(function(){'use strict';
 const oldOpen=openAccounts,oldSettings=settings,oldAccounts=accountsView;
 const errors={invalid_invitation:'邀请已失效或已使用，请索取新的邀请。',invalid_token:'验证链接已失效或已使用，请重新申请。',invalid_or_expired_token:'验证链接已失效或已使用，请重新申请。',token_account_mismatch:'此验证链接不属于当前账号，请切换到申请验证的账号。',token_invalid:'验证链接已失效或已使用，请重新申请。',current_password_incorrect:'当前密码不正确。',conflict:'用户名或邮箱暂不可用，请检查后重试。',rate_limited:'申请过于频繁，请稍后再试。',invalid_email:'请输入有效邮箱。',invalid_password:'新密码至少12位。',invalid_username:'用户名须以字母开头，长度3至40位，可使用字母、数字、点、横线和下划线。'};
 const button=(name,action,style='')=>`<button type="button" class="button ${style}" data-acflow="${action}">${name}</button>`;
 const field=(label,name,type='text',attrs='')=>`<label class="field">${label}<input class="input" name="${name}" type="${type}" ${attrs}></label>`;
 const note='<p class="revision-note">当前为本地演练，尚不向真实邮箱投递；验证链接由本机受控通知渠道提供，不会公开显示在找回页面。</p>';
 const adminRecoveryMessage='此站使用管理员核验身份后恢复账号，邮件找回尚未启用。';
 const httpsAccountPage=location.protocol==='https:';
 const showAdminRecovery=()=>modal(modalHead('联系账号管理员',adminRecoveryMessage)+button(user()?'关闭':'返回登录',user()?'close':'login'));
 errors.email_recovery_disabled=adminRecoveryMessage;
 let pending=false;
 const currentContext=(g,capture)=>isCurrent(g)&&(capture?ctx?.account.id===capture.account.id&&ctx?.auth_epoch===capture.auth_epoch:!ctx);
 async function request(path,body,priv=false){
  const g=generation,capture=ctx;
  const headers={'Content-Type':'application/json'};
  if(priv){if(!capture)throw Error('请先登录。');const fresh=await freshCheck(g,capture,learner,'records:read');headers['X-CSRF-Token']=fresh.csrf_token;}
  const response=await fetch(path,{method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',headers,body:body===undefined?undefined:JSON.stringify(body)});
  const value=await response.json();
  if(!currentContext(g,capture))throw new DOMException('账号已切换，本次操作已取消。','AbortError');
  if(priv)await freshCheck(g,capture,learner,'records:read');
  if(!response.ok){const err=Error(errors[value.error]||'操作未完成，请检查输入或稍后重试。');err.code=value.error;throw err;}
  return value;
 }
 function form(title,subtitle,fields,submit,handler,footer=''){
  if(pending){toast('账号操作进行中，请稍候。');return;}
  modal(modalHead(title,subtitle)+`<form id="acLifecycleForm">${fields}<p id="acLifecycleError" role="alert"></p><div class="modal-footer"><button class="button primary" type="submit">${submit}</button>${footer}</div></form>`);
  const el=$('#acLifecycleForm');
  el.onsubmit=async event=>{event.preventDefault();if(pending)return;pending=true;const g=generation,capture=ctx,values=Object.fromEntries(new FormData(el));const controls=[...el.querySelectorAll('button,input')];controls.forEach(e=>e.disabled=true);
   try{await handler(values,el);}catch(err){if(err.name!=='AbortError'&&currentContext(g,capture)&&el.isConnected){$('#acLifecycleError').textContent=err.message;}}
   finally{pending=false;controls.filter(e=>e.isConnected).forEach(e=>e.disabled=false);}
  };
 }
 function registration(token=''){
  form('使用邀请注册','新账号从空白学习档案开始，不会带入其他人的试卷或作答。',
   field('邀请代码','token','password','required autocomplete="off" maxlength="512"')+field('用户名','username','text','required autocomplete="username" pattern="[A-Za-z][A-Za-z0-9_.-]{2,39}" maxlength="40"')+field('显示名称','display_name','text','required maxlength="80" autocomplete="nickname"')+field('密码（至少12位）','password','password','required minlength="12" maxlength="1024" autocomplete="new-password"')+field('再次输入密码','confirm','password','required minlength="12" maxlength="1024" autocomplete="new-password"'),
   '创建账号',async values=>{if(values.password!==values.confirm)throw Error('两次密码不一致。');const {confirm,...body}=values;await request('/api/v1/account/register',body);pending=false;openAccounts();$('#loginEmail').value=values.username;$('#loginError').textContent='注册成功，请使用新账号登录。';},button('返回登录','login'));
  if($('#acLifecycleForm'))$('#acLifecycleForm [name=token]').value=token;
 }
 function forgot(){
  if(httpsAccountPage)return showAdminRecovery();
  form('找回密码','仅已完成验证的找回邮箱可用于重置密码。没有绑定邮箱时，请联系本机账号管理员。',field('用户名','username','text','required maxlength="40" autocomplete="username"')+note,
   '申请找回',async values=>{await request('/api/v1/account/password-reset/request',{username:values.username.trim()});pending=false;modal(modalHead('找回申请已处理','如果该账号有可用的已验证邮箱，系统会生成找回通知。')+note+button('输入验证代码','reset')+button('返回登录','login'));},button('已有验证代码','reset'));
 }
 function reset(token=''){
  if(httpsAccountPage)return showAdminRecovery();
  form('设置新密码','验证代码只能使用一次；成功后该账号原有登录会话全部失效。',field('找回验证代码','token','password','required autocomplete="off" maxlength="512"')+field('新密码（至少12位）','new_password','password','required minlength="12" maxlength="1024" autocomplete="new-password"')+field('再次输入新密码','confirm','password','required minlength="12" maxlength="1024" autocomplete="new-password"'),
   '保存新密码',async values=>{if(values.new_password!==values.confirm)throw Error('两次密码不一致。');await request('/api/v1/account/password-reset/confirm',{token:values.token,new_password:values.new_password});pending=false;clearPrivate();channel?.postMessage({type:'session-changed'});location.hash='home';await render();openAccounts();$('#loginError').textContent='密码已重置，请重新登录。';},button('返回登录','login'));
  if($('#acLifecycleForm'))$('#acLifecycleForm [name=token]').value=token;
 }
 async function recovery(){
  if(!user())return openAccounts();
  if(httpsAccountPage)return showAdminRecovery();
  const state=await request('/api/v1/me/recovery-email',undefined,true);
  if(state.mail_mode==='disabled')return showAdminRecovery();
  form('找回邮箱',state.verified?'当前已验证邮箱：'+(state.masked_email||state.email_masked||'已绑定'):'尚未设置已验证的找回邮箱。',
   field('邮箱','email','email','required maxlength="254" autocomplete="email"')+field('当前密码','current_password','password','required maxlength="1024" autocomplete="current-password"')+note,
   '申请验证邮箱',async values=>{await request('/api/v1/me/recovery-email/request',values,true);pending=false;confirmEmail();},button('输入邮箱验证代码','verify-email'));
 }
 function confirmEmail(token=''){
  if(!user())return openAccounts();
  if(httpsAccountPage)return showAdminRecovery();
  form('验证找回邮箱','完成验证后，邮箱才可用于找回当前账号。',field('邮箱验证代码','token','password','required maxlength="512" autocomplete="off"')+note,
   '确认验证',async values=>{await request('/api/v1/me/recovery-email/confirm',{token:values.token},true);pending=false;modal(modalHead('找回邮箱已验证','以后可通过找回密码流程重置此账号密码。')+button('关闭','close'));});
  if($('#acLifecycleForm'))$('#acLifecycleForm [name=token]').value=token;
 }
 function invitationLink(data){
  const token=data.token||data.invitation_token;
  if(!token)throw Error('邀请未生成，请重试。');
  if(!httpsAccountPage)return location.origin+location.pathname+'#account/register?token='+encodeURIComponent(token);
  const expected=configuredShareBase()+'#account/register/'+encodeURIComponent(token);
  if(data.invitation_url!==expected)throw Error('站点没有提供有效的 HTTPS 邀请链接。');
  return expected;
 }
 function invitation(){
  if(!ctx?.account?.protected_primary)return toast('仅主账号可以创建邀请。');
  form('创建一次性邀请','邀请可用于注册一个空账号，请只交给你希望邀请的人。过期或使用后即失效。','',
   '生成邀请',async()=>{const data=await request('/api/v1/account/invitations',{},true);pending=false;const link=invitationLink(data);modal(modalHead('邀请已生成',httpsAccountPage?'请通过私下渠道把链接交给受邀者。':'这条链接只在本机服务可达时有效，切勿公开发布。')+`<label class="field">邀请链接<textarea class="input" id="acInvitationLink" rows="3" readonly></textarea></label><p class="revision-note">每条邀请只可注册一次。建议交给受邀者后关闭本窗口。</p>`+button('复制邀请链接','copy-invite')+button('关闭','close'));$('#acInvitationLink').value=link;});
 }
 openAccounts=function(){oldOpen();const el=$('#loginForm');if(!el)return;const p=el.querySelector('.revision-note');if(p)p.textContent='已有账号使用用户名登录；新用户可使用管理员发给你的邀请注册。';el.insertAdjacentHTML('beforeend','<div class="inline">'+button('使用邀请注册','register')+button('忘记密码','forgot')+'</div>');};
 settings=function(){const html=oldSettings();return !user()?html:html+`<section class="panel"><h3>账号恢复</h3><p>${httpsAccountPage?adminRecoveryMessage:'为自己的账号验证找回邮箱。此设置不会改变已有试卷、作答或错题。'}</p>${button(httpsAccountPage?'查看账号恢复方式':'设置或查看找回邮箱','recovery')}</section>`;};
 accountsView=function(){return oldAccounts()+(ctx?.account?.protected_primary?'<section class="panel"><h3>邀请新用户</h3><p>受邀用户自行设置密码，新档案从空白开始。</p>'+button('创建一次性邀请','invite')+'</section>':'');};
 document.addEventListener('click',async event=>{const el=event.target.closest('[data-acflow]');if(!el)return;event.preventDefault();event.stopImmediatePropagation();if(pending)return;const action=el.dataset.acflow;try{if(action==='login')openAccounts();if(action==='register')registration();if(action==='forgot')forgot();if(action==='reset')reset();if(action==='recovery')await recovery();if(action==='verify-email')confirmEmail();if(action==='invite')invitation();if(action==='close')$('#modal').close();if(action==='copy-invite'){await navigator.clipboard.writeText($('#acInvitationLink').value);toast('邀请链接已复制。');}}catch(err){if(err.name!=='AbortError')toast(err.message);}},true);
 function tokenRoute(){const match=/^#account\/(register|reset|verify-email)(?:\?token=|\/)([^&/?#]+)$/.exec(location.hash);if(!match)return;let token;try{token=decodeURIComponent(match[2]);}catch{return;}if(token.length>512)return;location.replace(location.pathname+location.search+'#home');setTimeout(()=>{if(match[1]==='register')registration(token);if(match[1]==='reset')reset(token);if(match[1]==='verify-email')confirmEmail(token);},0);}
 window.addEventListener('hashchange',tokenRoute);tokenRoute();
})();


// Newly audited school papers: retain macro analysis first and collapse per-question details.
(function(){const previous=renderOriginalAnalysis;renderOriginalAnalysis=function(raw){
 const html=previous(raw);if(!Array.isArray(raw?.detail_items)||!raw.detail_items.length)return html;
 return html+`<details class="panel school-question-analysis"><summary>逐题分析（${raw.detail_items.length}项）</summary>${raw.detail_items.map(item=>`<section><h3>${esc(item.conclusion||(item.question_ids||[]).join('、'))}</h3><p class="cp-meta">${esc((item.question_ids||[]).join('、'))}</p><h4>卷面记录与核对依据</h4><div class="rich-math">${bankMathText(item.evidence||'未单独记录')}</div><h4>分析与复盘</h4><div class="rich-math">${bankMathText(item.analysis||'未单独记录')}</div>${item.improvement_advice?`<p>${bankMathText(item.improvement_advice)}</p>`:''}</section>`).join('')}</details>`;
};})();
(function(){const previous=uxStudy;uxStudy=function(kind,id){const html=previous(kind,id),paper=kind==='paper'&&user()?.papers.find(p=>p.id===id);if(!paper?.score_audit)return html;const audit=paper.score_audit;return html+`<section class="panel school-score-evidence"><h3>原卷评分依据</h3><p>教师卷首原分：${esc(audit.teacher_score)}分。${audit.teacher_total_score==null?`卷面未印满分；原分加可辨扣分复原为${esc(audit.reconstructed_total)}分，未把复原数冒充印刷满分。`:`卷面满分：${esc(audit.teacher_total_score)}分。`}</p><p>${audit.deduction_groups.map(g=>esc(g.label)+'扣'+esc(g.points_lost)+'分').join('；')}。未辨明的单题分值保留未知。</p><p class="cp-meta">教师批改结果、独立标准解与过程观察分别保留；不会因最终答案相同就擅改原分。</p></section>`;};})();

// Keep rapid add clicks in order and wait before saving the final paper.
let cpAddSerial=Promise.resolve(),cpAddsPending=0;
document.addEventListener('input',e=>{if(e.target.id==='cpQuestionID')CP.manualEntry=e.target.value},true);
function cpPaintAdding(){document.querySelectorAll('[data-cp="save-start"],[data-cp="save-draft"]').forEach(b=>{b.disabled=cpAddsPending>0||CP.busy});let status=document.querySelector('#cpAddingStatus');if(!status&&document.querySelector('.cp-summary')){status=document.createElement('p');status.id='cpAddingStatus';status.className='cp-meta';status.setAttribute('role','status');document.querySelector('.cp-summary').append(status)}if(status)status.textContent=cpAddsPending?'正在加入题目，完成后可保存或开始…':''}
document.addEventListener('click',e=>{const b=e.target.closest('[data-cp="add"]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();if(CP.busy||CP.pending)return;const id=$('#cpQuestionID')?.value.trim(),target=CP,g=generation;if(!id||!Q[id]||(!cpEligible(Q[id])&&!CP.snapshots[id])){toast('题号不存在或当前不能组卷。');return}CP.manualEntry='';cpAddsPending++;cpPaintAdding();const job=cpAddSerial.catch(()=>{}).then(async()=>{if(!isCurrent(g)||CP!==target)return;if(CP.ids.length>=100)throw Error('一份卷子最多100题。');cpReadForm();if(!CP.ids.includes(id))CP.ids.push(id);CP.page=Math.ceil(CP.ids.length/8);cpEpoch++;await render()}).catch(noticeError).finally(()=>{cpAddsPending--;if(isCurrent(g))cpPaintAdding()});cpAddSerial=job;},true);
const cpSaveAfterAdds=cpSave;cpSave=async function(start){await cpAddSerial;return cpSaveAfterAdds(start)};
// Self-assessment must be saved before the completion button is available.
function afPaintCompletion(){const form=$('#runnerForm');if(!form?.dataset.answerFlow)return;const button=form.querySelector('[data-af-complete]');if(!button)return;const s=afSession(form.dataset.session);if(!s||s.status==='completed')return;const pending=s.ids.filter(id=>!s.responses[id]||['pending','unknown',undefined].includes(s.responses[id].result)).length;const saving=saveState==='saving';button.disabled=AF.busy||saving||pending>0||['failed','conflict'].includes(saveState);button.textContent=saving?'正在保存核对结果…':pending?'请核对剩余'+pending+'题':'完成核对并保存'}
const paintSaveWithAssessment=paintSaveState;paintSaveState=function(){paintSaveWithAssessment();afPaintCompletion()};
const sevenAfterRender=window.ShijiUX.afterRender;window.ShijiUX.afterRender=function(...args){sevenAfterRender?.apply(this,args);if(args[0]==='compose')cpPaintAdding();afPaintCompletion()};
const practiceAnalysisWithActions=iaPracticeDetail;iaPracticeDetail=function(s){const content=practiceAnalysisWithActions(s);if(s.status!=='completed')return content;const bad=iaPracticeRows(s).filter(r=>['wrong','partial','blank'].includes(r.result));if(!bad.length)return content+`<section class="panel ia-next-steps"><h3>下一步怎么练</h3><p>本次自评没有失分记录。可以隔天不看解答再练一次，核对是否能独立完成；这不是完整过程已掌握的证明。</p>${uxButton('再练一份','repeat',s.id,'small')}</section>`;const groups=new Map();for(const r of bad){if(!groups.has(r.node))groups.set(r.node,[]);groups.get(r.node).push(r)}return content+`<section class="panel ia-next-steps"><h3>下一步怎么练</h3><p>先回看这${bad.length}道失分或未作答题，写下订正；隔天不看解答复测原题，再安排少量同知识点练习。下面只依据本次自评结果，不推断具体解题过程。</p>${[...groups].map(([node,rows])=>`<div class="row"><div class="row-copy"><strong>${esc(N[node]?.name||'本次失分题')}</strong><small>${rows.length}道待巩固 · 先核对原答与参考</small></div><div class="inline">${rows.map(r=>piButton('回看第'+(s.ids.indexOf(r.a.qid)+1)+'题','attempt',r.a.id,'small')).join('')}${node!=='unknown'?piButton('同类练习','practice-node',node,'small'):''}</div></div>`).join('')}</section>`};


// Public display data is delivered with each requested question, not embedded in the initial script.
let OPTION_INDEX=null,optionIndexPromise=null;const OPTION_CACHE=new Map();
async function optionIndex(){if(OPTION_INDEX)return OPTION_INDEX;if(!optionIndexPromise){const pending=(ctx?privateRequest('/api/v1/public/option-projections'):publicRequest('/api/v1/public/option-projections')).then(value=>{OPTION_INDEX=new Map(value.questions.map(q=>[q.id,q.version_id]));return OPTION_INDEX}).finally(()=>{if(optionIndexPromise===pending)optionIndexPromise=null});optionIndexPromise=pending}return optionIndexPromise}
function rememberOptionProjection(value){const q=value?.question,r=value?.option_projection;if(q&&r&&r.id===q.id&&r.version_id===q.version_id)OPTION_CACHE.set(q.id,{...r,source:q.statement})}
const optionPublic=publicRequest;publicRequest=async function(...args){const value=await optionPublic(...args);rememberOptionProjection(value);return value};
const optionPrivate=privateRequest;privateRequest=async function(...args){const value=await optionPrivate(...args);rememberOptionProjection(value);return value};
const optionClear=clearPrivate;clearPrivate=function(){OPTION_INDEX=null;optionIndexPromise=null;OPTION_CACHE.clear();return optionClear()};
const optionDefault=bankQuestionStatement;bankQuestionStatement=function(q){const r=q&&OPTION_CACHE.get(q.id);if(!r||q.version_id!==r.version_id||q.statement!==r.source||q.options)return optionDefault(q);return bankMathText(r.stem)+renderOptions(r.options)+(r.attribution?'<div class="option-attribution">'+bankMathText(r.attribution)+'</div>':'')};
const optionPrepare=window.ShijiUX.prepare;window.ShijiUX.prepare=async function(page,id,qid){const value=await optionPrepare?.(page,id,qid);if(page==='bank')return value;let rows=[];if(page==='run')rows=Object.values(user()?.sessions.find(s=>s.id===id)?.snapshots||{});if(page==='study'){const item=id==='paper'?user()?.papers.find(p=>p.id===qid):user()?.sessions.find(s=>s.id===qid);rows=Object.values(item?.snapshots||{})}if(page==='compose')rows=CP.ids.map(q=>CP.snapshots[q]||Q[q]).filter(Boolean);if(page==='paper-question'){const item=user()?.papers.find(p=>p.id===id);if(item?.snapshots[qid])rows=[item.snapshots[qid]]}if(page==='attempt-question'){const a=user()?.attempts.find(a=>a.id===id);if(a?.question_snapshot)rows=[a.question_snapshot]}if(!rows.length)return value;const g=generation;let index;try{index=await optionIndex()}catch(error){if(error.name==='AbortError')throw error;return value}for(let i=0;i<rows.length;i+=6){await Promise.all(rows.slice(i,i+6).filter(q=>index.get(q.id)===q.version_id&&!OPTION_CACHE.has(q.id)).map(async q=>{try{await(ctx?privateRequest('/api/v1/library/questions/'+encodeURIComponent(q.id)+'?view=prompt'):publicRequest('/api/v1/public/questions/'+encodeURIComponent(q.id)+'?view=prompt'))}catch(error){if(error.name==='AbortError')throw error}}));if(!isCurrent(g))return}return value};

// Private school-paper receipt is separate from completed learning archives.
const SI_STATUS={received:'已收到 · 等待人工受理',processing:'人工处理中',needs_info:'需要补充资料',filed:'已入学习档案',failed:'处理失败',cancelled:'已取消'};
function siButton(label,action,id='',extra=''){return `<button type="button" class="button small ${extra}" data-si-action="${esc(action)}" data-si-id="${esc(id)}">${esc(label)}</button>`}
function siDate(value){return piDate(typeof value==='number'?new Date(value*1000).toISOString():value)}
function siEntry(){return `<section class="panel si-entry no-print"><div><h3>校内试卷</h3><p class="cp-meta">上传原卷与作答扫描，查看人工受理进度。完成整理后才进入学习档案。</p></div>${siButton('上传校内试卷 / 查看进度','open','','primary')}</section>`}
const siLearning=uxLearning;uxLearning=function(...args){return siLearning(...args)+(user()?siEntry():'')};
async function siOpen(){
 if(!user())return requireUser(siOpen);
 const g=generation,target=learner,capture=ctx,dialog=$('#modal');
 modal(modalHead('校内试卷上传与处理进度','仅保存在你的个人空间；当前由人工核对原题、作答和评分，不会自动判卷。')+`<div id="siHost"><form id="siUpload"><label class="field">选择PDF或图片<input id="siFile" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" required></label><p class="cp-meta">每次上传1个文件，最大4 MiB。多页请优先合为PDF；不同文件会分别受理。上传不会覆盖原考试成绩，也不代表已经完成学习。</p><button type="submit" class="button primary">上传并提交受理</button><p id="siFeedback" role="status" aria-live="polite"></p></form><div class="panel-head"><h3>我的处理进度</h3>${siButton('刷新进度','refresh')}</div><div id="siList"><p role="status">正在读取…</p></div></div>`);
 const host=$('#siHost'),form=$('#siUpload'),feedback=$('#siFeedback'),list=$('#siList');let rows=[],cursor=null,busy=false,uploadKey=null,fileSignature=null;
 const current=()=>isCurrent(g)&&learner===target&&ctx?.account?.id===capture?.account?.id&&dialog.open&&host.isConnected;
 const base='/api/v1/learners/'+encodeURIComponent(target)+'/school-intakes';
 const request=(p,options={})=>privateRequest(p,options,options.method&&options.method!=='GET'?'records:write':'records:read',g,capture,target);
 function lock(value){busy=value;host.querySelectorAll('button,input').forEach(e=>e.disabled=value)}
 function paint(){list.innerHTML=rows.length?rows.map(row=>`<article class="si-request"><div><strong>${esc(row.filename)}</strong><p class="cp-meta">${esc(siDate(row.created_at))} · ${Math.ceil(row.size/1024)} KiB</p><span class="pill">${esc(SI_STATUS[row.status]||'状态待确认')}</span>${row.reason_code?`<p class="cp-meta">${esc(siReason(row.reason_code)||'请等待人工核对处理说明。')}</p>`:''}</div><div class="inline"><a class="button small" href="${base}/${encodeURIComponent(row.id)}/attachment" download>下载已上传文件</a>${row.status==='filed'&&row.paper_id?`<button class="button small primary" data-si-paper="${esc(row.paper_id)}">查看学习档案</button>`:''}${row.status==='failed'?siButton('重试处理','retry',row.id):''}${['received','needs_info','failed'].includes(row.status)?siButton('取消受理','cancel',row.id):''}</div></article>`).join('')+(cursor?siButton('加载更早记录','more'):''):'<p class="cp-meta">还没有上传记录。已完成的历史试卷仍在学习档案中。</p>'}
 async function load(more=false){try{const value=await request(base+(more&&cursor?'?cursor='+encodeURIComponent(cursor):''));if(!current())return;rows=more?[...rows,...value.intakes]:value.intakes;cursor=value.next_cursor;paint()}catch(error){if(current())list.innerHTML=`<p role="alert">${esc(siReason(error.code)||error.message)}</p>${siButton('重试读取','refresh')}`}}
 form.onsubmit=async event=>{
  event.preventDefault();if(busy)return;const file=$('#siFile').files?.[0];if(!file)return;
  const ext=file.name.split('.').pop().toLowerCase(),mime={pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png'}[ext];
  if(!mime){feedback.textContent='请选择PDF、JPEG或PNG文件。';return}if(file.size===0||file.size>4*1024*1024){feedback.textContent='文件须大于0且不超过4 MiB；请压缩或分开上传。';return}
  const signature=[file.name,file.size,file.lastModified].join('|');if(signature!==fileSignature){fileSignature=signature;uploadKey=crypto.randomUUID()}
  lock(true);feedback.textContent='正在上传，请等待受理回执…';
  try{await request(base,{method:'POST',headers:{'Content-Type':mime,'X-Filename':encodeURIComponent(file.name),'Idempotency-Key':uploadKey},body:file});if(!current())return;form.reset();uploadKey=null;fileSignature=null;feedback.textContent='已收到文件，等待人工受理。你可以在下方查看进度。';await load()}
  catch(error){if(current())feedback.textContent=siReason(error.code)||error.message||'上传未确认，请保留当前文件后重试。'}finally{if(current())lock(false)}
 };
 host.onclick=async event=>{
  const paper=event.target.closest('[data-si-paper]');if(paper){dialog.close();go('study/paper/'+encodeURIComponent(paper.dataset.siPaper));return}
  const button=event.target.closest('[data-si-action]');if(!button||busy)return;const action=button.dataset.siAction;
  if(action==='refresh'||action==='more'){lock(true);await load(action==='more');if(current())lock(false);return}
  const row=rows.find(r=>r.id===button.dataset.siId);if(!row||!['retry','cancel'].includes(action))return;
  lock(true);feedback.textContent=action==='retry'?'正在重新提交处理…':'正在取消受理…';
  const key=button.dataset.siKey||(button.dataset.siKey=crypto.randomUUID());
  try{await request(base+'/'+encodeURIComponent(row.id)+'/'+action,{method:'POST',headers:{'Idempotency-Key':key},body:JSON.stringify({expected_revision:row.revision})});if(!current())return;feedback.textContent=action==='retry'?'已重新提交，原文件保留。':'已取消受理；原有学习档案未改变。';await load()}
  catch(error){if(current())feedback.textContent=siReason(error.code)||error.message}finally{if(current())lock(false)}
 };
 await load();
}
function siReason(code){const known={body_too_large:'文件超过4 MiB，请压缩或分开上传。',school_intake_too_large:'文件超过4 MiB，请压缩或分开上传。',invalid_content_length:'无法确认文件大小，请重新选择文件。',unsupported_file_type:'只支持PDF、JPEG和PNG。',unsupported_media_type:'只支持PDF、JPEG和PNG。',invalid_file_content:'文件内容与格式不符，请重新导出原卷。',invalid_attachment:'文件内容与格式不符，请重新导出原卷。',invalid_file:'无法识别文件格式，请重新导出。',invalid_filename:'请使用普通文件名，不含路径或特殊控制字符。',extension_mismatch:'文件扩展名与格式不符，请重新导出。',idempotency_conflict:'同一次提交的文件发生变化，请重新选择后提交。',revision_conflict:'状态已更新，请刷新后再操作。',invalid_status_transition:'该记录状态已变化，请刷新后再操作。',not_found:'当前账号无法访问这份受理记录。',manual_review:'等待人工核对原题、作答和评分。',unreadable:'文件难以辨认，请上传更清晰的扫描。',missing_pages:'原卷缺少页面，请补齐完整原卷后重新上传。',processing_error:'人工处理未完成，可重试提交原文件。',other:'请核对原卷资料，必要时补充完整扫描。',additional_information_required:'请补充更清晰的原卷或完整页面后重新上传。'};return known[code]||''}
document.addEventListener('click',event=>{const b=event.target.closest('[data-si-action="open"]');if(!b)return;event.preventDefault();void siOpen().catch(noticeError)});
const siStudy=uxStudy;uxStudy=function(kind,id){return siStudy(kind,id)+(user()&&kind==='paper'?`<section class="panel no-print" data-si-original="${esc(id)}" hidden></section>`:'')};
async function siOriginal(){const box=$('[data-si-original]');if(!box||!user())return;const g=generation,target=learner,capture=ctx,pid=box.dataset.siOriginal;try{const path='/api/v1/learners/'+encodeURIComponent(target)+'/school-intakes';const value=await privateRequest(path+'?paper_id='+encodeURIComponent(pid),{},'records:read',g,capture,target);if(!isCurrent(g)||learner!==target||!box.isConnected)return;const rows=value.intakes.filter(r=>r.status==='filed'&&r.paper_id===pid);if(!rows.length)return;box.hidden=false;box.innerHTML='<h3>已上传的原卷文件</h3><div class="inline">'+rows.map(r=>`<a class="button small" href="${path}/${encodeURIComponent(r.id)}/attachment" download>${esc(r.filename)} · 下载原件</a>`).join('')+'</div>'+(value.next_cursor?siButton('查看全部处理记录','open'):'')}catch(error){if(isCurrent(g)&&learner===target&&box.isConnected){box.hidden=false;box.innerHTML='<p class="cp-meta">上传原件暂未载入，可从处理进度中重试查看。</p>'+siButton('查看上传进度','open')}}}
const siAfter=window.ShijiUX.afterRender;window.ShijiUX.afterRender=function(...args){const value=siAfter?.(...args);void siOriginal();return value};

/* SHIJI_KNOWLEDGE_RESTORE_20261130_V5 */
/* Legacy knowledge page restoration candidate. Loaded AFTER learning-ux.js. No writes or requests. */
((windowButton)=>{
'use strict';
const domains=PI_DOMAINS.map(([id,name])=>({id,name}));
const C={get nodes(){return nodes.filter(n=>n.id!=='unknown')}};
const allowed=n=>!PI.stage||(n.stages||[]).includes(PI.stage);
let selectedDomain='number';
function krExamPapers(){if(!user())return [];return [...user().papers,...user().sessions.filter(s=>!s.retest&&s.status==='completed'&&s.source_type?.endsWith(':exam')).map(s=>({...s,date:s.completed||s.created}))]}
function piFacts(){
 if(!user())return [];
 const ids=new Set(krExamPapers().map(p=>p.id));
 return attempts().filter(a=>a.type!=='correction'&&a.kind!=='复测'&&ids.has(a.paper||a.session)).map(a=>{const q=a.question_snapshot||Q[a.qid]||{},node=q.node||q.knowledge?.primary||'unknown';return {a,q,node,domain:piDomain(node),result:viewResult(a.result)}});
}
function countFor(ns){const ids=new Set(ns.map(n=>n.id));return piCount(piFacts().filter(r=>ids.has(r.node)))}
const D={get node_counts(){return Object.fromEntries(C.nodes.map(n=>[n.id,countFor([n])]))},get papers(){return krExamPapers()},get questions(){return piFacts()}};
function piNodeRows(id){return piFacts().filter(r=>r.node===id)}
function krPracticeFacts(){if(!user())return [];const ids=new Set(user().sessions.filter(s=>s.status==='completed'&&(s.retest||!s.source_type?.endsWith(':exam'))).map(s=>s.id));return attempts().filter(a=>a.type!=='correction'&&ids.has(a.session)).map(a=>{const q=a.question_snapshot||Q[a.qid]||{},node=q.node||q.knowledge?.primary||'unknown';return {a,q,node,domain:piDomain(node),result:viewResult(a.result)}})}
function krPaperRoute(id){return user()?.papers.some(p=>p.id===id)?'insights/'+id:'study/practice/'+id}
function krAnalysisLink(id){return user()?.papers.some(p=>p.id===id)?windowButton('原卷分析','analysis',id,'small'):`<button class="button small" data-go="${esc(krPaperRoute(id))}">考试回看</button>`}
const piButton=(label,action,value='',cls='',rich=false)=>['attempt','analysis','practice-node'].includes(action)?windowButton(label,action,value,cls,rich):`<button type="button" class="button ${cls}" data-kr-action="${action}" data-value="${esc(value)}">${rich?label:esc(label)}</button>`;
function attentionClass(c){const n=c.correct+c.wrong;return !n?'attention-empty':c.correct/n<.7?'attention-red':c.correct/n<.8?'attention-yellow':'attention-neutral'}
function attentionColor(c){return {'attention-red':'#b54b42','attention-yellow':'#b99025','attention-empty':'#bdbdbd','attention-neutral':'#222'}[attentionClass(c)]}
/* Default: accumulated performance. Knowledge structure uses the selected monochrome D3 force tree. */
let chartMode='bars',chartEventsReady=false;
const domainIntroductions={number:'研究数的性质、运算，以及代数式的表示与变形。',equation:'用等式与不等式描述关系，求解并讨论条件。',function:'研究变量间的对应关系、变化规律及其图像。',geometry:'研究图形性质、空间关系与几何证明。',statistics:'从数据中提取信息，分析随机现象与不确定性。',application:'综合运用数学工具，完成建模、计数与推理论证。'};

const domainIntroductionLines={number:['研究数的性质、运算，','以及代数式的表示与变形。'],equation:['用等式与不等式描述关系，','求解并讨论条件。'],function:['研究变量间的对应关系，','变化规律及其图像。'],geometry:['研究图形性质、空间关系','与几何证明。'],statistics:['从数据中提取信息，','分析随机现象与不确定性。'],application:['综合运用数学工具，','完成建模、计数与推理论证。']};
function domainCorrectRate(c){const n=c.correct+c.wrong;return n?(100*c.correct/n).toFixed(1).replace(/\.0$/,'')+'%':'—'}

const networkIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 2M7 7l3 11m7-9l-7 9"/><circle cx="6" cy="6" r="3"/><circle cx="18" cy="9" r="3"/><circle cx="10" cy="19" r="3"/></svg>';
const performanceIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16M4 12h12M4 19h8"/></svg>';
const grouping={
 number:[['数与运算',['rational','arithmetic','powers']],['绝对值',['distance','absolute','absolute-min','nonnegative']],['式的运算',['polynomial','factor','fraction','radical']],['整数与数论',['divisibility','divisors','gcd','congruence']],['数列与代数拓展',['telescoping','products','sets','complex','sequence','recursion']]],
 equation:[['基础方程',['linear','systems','definition','quadratic','fraction-eq']],['含参与特殊方程',['parameter','integer','absolute-eq','identity','floor','structured']],['不等式与最值',['linear-ineq','quadratic-ineq','inequalities','equality-case','parameter-range']]],
 function:[['初中函数',['coordinate','linear-fn','inverse','quadratic-fn']],['高中函数',['properties','exponential','trig','transform','derivative']],['竞赛函数',['functional-eq']]],
 geometry:[['平面几何',['lines','triangles','quadrilaterals','similarity','circle','transform-geo','trig-geo','construction']],['向量与空间',['vectors','solid','space-vectors']],['解析几何',['analytic','conics']],['几何拓展',['advanced-plane','geometry-method']]],
 statistics:[['数据与统计',['data','summary','sampling','regression']],['随机与概率',['probability','counting-prob','conditional','distributions','expectation']]],
 application:[['应用与实践',['model','exploration']],['组合与证明',['counting','inclusion','pigeonhole','constructive','invariant','graph']]]
};
function chartGroups(){return domains.flatMap(d=>(grouping[d.id]||[]).map(([name,ids],i)=>({id:`group:${d.id}:${i}`,name,domain_id:d.id,nodes:C.nodes.filter(n=>ids.includes(n.id.split('.')[1])&&n.domain_id===d.id&&allowed(n))}))).filter(g=>g.nodes.length)}
let graphScript;
function loadGraphScript(){
 if(window.d3)return Promise.resolve();
 if(!graphScript)graphScript=new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  script.src='d3.v7.9.0.min.js';
  script.onload=resolve;
  script.onerror=()=>{script.remove();graphScript=null;reject(new Error('知识图暂未加载，请重试。'))};
  document.head.append(script);
 });
 return graphScript;
}
function renderOverview(){
 const eligible=C.nodes.filter(allowed),tot=countFor(eligible);
 document.querySelector('#scopeCorrect').textContent=tot.correct;document.querySelector('#scopeWrong').textContent=tot.wrong;
 document.querySelector('#totalOverview').textContent=`累计 ${D.papers.length} 份试卷 · ${D.questions.length} 道编号题`;
 document.querySelector('#chartTitle').textContent=chartMode==='force'?'知识结构':'掌握情况';
 const toggle=document.querySelector('#structureToggle');toggle.innerHTML=(chartMode==='force'?performanceIcon:networkIcon)+`<span>${chartMode==='force'?'掌握情况':'知识结构'}</span>`;toggle.setAttribute('aria-label',chartMode==='force'?'掌握情况':'知识结构');toggle.title=chartMode==='force'?'返回掌握情况':'知识结构';toggle.setAttribute('aria-pressed',String(chartMode==='force'));
 document.querySelector('#barsView').classList.toggle('hidden',chartMode!=='bars');document.querySelector('#forceView').classList.toggle('hidden',chartMode!=='force');
 const records=domains.map(d=>({...d,counts:countFor(eligible.filter(n=>n.domain_id===d.id))}));
 document.querySelector('#domains').innerHTML=records.map((d,i)=>{const c=d.counts,total=c.correct+c.wrong;const correctWidth=total?c.correct/total*100:0,wrongWidth=total?c.wrong/total*100:0;return `<button data-domain="${d.id}" class="mastery-row ${attentionClass(c)} ${selectedDomain===d.id?'active':''}" aria-label="${d.name}，正确${c.correct}题，错误${c.wrong}题"><span class="domain-index">${String(i+1).padStart(2,'0')}</span><span class="domain-editorial"><span class="domain-title"><i class="attention-dot ${attentionClass(c)}"></i>${d.name}</span><span class="domain-description" title="${domainIntroductions[d.id]}">${domainIntroductionLines[d.id].map(esc).join('<br>')}</span></span><span class="domain-distribution"><span class="domain-total">${total?`已收录 ${total} 题`:'暂无作答记录'}</span><span class="domain-rate" title="正确率＝正确题数÷已收录题数"><small>正确率</small><b>${domainCorrectRate(c)}</b></span><span class="distribution-track"><span class="distribution-correct" style="width:${correctWidth}%"></span><span class="distribution-wrong" style="width:${wrongWidth}%"></span></span></span><span class="domain-numbers"><span class="correct-number"><small>正确</small><b>${total?c.correct:'—'}</b></span><span class="wrong-number"><small>错误</small><b>${total?c.wrong:'—'}</b></span></span></button>`}).join('');
 if(!chartEventsReady){toggle.addEventListener('click',()=>{chartMode=chartMode==='bars'?'force':'bars';renderOverview()});chartEventsReady=true}
 if(chartMode==='force'){
  const frame=$('#krKnowledge'),g=generation;
  if(window.d3)renderKnowledgeTree();
  else void loadGraphScript().then(()=>{if(isCurrent(g)&&frame?.isConnected&&chartMode==='force')renderKnowledgeTree()}).catch(error=>{if(isCurrent(g)&&frame?.isConnected)noticeError(error)});
 }else stopKnowledgeTree();
 renderNodes();
}

function krMatrix(){
 const eligible=piVisibleNodes().filter(n=>piDomain(n.id)===PI.domain),facts=piFacts(),practice=krPracticeFacts(),size=window.matchMedia('(max-width:720px)').matches?3:5;
 const papers=krExamPapers().slice().sort((a,b)=>String(a.date||'').localeCompare(String(b.date||''))||a.id.localeCompare(b.id)),max=Math.max(0,papers.length-size);
 PI.window=Math.min(max,Math.max(0,PI.window));
 const end=papers.length-PI.window,recent=papers.slice(Math.max(0,end-size),end),hasPractice=practice.length>0;
 let rows=eligible.map((n,index)=>{const records=facts.filter(r=>r.node===n.id),p=practice.filter(r=>r.node===n.id);return {n,index,records,s:piCount(records),p:piCount(p),latest:records.filter(r=>['wrong','partial','blank'].includes(r.result)).map(r=>r.a.at||'').sort().at(-1)||''}});
 const unseen=rows.filter(r=>!r.s.total&&!r.p.total),showUnknown=rows.some(r=>r.s.unknown||r.p.unknown);
 rows=rows.filter(r=>r.s.total||r.p.total).sort((a,b)=>PI.sort==='recent'?b.latest.localeCompare(a.latest)||b.s.wrong-a.s.wrong||a.index-b.index:PI.sort==='catalog'?a.index-b.index:b.s.wrong-a.s.wrong||b.latest.localeCompare(a.latest)||a.index-b.index);
 const control=(label,value,disabled)=>`<button type="button" data-kr-action="window" data-value="${value}" ${disabled?'disabled':''}>${label}</button>`;
 return `<section class="kr-matrix"><div class="knowledge-head"><div><h2>${esc(domains.find(d=>d.id===PI.domain)?.name||'知识点')}</h2><p>${rows.length} 项有作答记录 / ${eligible.length} 项知识目录</p></div><select data-kr-filter="sort" aria-label="知识点排序"><option value="wrong" ${PI.sort==='wrong'?'selected':''}>错误较多优先</option><option value="recent" ${PI.sort==='recent'?'selected':''}>最近出错优先</option><option value="catalog" ${PI.sort==='catalog'?'selected':''}>知识目录顺序</option></select></div><div class="history-range" role="group" aria-label="考试记录时间范围"><span>${recent.length?`${piDate(recent[0].date).replaceAll('-','.')} — ${piDate(recent.at(-1).date).replaceAll('-','.')} · ${PI.window?'历史':'最近'}${recent.length}次 / 共${papers.length}次`:'尚无考试记录'}</span><span class="kr-period-controls">${control('← 更早','older',PI.window>=max)}${control('更新 →','newer',PI.window===0)}${control('回到最近','latest',PI.window===0)}</span></div><div class="table-wrap" role="region" aria-label="历次考试表现表格" tabindex="0"><table class="compact-knowledge"><thead><tr><th rowspan="2">知识点</th><th rowspan="2">累计正确</th><th rowspan="2">累计错误</th>${hasPractice?'<th rowspan="2">练习正确</th><th rowspan="2">练习错误</th>':''}${showUnknown?'<th rowspan="2">待核</th>':''}<th colspan="${Math.max(1,recent.length)}" class="history-heading">${PI.window?'历史':'最近'}${recent.length}次考试 · 正确 / 错误</th></tr><tr>${recent.map(p=>`<th class="history-date" title="${esc(p.title)}"><button class="history-exam-link" data-go="${esc(krPaperRoute(p.id))}" aria-label="查看${esc(p.date||'日期未知')} ${esc(p.title)}的分析">${p.date?esc((new Set(recent.map(x=>String(x.date||'').slice(0,4))).size>1?p.date:p.date.slice(5)).replaceAll('-','.')):'日期未知'}</button></th>`).join('')||'<th>—</th>'}</tr></thead><tbody>${rows.map(({n,s,p,records})=>`<tr class="${attentionClass(s)}"><td><button class="node-button" data-kr-action="node" data-value="${esc(n.id)}"><i class="attention-dot ${attentionClass(s)}"></i>${esc(n.name)}<small class="inline-rate">${domainCorrectRate(s)}</small><span class="node-arrow" aria-hidden="true">↗</span></button></td><td class="knowledge-correct">${s.correct}</td><td class="knowledge-wrong">${s.wrong}</td>${hasPractice?`<td>${p.correct}</td><td>${p.wrong}</td>`:''}${showUnknown?`<td>${s.unknown+p.unknown||'—'}</td>`:''}${recent.map(paper=>{const c=piCount(records.filter(r=>(r.a.paper||r.a.session)===paper.id));return `<td class="history-cell">${c.total?`<button class="history-record ${c.wrong?'has-error':''}" data-kr-action="matrix" data-value="${esc(n.id+'|'+paper.id)}" aria-label="${esc(n.name)}，${esc(paper.title)}，正确${c.correct}题，错误${c.wrong}题${c.unknown?'，待核'+c.unknown+'题':''}，查看题目"><span class="history-good">${c.correct}</span><span class="history-slash">/</span><span class="history-bad">${c.wrong}</span>${c.unknown?`<span title="未知结果"> · ${c.unknown}待核</span>`:''}</button>`:'<span class="history-absent">—</span>'}</td>`}).join('')||'<td>—</td>'}</tr>`).join('')||`<tr><td colspan="${4+recent.length+(hasPractice?2:0)+(showUnknown?1:0)}">暂无作答记录</td></tr>`}</tbody></table></div>${unseen.length?`<details class="unseen-nodes" ${!rows.length?'open':''}><summary>尚无作答记录 · ${unseen.length}项</summary><div class="pi-node-chips">${unseen.map(({n})=>piButton(n.name,'node',n.id,'small')).join('')}</div></details>`:''}${hasPractice?'<p class="kr-note">练习与复测另列，不计入考试正确率。</p>':''}</section>`;
}

/* Force-directed hierarchy using D3 v7; visual reference: D3 / Mike Bostock. */
let knowledgeSimulation=null,knowledgeTreeState=null,knowledgeZoom=null,treeManualCamera=false,treeEventsBound=false;
let treeCollapsed=new Set(),treeExpanded=new Set(),treePositions=new Map();
function createKnowledgeTreeData(){
 const groups=chartGroups();
 return {id:'math',name:'数学',kind:'root',counts:countFor(C.nodes.filter(allowed)),children:domains.map(d=>({id:'domain:'+d.id,name:d.name,kind:'domain',domain_id:d.id,counts:countFor(C.nodes.filter(n=>n.domain_id===d.id&&allowed(n))),children:groups.filter(g=>g.domain_id===d.id).map(g=>({id:g.id,name:g.name,kind:'group',domain_id:d.id,counts:countFor(g.nodes),children:g.nodes.map(n=>({id:'node:'+n.id,name:n.name,kind:'leaf',node_id:n.id,domain_id:d.id,counts:D.node_counts[n.id]}))}))}))};
}
function createTreeSimulation(nodes,links){
 return d3.forceSimulation(nodes).force('link',d3.forceLink(links).id(n=>n.id).distance(l=>l.target.depth===1?105:l.target.depth===2?66:32).strength(.9)).force('charge',d3.forceManyBody().strength(n=>n.depth===0?-180:n.depth===1?-150:n.depth===2?-95:-42)).force('x',d3.forceX().strength(.025)).force('y',d3.forceY().strength(.025)).force('collision',d3.forceCollide(n=>n.depth===0?24:n.depth===1?23:n.depth===2?14:5).iterations(2)).alphaDecay(.035).velocityDecay(.38);
}
function stopKnowledgeTree(){if(knowledgeSimulation)knowledgeSimulation.stop()}
function treeReadout(n){const data=n.data||n,c=data.counts;document.querySelector('#treeSelectionName').textContent=data.name;document.querySelector('#treeSelectionStats').textContent=(c.correct+c.wrong?`正确 ${c.correct} / 错误 ${c.wrong} · 正确率 ${domainCorrectRate(c)}`:c.unknown?'':'暂无作答记录')+(c.unknown?`${c.correct+c.wrong?' · ':''}待核 ${c.unknown}，不计正确率`:'')}
function fitKnowledgeTree(animate=true){
 if(!knowledgeTreeState)return;const {svg,nodes}=knowledgeTreeState;if(!nodes.length)return;
 const minX=d3.min(nodes,n=>n.x)-45,maxX=d3.max(nodes,n=>n.x)+100,minY=d3.min(nodes,n=>n.y)-35,maxY=d3.max(nodes,n=>n.y)+35;
 const scale=Math.min(1.5,1000/Math.max(1,maxX-minX),570/Math.max(1,maxY-minY)),transform=d3.zoomIdentity.translate(550-(minX+maxX)/2*scale,325-(minY+maxY)/2*scale).scale(scale);
 treeManualCamera=false;if(animate)svg.transition().duration(300).call(knowledgeZoom.transform,transform);else svg.call(knowledgeZoom.transform,transform);
}
function renderKnowledgeTree(){
 stopKnowledgeTree();if(typeof d3==='undefined'){document.querySelector('#treeMessage').textContent='本地图表库加载失败，请刷新页面。';return}
 const svg=d3.select('#knowledgeTree'),viewport=svg.select('#knowledgeViewport'),level=Number(document.querySelector('#treeDepth').value),root=d3.hierarchy(createKnowledgeTreeData());
 root.descendants().forEach(n=>{n.id=n.data.id});
 const layout=d3.tree().size([2*Math.PI,280]);layout(root);root.descendants().forEach(n=>{const angle=n.x-Math.PI/2,r=n.y,prev=treePositions.get(n.id);n.x=prev?.x??Math.cos(angle)*r;n.y=prev?.y??Math.sin(angle)*r});
 const nodes=root.descendants().filter(n=>(n.depth<=level||n.ancestors().slice(1).some(p=>treeExpanded.has(p.id)))&&!n.ancestors().slice(1).some(p=>treeCollapsed.has(p.id))),ids=new Set(nodes.map(n=>n.id)),links=root.links().filter(l=>ids.has(l.source.id)&&ids.has(l.target.id));
 viewport.selectAll('*').remove();
 const link=viewport.append('g').attr('class','knowledge-links').selectAll('line').data(links).join('line');
 const node=viewport.append('g').attr('class','knowledge-nodes').selectAll('g').data(nodes,n=>n.id).join('g').attr('class',n=>'knowledge-node depth-'+n.depth+(treeCollapsed.has(n.id)?' collapsed':'')).attr('data-tree-node',n=>n.id).attr('role','button').attr('tabindex',0).attr('aria-expanded',n=>n.children?.length?String(!treeCollapsed.has(n.id)&&nodes.some(child=>child.parent===n)):null).attr('aria-label',n=>`${n.data.name}，正确${n.data.counts.correct}，错误${n.data.counts.wrong}`);
 node.append('circle').attr('class','node-hit-area').attr('r',13).attr('fill','transparent');
 node.append('circle').attr('class','tree-dot').attr('r',n=>n.depth===0?6:n.depth===1?4.7:n.depth===2?3.3:2.4).attr('fill',n=>attentionColor(n.data.counts)).attr('stroke',n=>treeCollapsed.has(n.id)?attentionColor(n.data.counts):'none').attr('stroke-width',n=>treeCollapsed.has(n.id)?1:0);
 node.append('title').text(n=>`${n.data.name}\n正确 ${n.data.counts.correct} / 错误 ${n.data.counts.wrong}${n.data.kind==='leaf'?'\n查看题目':'\n点击展开或收起分支'}`);
 node.append('text').attr('class','tree-label').attr('x',n=>n.x<0?-9:9).attr('y',-4).attr('text-anchor',n=>n.x<0?'end':'start').text(n=>n.data.name);
 node.append('text').attr('class','tree-count').attr('x',n=>n.x<0?-9:9).attr('y',13).attr('text-anchor',n=>n.x<0?'end':'start').text(n=>n.data.counts.correct+n.data.counts.wrong?`${n.data.counts.correct} / ${n.data.counts.wrong}`:'—');
 function activate(event,n){event.stopPropagation();treeReadout(n);if(n.data.kind==='leaf'){openNode(n.data.node_id);return}if(n.data.domain_id){selectedDomain=n.data.domain_id;renderNodes()}const hasVisibleChildren=nodes.some(child=>child.parent===n);if(hasVisibleChildren){treeCollapsed.add(n.id);treeExpanded.delete(n.id)}else{treeCollapsed.delete(n.id);treeExpanded.add(n.id)}renderKnowledgeTree()}
 node.on('pointerenter',(event,n)=>treeReadout(n)).on('click',(event,n)=>{if(event.defaultPrevented)return;activate(event,n)}).on('keydown',(event,n)=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();activate(event,n)}});
 knowledgeZoom=d3.zoom().scaleExtent([.2,5]).on('zoom',event=>{if(event.sourceEvent)treeManualCamera=true;viewport.attr('transform',event.transform);document.querySelector('#treeZoomValue').textContent=Math.round(event.transform.k*100)+'%';updateTreeLabels()});
 svg.call(knowledgeZoom).on('dblclick.zoom',null);
 knowledgeSimulation=createTreeSimulation(nodes,links).stop();for(let i=0;i<160;i++)knowledgeSimulation.tick();
 function tick(){link.attr('x1',l=>l.source.x).attr('y1',l=>l.source.y).attr('x2',l=>l.target.x).attr('y2',l=>l.target.y);node.attr('transform',n=>`translate(${n.x},${n.y})`);nodes.forEach(n=>treePositions.set(n.id,{x:n.x,y:n.y}));}
 knowledgeTreeState={svg,viewport,node,nodes,links,tick};tick();
 node.call(d3.drag().container(viewport.node()).on('start',(event,n)=>{treeManualCamera=true;if(!event.active)knowledgeSimulation.alphaTarget(.25).restart();n.fx=n.x;n.fy=n.y;treeReadout(n)}).on('drag',(event,n)=>{n.fx=event.x;n.fy=event.y}).on('end',(event,n)=>{n.fx=null;n.fy=null;if(!event.active)knowledgeSimulation.alphaTarget(0);treeManualCamera=!document.querySelector('#treeAutoFit').checked}));
 knowledgeSimulation.on('tick',tick).on('end',()=>{if(document.querySelector('#treeAutoFit').checked&&!treeManualCamera)fitKnowledgeTree(true)});
 if(document.querySelector('#treeAutoFit').checked&&!treeManualCamera)fitKnowledgeTree(false);else{const t=d3.zoomTransform(svg.node());viewport.attr('transform',t)}
 updateTreeLabels();treeReadout(root);document.querySelector('#treeMessage').textContent='';knowledgeSimulation.alpha(.23).restart();
 if(!treeEventsBound){bindKnowledgeTreeControls();treeEventsBound=true}
}
function treeLabelCollision(){
 let nodes=[];
 function force(alpha){
  const k=knowledgeTreeState?d3.zoomTransform(knowledgeTreeState.svg.node()).k:1;
  for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++){
   const a=nodes[i],b=nodes[j],ra=a.labelBox||{x:-6,y:-6,width:12,height:12},rb=b.labelBox||{x:-6,y:-6,width:12,height:12};
   const ax=(a.x+a.vx)*k+ra.x,ay=(a.y+a.vy)*k+ra.y,bx=(b.x+b.vx)*k+rb.x,by=(b.y+b.vy)*k+rb.y;
   const ox=Math.min(ax+ra.width,bx+rb.width)-Math.max(ax,bx)+5,oy=Math.min(ay+ra.height,by+rb.height)-Math.max(ay,by)+5;
   if(ox<=0||oy<=0)continue;
   const strength=Math.min(.45,alpha*2),sx=ax+ra.width/2<bx+rb.width/2?-1:1,sy=ay+ra.height/2<by+rb.height/2?-1:1;
   if(ox<oy){const d=ox/k*strength;a.vx+=sx*d;b.vx-=sx*d}else{const d=oy/k*strength;a.vy+=sy*d;b.vy-=sy*d}
  }
 }
 force.initialize=value=>{nodes=value};return force;
}
function updateTreeLabels(){
 if(!knowledgeTreeState)return;
 const {node,svg}=knowledgeTreeState,t=d3.zoomTransform(svg.node()),all=document.querySelector('#treeLabels').checked;
 node.selectAll('text').attr('transform',`scale(${1/t.k})`);
 node.classed('labels-visible',n=>n.depth<=1||(n.depth===2&&t.k>=1.15)||all||(n.depth===3&&t.k>=2));
 node.each(function(n){
  if(!this.classList.contains('labels-visible')){n.labelBox=null;return}
  const boxes=[...this.querySelectorAll('text')].map(e=>e.getBBox()),x=Math.min(-6,...boxes.map(b=>b.x)),y=Math.min(-6,...boxes.map(b=>b.y));
  n.labelBox={x,y,width:Math.max(6,...boxes.map(b=>b.x+b.width))-x,height:Math.max(6,...boxes.map(b=>b.y+b.height))-y};
 });
 if(knowledgeSimulation){knowledgeSimulation.force('labels',treeLabelCollision());if(treeManualCamera)knowledgeSimulation.alpha(Math.max(.12,knowledgeSimulation.alpha())).restart()}
}
function bindKnowledgeTreeControls(){
 document.querySelector('#treeDepth').addEventListener('change',()=>{treeCollapsed.clear();treeExpanded.clear();renderKnowledgeTree()});
 document.querySelector('#treeLabels').addEventListener('change',updateTreeLabels);
 document.querySelector('#treeAutoFit').addEventListener('change',e=>{if(e.target.checked)fitKnowledgeTree(true)});
 document.querySelector('#treeFit').addEventListener('click',()=>fitKnowledgeTree(true));
 document.querySelector('#treeExpand').addEventListener('click',()=>{treeCollapsed.clear();treeExpanded.clear();document.querySelector('#treeDepth').value='3';renderKnowledgeTree()});
 document.querySelector('#treeZoomIn').addEventListener('click',()=>{treeManualCamera=true;knowledgeTreeState.svg.transition().duration(200).call(knowledgeZoom.scaleBy,1.3)});
 document.querySelector('#treeZoomOut').addEventListener('click',()=>{treeManualCamera=true;knowledgeTreeState.svg.transition().duration(200).call(knowledgeZoom.scaleBy,1/1.3)});
}


function renderNodes(){selectedDomain=PI.domain;const host=document.querySelector('#krMatrix');if(host)host.innerHTML=user()?krMatrix():''}
/* V3: restore complete node detail, retaining V2 graph and counting rules. */
function krSnapshot(a){return a.question_snapshot||user()?.papers.find(p=>p.id===a.paper)?.snapshots?.[a.qid]||user()?.sessions.find(s=>s.id===a.session)?.snapshots?.[a.qid]||null}
function krExamDate(r){const p=krExamPapers().find(p=>p.id===(r.a.paper||r.a.session));return String(p?.date||r.a.at||'')}
function krNodeDiagnosis(a){
 if(!user())return '';
 if(typeof dgOriginalAttempt==='function'&&dgOriginalAttempt(a))return typeof archiveData!=='undefined'&&archiveData?dgContent(archiveData,a):'<p>原始分析尚未载入；未以其他题目或当前解法替代。</p>';
 return '<p>这次作答未保存原始逐题分析；不根据正确或错误结果补造原因。</p>';
}
function krNodeCard(r,node){
 const a=r.a,q=krSnapshot(a),paper=a.paper||a.session,raw=typeof archiveData!=='undefined'&&archiveData&&typeof dgArchiveAttempt==='function'?dgArchiveAttempt(archiveData,a)?.raw_private_evidence||{}:{};
 const text=value=>value==null?'<span class="muted">原记录未提供。</span>':bankMathText(String(value)).replace(/\n/g,'<br>');
 return `<article class="kr-node-card" data-kr-attempt-card="${esc(a.id)}"><div class="kr-card-meta"><span>${esc(piDate(krExamDate(r)))} · ${esc(piPaperLabel(paper))} · ${esc(q?.title||a.qid)}</span><span>${displayPill(r.result)}${a.points_lost==null?'':' · 失分 '+esc(scoreText(a.points_lost))+' 分'}</span></div>${q?`<div class="math-statement rich-math">${bankQuestionStatement(q)}${renderOptions(q.options)}</div><div class="kr-card-figures">${figureHTML(q)}</div>`:'<p class="revision-note">当时题干未记录；未套用当前题库版本。请查看原卷。</p>'}<div class="kr-card-tags"><span>${esc(N[node].name)}</span>${windowButton('练同类题','practice-node',node,'same-type')}</div><section class="kr-original-answer"><h3>原始作答</h3><div class="rich-math">${a.answer===''?'<span class="muted">原答为空（保留原记录）。</span>':text(a.answer??raw.student_answer)}</div><p>原成绩 ${esc(scoreText(a.earned))} / ${esc(scoreText(a.max))} 分 · ${esc(piResultSource(a))}</p></section><details class="kr-card-analysis"><summary>分析</summary><section><h3>原始核对记录</h3><div class="rich-math">${text(raw.checked_answer??raw.answer_verification)}</div></section>${krNodeDiagnosis(a)}<section><h3>当时题目答案</h3><div class="rich-math">${text(q?.answer)}</div></section><section><h3>完整解题过程</h3><div class="rich-math">${q?.solution?text(q.solution):'原记录未保存完整解法；未以当前题库版本冒充当时版本。'}</div>${q&&q.version!=null?figureHTML(q,'solution'):''}</section></details><div class="kr-card-links">${krAnalysisLink(paper)} ${windowButton('查看这次作答','attempt',a.id,'small')}</div></article>`;
}
async function openNode(id,onlyWrong=false,filter=null){
 if(!N[id])return;
 if(!user()){modal(modalHead(N[id].name,'知识结构')+`<div class="kr-dialog"><p>${esc(N[id].desc||'')}</p><p>登录后查看自己的考试表现、错题与原卷分析。</p></div><div class="modal-footer">${btn('关闭','close')}</div>`);return}
 const exams=piNodeRows(id),practice=krPracticeFacts().filter(r=>r.node===id),examCount=piCount(exams),practiceCount=piCount(practice);
 const ordered=exams.slice().sort((a,b)=>krExamDate(b).localeCompare(krExamDate(a))||String(b.a.id).localeCompare(String(a.a.id))),recent=ordered.slice(0,5).reverse();
 const rows=ordered.filter(r=>(!onlyWrong||['wrong','partial','blank'].includes(r.result))&&(!filter||(filter.attempt?r.a.id===filter.attempt:(r.a.paper||r.a.session)===filter.paper)));
 const shown=filter?rows:ordered.filter(r=>!onlyWrong||['wrong','partial','blank'].includes(r.result));
 const snapshots=shown.map(r=>krSnapshot(r.a)).filter(Boolean);
 if(snapshots.some(q=>q.figure_refs&&(!Array.isArray(q.figure_refs)||q.figure_refs.some(ref=>!ref.asset_id)))){
  const g=generation,from=route();
  try{await loadAssetIndex(g)}catch(error){if(isCurrent(g)&&from===route())noticeError(error);return}
  if(!isCurrent(g)||from!==route())return;
 }else if(snapshots.some(q=>q.figure_refs?.length)){
  const g=generation,from=route();
  try{await loadSnapshotAssets(snapshots)}catch(error){if(isCurrent(g)&&from===route())noticeError(error);return}
  if(!isCurrent(g)||from!==route())return;
 }
 const papers=[...new Set(ordered.map(r=>r.a.paper||r.a.session))].slice(0,5);
 const recentHTML=recent.length?`<div class="kr-node-recent"><span>最近${recent.length}道原始作答</span>${recent.map(r=>`<button type="button" data-kr-action="node-attempt" data-value="${esc(id+'|'+r.a.id)}" title="${esc(piDate(krExamDate(r))+' · '+piPaperLabel(r.a.paper||r.a.session)+' · '+r.a.qid)}">${r.result==='correct'?'对':['wrong','partial','blank'].includes(r.result)?'错':'待核'}</button>`).join('<span aria-hidden="true">→</span>')}</div>`:'';
 const filters=papers.length?`<div class="kr-exam-chips"><button type="button" data-kr-action="node" data-value="${esc(id)}">全部考试</button>${papers.map(p=>`<button type="button" data-kr-action="node-paper" data-value="${esc(id+'|'+p)}" ${filter?.paper===p?'aria-pressed="true"':''}>${esc(piPaperLabel(p))}</button>`).join('')}</div>`:'';
 modal(modalHead(N[id].name,'当前账号的考试记录；保留当时题目、原答与原始分析')+`<div class="kr-dialog" data-kr-node="${esc(id)}">${windowButton('练同类题','practice-node',id,'same-type')}${recentHTML}<p class="kr-node-stats">历次考试：正确${examCount.correct} · 错误${examCount.wrong}${examCount.unknown?' · 待核'+examCount.unknown:''}；练习：正确${practiceCount.correct} · 错误${practiceCount.wrong}${practiceCount.unknown?' · 待核'+practiceCount.unknown:''}。</p><p class="kr-node-hint">按考试日期从新到旧排列；可对照错误是否重复、后续是否出现正确作答。练习与复测另计，不改原考试结果。</p>${filters}${shown.length?shown.map(r=>krNodeCard(r,id)).join(''):'<div class="empty">这个知识点暂无符合条件的考试作答记录，暂不判断掌握程度。</div>'}</div><div class="modal-footer">${btn('关闭','close')}</div>`);
}
document.addEventListener('click',event=>{const button=event.target.closest('[data-kr-action="node-attempt"],[data-kr-action="node-paper"]');if(!button)return;const [node,value]=button.dataset.value.split('|');openNode(node,false,button.dataset.krAction==='node-attempt'?{attempt:value}:{paper:value})});

/* Public explanation only: no account records or private helpers. */
function krHelp(){
 const overrides={
  counts:'本页考试正确率＝明确正确次数÷（正确次数＋错误次数）。错误包含明确错误、部分正确与未作答；待核结果单列，不当作错误或0分，也不计入正确率分母。没有明确结果时正确率显示—；有待核记录时仍显示待核数量。题目分值与记录次数不同。',
  history:'累计正确与累计错误只统计当前账号已收录考试题；练习与复测在练习列另计，不改变考试正确率。原始订正不会覆盖原考试失分。日期列按考试日期展示最近5次考试，窄屏展示3次，可切换历史窗口；不是最近5天或最近5次练习。—表示没有对应记录或无可计算结果，不能据此断言未学。',
  privacy:'无需登录可查看知识目录与结构图，不展示个人题目或成绩。登录后只叠加当前账号的考试表现与原卷、错题证据；其他账号的学习记录不在本页显示。节点红黄黑灰是考试记录的提示，不是领域分类颜色或能力等级。',
  'not-mastery':'本页沿用旧版家庭关注色标：考试正确率低于70%标红；70%至不足80%标黄；80%以上为黑色，无明确结果为灰色。练习另计，待核不入分母。这是家庭自定阅读提示，不是研究验证的掌握等级。题目难度、是否独立、核对方式与时间间隔都会影响理解；少量正确、目录覆盖或颜色阈值不能证明掌握。'
 };
 const count=nodes.filter(n=>n.id!=='unknown').length;
 const items=KH_CONTENT.map(item=>({...item,text:overrides[item.id]||item.text}));
 return `<details class="kr-help"><summary>知识体系依据与计数说明</summary><div class="kr-help-body">${items.map(item=>`<section><h3>${esc(item.id==='directory'?count+'个知识节点是什么意思':item.title)}</h3><p>${esc(item.id==='directory'?item.text.replace('79个知识节点',count+'个知识节点').replace('6个领域',PI_DOMAINS.length+'个领域'):item.text)}</p></section>`).join('')}<section><h3>参考来源</h3><p>六个领域是本站的导航组织，不是课标原文的六分法。目录与测评方法参考分别列明；本站没有实现或验证ALEKS自适应诊断模型，也未经人群常模校准。</p><ul><li><a href="https://www.moe.gov.cn/srcsite/A26/s8001/202204/W020220510531636118932.pdf" target="_blank" rel="noopener noreferrer">义务教育数学课程标准（2022年版）</a></li><li><a href="https://www.moe.gov.cn/srcsite/A26/s8001/202006/t20200603_462199.html" target="_blank" rel="noopener noreferrer">普通高中课程标准（2017年版2020年修订）通知</a></li><li><a href="https://www.aleks.com/about_aleks/Science_Behind_ALEKS.pdf" target="_blank" rel="noopener noreferrer">The Assessment of Knowledge, in Theory and in Practice（知识空间理论与 ALEKS）</a></li><li><a href="https://nces.ed.gov/nationsreportcard/tdw/analysis/scaling_irt.aspx" target="_blank" rel="noopener noreferrer">NAEP Technical Documentation · Item Response Theory</a></li></ul></section></div></details>`;
}

const previousKnowledge=knowledge,previousPrepare=window.ShijiUX.prepare,previousAfter=window.ShijiUX.afterRender,previousClear=clearPrivate;
knowledge=function(id){
 if(id&&N[id])PI.domain=piDomain(id);
 selectedDomain=PI.domain;
 const c=countFor(C.nodes.filter(allowed)),personal=!!user();
 return `<div id="krKnowledge"><div class="kr-title"><div><p class="page-eyebrow">KNOWLEDGE MAP</p><h1>知识结构</h1></div><span id="totalOverview"></span></div><div class="scope-line"><label for="krStage">学习范围</label><select id="krStage"><option value="">全部体系</option><option value="J" ${PI.stage==='J'?'selected':''}>初中主干</option><option value="H" ${PI.stage==='H'?'selected':''}>高中主干</option><option value="E" ${PI.stage==='E'?'selected':''}>竞赛拓展</option></select><span class="attention-legend"><i class="attention-dot attention-yellow"></i>70% ≤ 正确率 ＜ 80% <i class="attention-dot attention-red"></i>正确率 ＜ 70% <span title="按已收录考试题的明确结果计算，不等于掌握程度；练习另计。">ⓘ</span></span></div><section class="structure-card" role="region" aria-label="掌握情况与知识结构"><div class="structure-header"><h2 id="chartTitle"></h2><button id="structureToggle" class="structure-toggle" ${personal?'':'hidden'}></button></div><div class="structure-toolbar"><div class="chart-key">${personal?`<span><i class="key-dot good"></i>正确 <b id="scopeCorrect">${c.correct}</b></span><span><i class="key-dot bad"></i>错误 <b id="scopeWrong">${c.wrong}</b></span>${c.unknown?`<span>待核 ${c.unknown}</span>`:''}<span title="已收录考试题正确率，练习另计；错误包含明确错误、部分正确和未作答。">ⓘ</span>`:'<span id="scopeCorrect" hidden></span><span id="scopeWrong" hidden></span><span>仅展示知识结构；登录后查看自己的考试表现。</span>'}</div></div><div id="barsView" class="chart-view"><div id="domains"></div></div><div id="forceView" class="chart-view"><div class="tree-controls"><select id="treeDepth" aria-label="显示层级"><option value="1">一级领域</option><option value="2">二级分类</option><option value="3" selected>全部知识点</option></select><button id="treeExpand">全部展开</button><span class="tree-control-spacer"></span><button id="treeZoomOut" aria-label="缩小">−</button><span id="treeZoomValue">100%</span><button id="treeZoomIn" aria-label="放大">＋</button><button id="treeFit">适配</button><label><input type="checkbox" id="treeAutoFit" checked>自动适配</label><label><input type="checkbox" id="treeLabels">全部名称</label></div><p id="treeMessage" class="hint"></p><svg id="knowledgeTree" viewBox="0 0 1100 650" role="group" aria-label="黑白数学知识力导向树"><g id="knowledgeViewport"></g></svg><div class="tree-readout"><span><b id="treeSelectionName">数学</b><span id="treeSelectionStats"></span></span><a href="https://observablehq.com/@d3/force-directed-tree" target="_blank" rel="noopener">D3 ↗</a></div></div></section><div id="krMatrix"></div><p class="kr-note">${personal?'已收录考试题正确率，练习另计。未知结果不当作错误；原始作答与分数保留。':'这里不展示个人题目、成绩或错题记录。'}</p>${krHelp()}</div>`;
};
const destroy=()=>{stopKnowledgeTree();knowledgeSimulation=null;knowledgeTreeState=null;knowledgeZoom=null;treeEventsBound=false};
const originalGraphDestroy=window.ShijiKnowledgeGraph?.destroy;
if(window.ShijiKnowledgeGraph)window.ShijiKnowledgeGraph.destroy=function(){destroy();originalGraphDestroy?.call(this)};
clearPrivate=function(){destroy();treePositions.clear();treeCollapsed.clear();treeExpanded.clear();chartMode='bars';chartEventsReady=false;previousClear()};
window.ShijiUX.prepare=async function(...args){await previousPrepare(...args);if(args[0]==='knowledge')UX.mapDomain='all'};
window.ShijiUX.afterRender=function(page,id){
 if(page!=='knowledge'){destroy();return previousAfter(page,id)}
 window.ShijiKnowledgeGraph?.destroy();destroy();chartEventsReady=false;selectedDomain=PI.domain;
 if(!user())chartMode='force';
 renderOverview();
 if(!user())document.querySelector('#totalOverview').textContent=C.nodes.filter(allowed).length+' 项知识目录';
 if(id&&N[id])openNode(id);
};
document.addEventListener('click',event=>{
 const card=event.target.closest('#krKnowledge [data-domain]');if(card){PI.domain=card.dataset.domain;selectedDomain=PI.domain;renderOverview();return}
 const el=event.target.closest('[data-kr-action]');if(!el)return;
 const action=el.dataset.krAction,value=el.dataset.value;
 if(action==='node'||action==='node-records'||action==='node-wrongs'){openNode(value,action==='node-wrongs');return}
 if(action==='matrix'){const [node,paper]=value.split('|');openNode(node,false,{paper});return}
 if(action==='window'){const size=window.matchMedia('(max-width:720px)').matches?3:5,n=krExamPapers().length;PI.window=value==='older'?Math.min(Math.max(0,n-size),PI.window+size):value==='newer'?Math.max(0,PI.window-size):0;renderNodes()}
});
document.addEventListener('change',event=>{if(event.target.id==='krStage'){PI.stage=event.target.value;void render();return}if(event.target.matches('[data-kr-filter]')){PI[event.target.dataset.krFilter]=event.target.value;renderNodes()}});
window.addEventListener('resize',()=>{if(document.querySelector('#krKnowledge'))renderNodes()});
window.ShijiKnowledgeRestore={examFacts:piFacts,practiceFacts:krPracticeFacts,treeData:createKnowledgeTreeData,attentionColor,destroy};
})(piButton);
