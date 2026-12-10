/* Original everyday English: mobile reading cards and existing practice/audio. */
(() => {
  'use strict';
  const E={topic:'',query:'',view:'card',index:0,visible:20,reveal:true,study:false,tools:false,render:0};
  let audioRows=null,audioBank=null,audioIds=new Map(),audioTexts=new Map();
  const currentPage=render=>document.querySelector('.everyday-browser')?.dataset.browserRender===String(render);
  const bank=()=>window.EVERYDAY_BANK||[],sources=()=>window.EVERYDAY_SOURCES||[];
  const normal=text=>String(text||'').toLocaleLowerCase().trim();
  const filtered=()=>window.SentencePractice.filter(bank().filter(item=>(!E.topic||item.topic===E.topic)&&(!E.query||normal(`${item.english} ${item.korean} ${item.note}`).includes(normal(E.query)))));
  const readingRows=()=>E.view==='card'&&audioRows?audioRows:filtered();
  let readerRestored=false;
  function restoreReader(){
    if(readerRestored)return;readerRestored=true;
    const saved=window.AppResume?.readReader?.('everyday');if(!saved||typeof saved!=='object')return;
    if(['card','list'].includes(saved.view))E.view=saved.view;
    if(typeof saved.query==='string')E.query=saved.query.slice(0,160);
    if(typeof saved.topic==='string'&&bank().some(item=>item.topic===saved.topic))E.topic=saved.topic;
    if(typeof saved.reveal==='boolean')E.reveal=saved.reveal;
    if(Number.isInteger(saved.visible))E.visible=Math.max(20,Math.min(saved.visible,bank().length||20));
    const target=bank().find(item=>item.id===saved.selectedId);if(!target)return;
    const matches=filtered(),at=matches.findIndex(item=>item.id===target.id);
    if(at>=0)E.index=at;else if(E.view==='card'){audioRows=[target,...matches];E.index=0;}
  }
  function rememberReader(items=readingRows()){
    window.AppResume?.saveReader?.('everyday',{view:E.view,query:E.query,topic:E.topic,reveal:E.reveal,visible:E.visible,selectedId:items[E.index]?.id||''});
  }
  const audioText=value=>normal(value).replace(/\s+/g,' ');
  function audioItem(value){
    const data=bank();if(audioBank!==data){audioBank=data;audioIds=new Map(data.map(item=>[item.id,item]));audioTexts=new Map(data.map(item=>[audioText(item.english),item]));}
    const raw=String(value?.sourceId||value?.id||'').replace(/^(?:ec|et)(?=\d{4}$)/,'everyday-');
    if(/^(?:tr|tt)\d{4}$/.test(raw))return null;
    return audioIds.get(raw)||audioTexts.get(audioText(value?.english))||null;
  }
  function followAudio(value,context={}){
    const stage=document.querySelector('#everydayResults');
    if(!stage||!currentPage(E.render)||E.study||E.tools||document.body.classList.contains('lesson-mode'))return false;
    if(E.view!=='card')return true;
    if(Array.from(stage.querySelectorAll('[data-everyday-details]')).some(detail=>detail.open))return false;
    const target=audioItem(value);if(!target)return false;
    const matches=filtered();let next=matches.findIndex(item=>item.id===target.id),selected=matches;
    if(next<0){const seen=new Set();selected=(Array.isArray(context.queue)?context.queue:[]).map(audioItem).filter(item=>item&&!seen.has(item.id)&&seen.add(item.id));if(!selected.some(item=>item.id===target.id))selected.push(target);next=selected.findIndex(item=>item.id===target.id);}
    const current=stage.querySelector('[data-everyday-id]')?.dataset.everydayId,prior=readingRows();
    if(current===target.id&&E.index===next&&prior.length===selected.length&&prior.every((item,index)=>item.id===selected[index].id))return true;
    audioRows=selected===matches?null:selected;E.index=next;renderResults();return true;
  }
  const topicOptions=selected=>'<option value="">모든 상황</option>'+[...new Set(bank().map(item=>item.topic))].map(topic=>`<option value="${esc(topic)}" ${topic===selected?'selected':''}>${esc(topic)}</option>`).join('');
  function progressCount(){const progress=state.progress||{};return bank().filter(item=>{const n=item.id.replace(/^everyday-/,'');return progress[`ec${n}`]?.attempts>0||progress[`et${n}`]?.attempts>0;}).length;}
  function startPractice(sourceId){
    const ids=new Set((sourceId?bank().filter(item=>item.id===sourceId):filtered()).map(item=>item.id));
    const items=(window.everydayLearningItems?.()||[]).filter(item=>ids.has(item.sourceId)&&(!sourceId||item.sourceId===sourceId));
    if(!items.length){toast('학습할 문장이 없어요.');return;}
    window.MobileUI?.cardMode(false);startTranslation(items,window.SentencePractice.getMode());
  }
  function references(item){return(item.sourceIds||[]).map(id=>sources().find(source=>source.id===id)).filter(Boolean).flatMap(source=>{try{const url=new URL(source.url);if(url.protocol!=='https:'||!['learnenglish.britishcouncil.org','learnenglishteens.britishcouncil.org','dictionary.cambridge.org','americanenglish.state.gov','www.americanenglish.org','americanenglish.org','learningenglish.voanews.com'].includes(url.hostname))return[];return[`<a href="${esc(url.href)}" target="_blank" rel="noopener noreferrer">${esc(source.title)} ↗</a>`];}catch{return[];}}).join('');}
  function sentenceExplanation(item){
    const references=(item.sourceIds||[]).map(id=>sources().find(ref=>ref.id===id)).filter(ref=>{try{const u=new URL(ref.url);return u.protocol==='https:'&&!u.username&&!u.password&&['learnenglish.britishcouncil.org','learnenglishteens.britishcouncil.org','dictionary.cambridge.org','americanenglish.state.gov','www.americanenglish.org','americanenglish.org','learningenglish.voanews.com'].includes(u.hostname);}catch{return false;}});
    return window.SentenceExplanation?.button({english:item.english,korean:item.korean||'',note:[item.note,item.sourceUsage==='verbatim'?'VOA 학습 대화 원문 · 한국어 번역: 정단어':'자체 작성 예문·번역입니다. 공식 자료는 용법 참고용이에요.'].filter(Boolean).join('\n'),references})||'';
  }
  function card(item){const showEnglish=E.view==='list'||E.reveal;return`<article class="card everyday-card sentence-card" data-everyday-id="${esc(item.id)}"><div class="sentence-card-meta"><span class="pill">${esc(item.topic)}</span><span class="pill sentence-level-badge">${esc(window.SentencePractice.label(item))}</span>${sentenceExplanation(item)||`<details class="everyday-reference sentence-details" data-everyday-details="${esc(item.id)}"><summary>해설·출처</summary><div class="sentence-detail-panel"><button class="text-btn sentence-panel-close" data-everyday-close-detail="${esc(item.id)}">닫기 ×</button><h3>표현과 용법</h3><p class="everyday-note" ${!showEnglish?'hidden':''}>${esc(item.note)}</p><p>${item.sourceUsage==='verbatim'?'VOA 학습 대화 원문 · 한국어 번역: 정단어':'자체 작성 예문·번역입니다. 공식 자료는 용법 참고용이에요.'}</p>${references(item)}</div></details>`}</div><div class="sentence-copy" data-language="${showEnglish?'english':'korean'}"><p class="everyday-english sentence-english" lang="en" ${!showEnglish?'hidden':''}>${esc(item.english)}</p><p class="everyday-korean sentence-korean">${esc(item.korean)}</p></div><div class="sentence-card-actions"><button class="listen" data-everyday-listen="${esc(item.id)}">듣기</button><button class="primary" data-everyday-practice="${esc(item.id)}" aria-label="이 문장 연습">연습</button><button class="secondary" data-everyday-score="${esc(item.id)}">발음 평가</button></div></article>`;}
  function queueMatches(items){const ids=new Set(TranslationAudio.queue.map(item=>item.sourceId||item.id));return items.length===TranslationAudio.queue.length&&items.every(item=>ids.has(item.id));}
  function cardMotion(stage){
    const target=()=>stage?.querySelectorAll('.sentence-card')[0]||null;
    const key=()=>target()?.dataset.everydayId||null;
    const isActive=()=>Boolean(stage&&stage.isConnected!==false&&document.querySelector('#everydayResults')===stage&&E.view==='card'&&!E.study&&!E.tools&&!Array.from(stage.querySelectorAll('[data-everyday-details]')).some(detail=>detail.open)&&key()&&key()===readingRows()[E.index]?.id);
    const canMove=direction=>isActive()&&(direction===-1||direction===1)&&E.index+direction>=0&&E.index+direction<readingRows().length;
    return{target,key,isActive,canMove};
  }
  function turn(delta,motion=cardMotion(document.querySelector('#everydayResults'))){
    if(!motion.canMove(delta))return false;
    const nextIndex=E.index+delta,item=readingRows()[nextIndex];
    const commit=()=>{E.index=nextIndex;renderResults();};
    if(typeof window.MenuAudio?.navigateCard==='function')window.MenuAudio.navigateCard(item,{queue:()=>readingRows(),commit});else commit();
    return true;
  }
  function animateTurn(delta,stage){
    const motion=cardMotion(stage),key=motion.key(),target=motion.target();
    if(!motion.canMove(delta))return;
    const navigate=()=>{if(motion.isActive()&&motion.key()===key&&motion.target()===target)return turn(delta,motion);return false;};
    if(window.MobileUI?.transitionCard)window.MobileUI.transitionCard({direction:delta,...motion,navigate});else navigate();
  }
  function setPanel(kind,open){
    if(open)window.MobileUI?.cancelMotion?.();
    const groups={study:['everydayStudyPanel','everydayStudyToggle'],tools:['everydayToolsPanel','everydayToolsToggle']};
    for(const [name,[panelId,toggleId]]of Object.entries(groups)){
      const active=name===kind&&open;E[name]=active;
      document.getElementById(panelId).hidden=!active;document.getElementById(toggleId).setAttribute('aria-expanded',String(active));
    }
    document.getElementById(groups[kind][open?0:1]).focus({preventScroll:true});if(!open){window.MenuAudio?.refresh?.();window.MenuAudio?.follow?.();}
  }
  function syncStudySettings(){
    for(const button of document.querySelectorAll('[data-sentence-default]'))button.setAttribute('aria-pressed',String(button.dataset.sentenceDefault===window.SentencePractice.getMode()));
    const level=document.querySelector('#everydayLevel');if(level)level.value=String(window.SentencePractice.getLevel());
  }
  function renderResults(){
    const render=E.render,guard=callback=>(...args)=>{if(currentPage(render))return callback(...args);};
    if(!currentPage(render))return;
    window.MobileUI?.cancelMotion?.();syncStudySettings();
    const items=readingRows();E.index=Math.max(0,Math.min(E.index,items.length-1));
    document.querySelector('#everydayCount').textContent=`${items.length.toLocaleString('ko-KR')}문장`;
    document.querySelector('#everydayLearnedCount').textContent=`${progressCount().toLocaleString('ko-KR')} / ${bank().length.toLocaleString('ko-KR')} 학습`;
    document.querySelector('#everydayPracticeInfo').textContent=items.length?`${items.length.toLocaleString('ko-KR')}문장 · 오늘의 학습에 반영`:'검색 결과가 없어요';
    const selected=E.view==='card'?items.slice(E.index,E.index+1):items.slice(0,E.visible);
    document.querySelector('#everydayResults').innerHTML=selected.length?selected.map(card).join(''):`<section class="card sentence-empty"><h2>이 단계·조건에는 생활영어 문장이 없어요</h2><p>다른 단계를 골라 주세요.</p>${window.SentencePractice.getLevel()>=4?'<p>4~5단계 문장은 번역 연습에서 학습할 수 있어요.</p><button class="primary" data-page="translation">번역 연습으로</button>':''}<button class="secondary" id="everydayResetFilters">필터 초기화</button></section>`;
    document.querySelector('#everydayPagination').innerHTML=E.view==='card'?`<button class="secondary" id="everydayPrevious" ${!items.length||E.index===0?'disabled':''}>← 이전</button><span>${items.length?E.index+1:0} / ${items.length.toLocaleString('ko-KR')}<small class="sentence-swipe-hint">좌우로 밀기</small></span><button class="secondary" id="everydayNext" ${!items.length||E.index>=items.length-1?'disabled':''}>다음 →</button>`:(E.visible<items.length?`<button class="secondary" id="everydayMore">더 보기 (${Math.min(E.visible,items.length)} / ${items.length})</button>`:'');
    const stage=document.querySelector('#everydayResults');
    document.querySelector('#everydayPrevious')?.addEventListener('click',guard(()=>animateTurn(-1,stage)));document.querySelector('#everydayNext')?.addEventListener('click',guard(()=>animateTurn(1,stage)));
    document.querySelector('#everydayMore')?.addEventListener('click',guard(()=>{E.visible+=20;renderResults();}));
    document.querySelector('#everydayResetFilters')?.addEventListener('click',guard(()=>{audioRows=null;E.topic='';E.query='';E.index=0;E.visible=20;window.SentencePractice.setLevel(0);everydayPage();}));
    for(const b of document.querySelectorAll('[data-everyday-listen]'))b.onclick=guard(()=>{const item=bank().find(row=>row.id===b.dataset.everydayListen);if(item)TranslationAudio.start([item],0,true);});
    for(const b of document.querySelectorAll('[data-everyday-score]'))b.onclick=guard(()=>window.Pronunciation.open('everyday',b.dataset.everydayScore));
    for(const b of document.querySelectorAll('[data-everyday-practice]'))b.onclick=guard(()=>startPractice(b.dataset.everydayPractice));
    for(const b of document.querySelectorAll('[data-everyday-close-detail]'))b.onclick=guard(()=>{const detail=document.querySelector(`[data-everyday-details="${b.dataset.everydayCloseDetail}"]`);if(detail)detail.open=false;window.MenuAudio?.refresh?.();window.MenuAudio?.follow?.();});
    for(const id of ['everydayStart','everydayRandom','everydayOpenRepeatAudio'])document.getElementById(id).disabled=!filtered().length;document.getElementById('everydayOpenPronunciation').disabled=!items.length;
    rememberReader(items);window.MenuAudio?.refresh();
  }
  window.everydayPage=function(){
    restoreReader();
    const render=++E.render,guard=callback=>(...args)=>{if(currentPage(render))return callback(...args);};
    E.study=false;E.tools=false;window.MobileUI?.lessonMode?.(false);window.MobileUI?.cardMode(E.view==='card');
    main.innerHTML=`<section class="sentence-browser everyday-browser ${E.view==='card'?'is-card':'is-list'}" data-browser-render="${render}" aria-labelledby="everydayHeading">
      <h1 id="everydayHeading" class="sentence-sr-only">생활영어</h1>
      <div class="sentence-toolbar"><div class="sentence-view-switch" role="group" aria-label="읽기 보기 방식"><button type="button" id="everydayCardView" aria-label="카드로 보기" aria-pressed="${E.view==='card'}">카드</button><button type="button" id="everydayListView" aria-label="목록으로 보기" aria-pressed="${E.view==='list'}">목록</button></div><div class="sentence-toolbar-actions"><button type="button" class="secondary" id="everydayStudyToggle" aria-haspopup="dialog" aria-expanded="false" aria-controls="everydayStudyPanel">학습</button><button type="button" class="secondary" id="everydayToolsToggle" aria-haspopup="dialog" aria-expanded="false" aria-controls="everydayToolsPanel">도구</button></div></div>
      <section class="browser-popover sentence-study-panel" id="everydayStudyPanel" hidden role="dialog" aria-labelledby="everydayStudyHeading" tabindex="-1"><div class="sentence-panel-heading"><h2 id="everydayStudyHeading">학습</h2><button type="button" class="text-btn" id="everydayStudyClose" aria-label="학습 설정 닫기">닫기 ×</button></div><p id="everydayLearnedCount" class="sentence-learning-count"></p><div class="sentence-study-settings"><div class="sentence-default-mode" role="group" aria-label="전체 문장 풀이 방식"><button type="button" data-sentence-default="cards" aria-pressed="${window.SentencePractice.getMode()==='cards'}">카드 배열</button><button type="button" data-sentence-default="typing" aria-pressed="${window.SentencePractice.getMode()==='typing'}">직접 입력</button></div><label class="sentence-level-select"><span>난이도</span><select id="everydayLevel" aria-label="문장 난이도">${window.SentencePractice.levelOptions()}</select></label></div><button type="button" class="primary sentence-study-start" id="everydayStart">학습 시작</button><p id="everydayPracticeInfo" class="sentence-sr-only"></p></section>
      <section class="browser-popover sentence-tools-panel" id="everydayToolsPanel" hidden role="dialog" aria-labelledby="everydayToolsHeading" tabindex="-1"><div class="sentence-panel-heading"><h2 id="everydayToolsHeading">도구</h2><button type="button" class="text-btn" id="everydayToolsClose" aria-label="도구 닫기">닫기 ×</button></div><div class="everyday-filters"><label>상황<select id="everydayTopic">${topicOptions(E.topic)}</select></label><label>검색<input id="everydaySearch" type="search" value="${esc(E.query)}" placeholder="영어·한국어" autocomplete="off"></label></div><label class="sentence-reveal" ${E.view==='list'?'hidden':''}><input id="everydayReveal" type="checkbox" ${E.reveal?'checked':''}> 영어 보기</label><div class="sentence-tool-actions"><button type="button" class="secondary" id="everydayRandom">무작위 카드</button><button type="button" class="secondary" id="everydayOpenRepeatAudio" data-menu-audio-open>전체 반복듣기</button><button type="button" class="secondary" id="everydayOpenPronunciation">발음 평가</button><button type="button" class="primary" id="everydayToolsDone">적용</button></div></section>
      <p id="everydayCount" class="sentence-sr-only" role="status"></p><section id="everydayResults" class="everyday-results sentence-stage" aria-label="생활영어 문장, 좌우로 밀어서 이동" tabindex="0"></section><div id="everydayPagination" class="everyday-pagination sentence-pagination"></div>
    </section>`;
    document.getElementById('everydayStudyToggle').onclick=guard(()=>setPanel('study',!E.study));document.getElementById('everydayStudyClose').onclick=guard(()=>setPanel('study',false));
    document.getElementById('everydayToolsToggle').onclick=guard(()=>setPanel('tools',!E.tools));for(const id of ['everydayToolsClose','everydayToolsDone'])document.getElementById(id).onclick=guard(()=>setPanel('tools',false));
    for(const [kind,id]of [['study','everydayStudyPanel'],['tools','everydayToolsPanel']])document.getElementById(id).onkeydown=guard(event=>{if(event.key==='Escape'){event.preventDefault();setPanel(kind,false);}});
    document.querySelector('#everydayTopic').onchange=guard(e=>{audioRows=null;E.topic=e.target.value;E.index=0;E.visible=20;renderResults();});document.querySelector('#everydaySearch').oninput=guard(e=>{audioRows=null;E.query=e.target.value;E.index=0;E.visible=20;renderResults();});
    for(const button of document.querySelectorAll('[data-sentence-default]'))button.onclick=guard(()=>{if(window.SentencePractice.setMode(button.dataset.sentenceDefault)){window.MobileUI?.cancelMotion?.();syncStudySettings();}});
    document.querySelector('#everydayLevel').onchange=guard(e=>{if(window.SentencePractice.setLevel(Number(e.target.value))){audioRows=null;E.index=0;E.visible=20;renderResults();}});
    document.querySelector('#everydayStart').onclick=guard(()=>{setPanel('study',false);startPractice();});
    for(const[id,view]of[['everydayCardView','card'],['everydayListView','list']])document.querySelector('#'+id).onclick=guard(()=>{audioRows=null;E.view=view;E.index=0;E.visible=20;everydayPage();});
    document.querySelector('#everydayReveal').onchange=guard(e=>{E.reveal=e.target.checked;renderResults();});
    document.querySelector('#everydayRandom').onclick=guard(()=>{const size=filtered().length;if(size){audioRows=null;E.view='card';E.index=Math.floor(Math.random()*size);everydayPage();}});
    document.querySelector('#everydayOpenRepeatAudio').onclick=guard(()=>{setPanel('tools',false);window.MenuAudio?.openPanel?.();});
    document.querySelector('#everydayOpenPronunciation').onclick=guard(()=>{const id=readingRows()[E.index]?.id;setPanel('tools',false);window.Pronunciation.open('everyday',id);});
    renderResults();if(E.view==='card'){const stage=document.querySelector('#everydayResults'),motion=cardMotion(stage);window.MobileUI?.bindSwipe(stage,{prev:()=>turn(-1,motion),next:()=>turn(1,motion),motion});}
  };
  window.Everyday={items:bank,filtered,topicOptions,followAudio,audioUpdated(item,status){if(!document.querySelector('#everydayNow')||!(item?.sourceId||item?.id||'').startsWith('everyday-'))return;document.querySelector('#everydayNow').textContent=item.english;document.querySelector('#everydayNowKo').textContent=item.korean;document.querySelector('#everydayAudioStatus').textContent=status;document.querySelector('#everydayPlay').textContent=queueMatches(filtered())?(TranslationAudio.playing?'일시 정지':'이어 듣기'):'연속 듣기';}};
})();
