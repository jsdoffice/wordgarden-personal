/* A single wordbook view: shared search/filter state, inline examples, stable headword navigation. */
window.Wordbook = (() => {
  const ui = {mode:'list',query:'',selected:'',filtersOpen:false,exampleIndex:0,audioFocus:null,audioText:'',audioWordId:''};
  let swipeCleanup=null,resizeObserver=null,fitFrame=null;
  const icons={search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',list:'<path d="M8 6h12M8 12h12M8 18h12M3 6h.01M3 12h.01M3 18h.01"/>',card:'<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 9h8M8 13h6"/>',audio:'<path d="m11 5-6 4H2v6h3l6 4Z"/><path d="M15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14"/>',previous:'<path d="m14 5-7 7 7 7"/>',next:'<path d="m10 5 7 7-7 7"/>'};
  const icon=name=>`<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name]||''}</svg>`;
  const keyOf = word => String(word).trim().toLowerCase();
  const selectionKey = word => ['custom','personal','sentences'].includes(wordFilter)?'custom:'+word.id:keyOf(word.word);
  const labels = [['all','전체 학습 단어'],['life','생활 영어 전체'],['level1','생활 영어 · 하'],['level2','생활 영어 · 중'],['level3','생활 영어 · 중상'],['exam','고급 어휘'],['daily','이번 데일리 루틴'],['personal','나만의 단어'],['sentences','문장에서 저장'],['saved','별표 단어'],['custom','직접 추가'],['learning','학습 중']];
  let readerRestored=false;
  function restoreReader(){
    if(readerRestored)return;readerRestored=true;
    const saved=window.AppResume?.readReader?.('words');if(!saved||typeof saved!=='object')return;
    if(['card','list'].includes(saved.view))ui.mode=saved.view;
    if(typeof saved.query==='string')ui.query=saved.query.slice(0,160);
    if(labels.some(([key])=>key===saved.filter))wordFilter=saved.filter;
    if(Number.isInteger(saved.visible))wordLimit=Math.max(40,Math.min(saved.visible,words().length||40));
    if(Number.isInteger(saved.exampleIndex))ui.exampleIndex=Math.max(0,Math.min(2,saved.exampleIndex));
    const target=words().find(word=>word.id===saved.selectedId);if(!target)return;
    ui.selected=selectionKey(target);
    if(ui.mode==='card'&&!rows().some(word=>word.id===target.id))ui.audioFocus=target;
  }
  function rememberReader(items=displayRows()){
    const selected=items.find(word=>selectionKey(word)===ui.selected)||items[0];
    window.AppResume?.saveReader?.('words',{view:ui.mode,query:ui.query,filter:wordFilter,visible:wordLimit,selectedId:selected?.id||'',exampleIndex:ui.exampleIndex});
  }
  function groups() {
    const map = new Map();
    for (const word of words()) {
      const key=keyOf(word.word);
      if (!map.has(key)) map.set(key,[]);
      map.get(key).push(word);
    }
    return map;
  }
  function rows() {
    const query=ui.query.trim().toLowerCase();
    if(['all','life','exam','level1','level2','level3'].includes(wordFilter)){
      return studyWords.filter(row=>(wordFilter==='all'||row.track===wordFilter||'level'+row.level===wordFilter)&&
        (!query||row.word.includes(query)||row.meaning.includes(query)));
    }
    if(wordFilter==='daily'){
      const index=new Map(studyWords.map(row=>[row.word,row]));
      return Array.from(Daily.wordSet(),word=>{
        const r=Daily.row(word);
        return index.get(word)||{word,id:r.id,meaning:r.ko,category:'이전 루틴'};
      }).filter(row=>!query||row.word.includes(query)||row.meaning.includes(query));
    }
    const grouped=groups();
    const candidates=['personal','sentences','custom'].includes(wordFilter)?state.custom:vocabulary();
    return candidates.filter(word => {
      const peers=grouped.get(keyOf(word.word))||[word];
      return (!query||word.word.toLowerCase().includes(query)||word.meaning.includes(query)) &&
        (wordFilter==='personal'||wordFilter==='sentences'&&word.savedFromSentence||wordFilter==='custom'&&!word.savedFromSentence||wordFilter==='saved'&&peers.some(w=>state.progress[w.id]?.star)||wordFilter==='learning'&&peers.some(w=>state.progress[w.id]));
    });
  }
  function displayRows() {
    const items=rows();
    return ui.mode==='card'&&ui.audioFocus&&!items.some(word=>word.id===ui.audioFocus.id)?[ui.audioFocus,...items]:items;
  }
  function clearAudioFocus(){ui.audioFocus=null;ui.audioText='';ui.audioWordId='';}
  function metadata(word) {
    const daily=(wordFilter==='daily'||word.track)&&Daily.row(word.word);
    if(daily)return {meaning:daily.ko,ipa:daily.ipa,pos:[daily.pos]};
    const data=window.WORDBOOK_DATA?.[keyOf(word.word)]||{};
    return {ipa:word.ipaInput||data.ipa||word.ipa?.replace(/^\/|\/$/g,'')||'',pos:word.posInput?[word.posInput]:data.pos||[],meaning:word.id.startsWith('c')?word.meaning:data.meaning||word.meaning};
  }
  function sourceMarkup(word) {
    const data=window.WORDBOOK_DATA?.[keyOf(word.word)];
    if(data?.sourceUsage!=='verbatim'||!data.sourceUrl)return '';
    try {
      const url=new URL(data.sourceUrl);
      if(url.protocol!=='https:'||!['wordnet.princeton.edu','wordnetweb.princeton.edu'].includes(url.hostname)||url.username||url.password)return '';
      return `<a class="wb-category" href="${esc(url.href)}" target="_blank" rel="noopener noreferrer" aria-label="Princeton WordNet 원문 용례 출처">WordNet</a>`;
    } catch { return ''; }
  }
  function examples(word) {
    const all=[];
    const daily=(wordFilter==='daily'||word.track)&&Daily.row(word.word);
    if(daily)all.push([daily.en,daily.kr]);
    // Preserve a user's own bilingual example, including one imported in an older backup.
    const customRows=word.id.startsWith('c')?[word]:state.custom.filter(w=>keyOf(w.word)===keyOf(word.word));
    for(const custom of customRows) {
      if(custom.savedFromSentence&&Array.isArray(custom.sentenceExamples))for(const example of [...custom.sentenceExamples].reverse())if(example&&typeof example.sentence==='string'&&keyOf(example.sentence)!==keyOf(custom.word))all.push([example.sentence,example.translation||'한국어 해석 미등록']);
      const translation=custom.exampleTranslation||(custom.translation!==custom.meaning?custom.translation:'');
      if(custom.sentence&&keyOf(custom.sentence)!==keyOf(custom.word))all.push([custom.sentence,translation||'한국어 해석 미등록']);
      for(const example of Array.isArray(custom.sentenceExamples)?custom.sentenceExamples:[])if(example&&typeof example.sentence==='string'&&keyOf(example.sentence)!==keyOf(custom.word))all.push([example.sentence,example.translation||'한국어 해석 미등록']);
    }
    all.push(...(window.WORDBOOK_DATA?.[keyOf(word.word)]?.examples||[]));
    const seen=new Set();
    return all.filter(pair=>{const key=pair[0].toLowerCase().trim().replace(/[.!?]+$/,'').replace(/\s+/g,' ');if(seen.has(key))return false;seen.add(key);return true;}).slice(0,3);
  }
  function audioItemsFor(items){return items.flatMap(word=>[{id:word.id+':word',english:word.word,tts:true,audioOwnerPage:'words',audioOwnerId:word.id,audioExampleIndex:-1},...examples(word).map(([english],index)=>({id:word.id+':example:'+index,english,tts:true,audioOwnerPage:'words',audioOwnerId:word.id,audioExampleIndex:index}))]);}
  let resumeWords=null,resumeCustom=null,resumeCustomCount=-1;
  function resumeAudioItem(ownerId,exampleIndex){
    if(typeof ownerId!=='string'||!Number.isInteger(exampleIndex))return null;
    if(!resumeWords||resumeCustom!==state.custom||resumeCustomCount!==state.custom.length){resumeCustom=state.custom;resumeCustomCount=state.custom.length;resumeWords=new Map(words().map(word=>[word.id,word]));}
    const word=resumeWords.get(ownerId);return word?audioItemsFor([word]).find(item=>item.audioExampleIndex===exampleIndex)||null:null;
  }
  function selection(items) {
    let index=items.findIndex(word=>selectionKey(word)===ui.selected);
    if(index<0)index=0;
    ui.selected=items[index]?selectionKey(items[index]):'';
    return index;
  }
  function setTools(open,focus=false) {
    ui.filtersOpen=Boolean(open);
    window.MobileUI?.cancelMotion?.();
    const panel=document.querySelector('#wbFiltersPanel'),toggle=document.querySelector('#wbFiltersToggle');
    if(panel)panel.hidden=!ui.filtersOpen;
    toggle?.setAttribute('aria-expanded',String(ui.filtersOpen));
    if(focus)(ui.filtersOpen?panel:toggle)?.focus({preventScroll:true});
    scheduleFit();window.MenuAudio?.refresh?.();if(!ui.filtersOpen)window.MenuAudio?.follow?.();
  }
  function pageView() {
    resizeObserver?.disconnect();
    if(typeof swipeCleanup==='function')swipeCleanup();swipeCleanup=null;
    ui.filtersOpen=false;clearAudioFocus();
    restoreReader();
    main.innerHTML=title('MY VOCABULARY','나의 단어장',`${fmt(studyWords.length)}개 단어 · 생활 영어 2,450개 · 고급 1,050개`)+`
      <section class="wb-workspace" aria-label="나의 단어장">
        <div class="wb-topbar focus-browser-toolbar"><div class="wb-modes" role="group" aria-label="단어장 보기 방식"><button data-wordbook-mode="card" aria-pressed="${ui.mode==='card'}">${icon('card')}<span>카드</span></button><button data-wordbook-mode="list" aria-pressed="${ui.mode==='list'}">${icon('list')}<span>목록</span></button></div><div class="wb-top-actions"><select id="wbCollection" class="wb-collection-select" aria-label="단어장 선택">${labels.map(([value,label])=>`<option value="${value}" ${wordFilter===value?'selected':''}>${label}</option>`).join('')}</select><button type="button" class="wb-filter-toggle ${ui.query.trim()||wordFilter!=='all'?'has-filter':''}" id="wbFiltersToggle" aria-expanded="${ui.filtersOpen}" aria-controls="wbFiltersPanel"><span>도구</span></button></div></div>
        <section class="wb-search-panel" id="wbFiltersPanel" tabindex="-1" aria-label="단어장 도구" ${ui.filtersOpen?'':'hidden'}><div class="focus-tools-heading"><strong>도구</strong><button type="button" class="secondary" id="wbToolsClose" aria-label="단어장 도구 닫기">닫기 ×</button></div><label class="word-toolbar"><span class="wb-search-label">단어 찾기</span><input id="search" type="search" value="${esc(ui.query)}" placeholder="영어 단어 또는 뜻 검색" aria-label="단어 검색" autocomplete="off"></label><div class="wb-filters" role="group" aria-label="단어 필터">${labels.map(([key,label])=>`<button type="button" class="${wordFilter===key?'primary':'secondary'}" data-filter="${key}" aria-pressed="${wordFilter===key}">${label}</button>`).join('')}</div><div class="focus-tools-actions"><button type="button" class="secondary focus-tools-action" data-workout-open="personal">내 단어 실전 연습</button><button type="button" class="wb-add-button focus-tools-action" id="addWord">+ 단어 추가</button><button type="button" class="secondary focus-tools-action" id="wbRepeatAudio" data-menu-audio-open>전체 반복듣기</button></div></section>
        <div id="wordbookCount" class="wb-result-count" role="status"></div><div id="wordList" class="wb-results"></div><p class="wb-card-hint wb-page-hint">미국 영어 기준 발음기호이며, 일부 단어는 강세 표시를 생략했어요.</p>
      </section>`;
    document.querySelector('#search').oninput=e=>{clearAudioFocus();ui.query=e.target.value;wordLimit=40;ui.selected='';render();};
    document.querySelector('#wbCollection').onchange=e=>{window.MobileUI?.cancelMotion?.();clearAudioFocus();wordFilter=e.target.value;wordLimit=40;ui.selected='';render();};
    document.querySelectorAll('[data-filter]').forEach(button=>button.onclick=()=>{window.MobileUI?.cancelMotion?.();clearAudioFocus();wordFilter=button.dataset.filter;wordLimit=40;ui.selected='';render();});
    document.querySelectorAll('[data-wordbook-mode]').forEach(button=>button.onclick=()=>{setTools(false);clearAudioFocus();ui.mode=button.dataset.wordbookMode;render();if(ui.mode==='card')window.MenuAudio?.follow?.();});
    document.querySelector('#wbFiltersToggle').onclick=()=>setTools(!ui.filtersOpen,true);
    document.querySelector('#wbToolsClose').onclick=()=>setTools(false,true);
    document.querySelector('#wbFiltersPanel').onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();setTools(false,true);}};
    document.querySelector('#addWord').onclick=()=>{setTools(false);document.querySelector('#addDialog').showModal();};
    document.querySelector('#wbRepeatAudio').onclick=()=>{setTools(false);window.MenuAudio?.openPanel?.();};
    render();
    if(window.ResizeObserver){resizeObserver=new ResizeObserver(scheduleFit);resizeObserver.observe(document.querySelector('.wb-workspace'));}
  }
  function sentenceExplanation(word,english,korean) {
    const data=window.WORDBOOK_DATA?.[keyOf(word.word)]||{},info=metadata(word);
    const verbatim=data.sourceUsage==='verbatim'&&(data.examples||[]).some(pair=>pair[0]===english),custom=state.custom.some(row=>keyOf(row.word)===keyOf(word.word)&&row.sentence===english);
    const references=[];
    if(verbatim&&data.sourceUrl)try{const u=new URL(data.sourceUrl);if(u.protocol==='https:'&&!u.username&&!u.password&&['wordnet.princeton.edu','wordnetweb.princeton.edu'].includes(u.hostname))references.push({url:u.href,title:'WordNet 원문 용례',publisher:'Princeton University'});}catch{}
    return window.SentenceExplanation?.button({english,korean,note:[word.word+' · '+info.meaning,info.pos.join(' · '),verbatim?'Princeton WordNet 원문 용례 · 한국어 번역: 정단어':custom?'직접 추가한 영한 예문입니다.':'정단어에서 작성한 영한 예문입니다.'].filter(Boolean).join('\n'),references},'설명')||'';
  }
  function exampleMarkup(word,cardMode) {
    const pairs=examples(word);
    const label=window.WORDBOOK_DATA?.[keyOf(word.word)]?.sourceUsage==='verbatim'?'예문·용례':'문장으로 익히기';
    const content=pairs.length?`<ol class="wb-examples">${pairs.map(([en,ko],index)=>`<li id="wb-example-${esc(word.id)}-${index}"><div><p lang="en">${esc(en)}</p><p lang="ko">${esc(ko)}</p></div><button class="wb-icon" data-wb-listen-example="${esc(word.id)}" data-example-index="${index}" aria-label="${esc(word.word)} 예문 ${index+1} 듣기">${icon('audio')}</button>${sentenceExplanation(word,en,ko)}</li>`).join('')}</ol>`:`<p class="wb-empty-examples">연결된 영한 예문이 아직 없어요.${word.id.startsWith('c')?' 단어를 추가할 때 예문과 한국어 번역을 함께 입력할 수 있어요.':''}</p>`;
    return cardMode?`<div class="wb-example-section"><div class="wb-example-heading"><h3>${label} <span>${pairs.length}개</span></h3><div class="wb-example-tabs" role="group" aria-label="이 카드의 예문 선택">${pairs.map((pair,index)=>`<button type="button" data-wb-example-tab="${index}" aria-label="예문 ${index+1} / ${pairs.length}" aria-controls="wb-example-${esc(word.id)}-${index}" aria-pressed="${index===ui.exampleIndex}">${index+1}</button>`).join('')}</div></div>${content}</div>`:`<section class="wb-inline-examples" aria-label="${esc(word.word)} 영한 예문"><h3>${label==='예문·용례'?'영한 예문·용례':'영한 예문'} <span>${pairs.length}개</span></h3>${content}</section>`;
  }
  function wordMarkup(word,cardMode,grouped) {
    const data=metadata(word),peers=grouped.get(keyOf(word.word))||[word],star=peers.some(w=>state.progress[w.id]?.star);
    return `<article class="wb-item ${cardMode?'wb-flashcard':''} ${word.word.length>24?'wb-long-headword':''}" data-wordbook-id="${esc(word.id)}" aria-label="${esc(word.word)} 단어 카드">
      <div class="wb-card-top"><span class="wb-category">${esc(word.category)}</span>${sourceMarkup(word)}<div class="wb-tools"><button class="wb-icon ${star?'is-saved':''}" data-wb-star="${esc(word.id)}" aria-label="${esc(word.word)} ${star?'저장 해제':'저장'}" aria-pressed="${star}">${star?'★':'☆'}</button>${word.id.startsWith('c')?`<button class="wb-icon" data-wb-edit="${esc(word.id)}" aria-label="${esc(word.word)} 내 단어 수정">✎</button><button class="wb-icon" data-wb-delete="${esc(word.id)}" aria-label="${esc(word.word)} 직접 추가한 단어 삭제">×</button>`:''}</div></div>
      <div class="wb-heading"><h2 ${cardMode?'tabindex="-1" id="wordbookCurrent"':''} lang="en">${esc(word.word)}</h2><button class="wb-icon wb-word-audio" data-wb-listen="${esc(word.id)}" aria-label="${esc(word.word)} 발음 듣기">${icon('audio')}</button></div>
      <p class="wb-ipa" aria-label="미국식 발음기호">${data.ipa?`<span lang="en">/${esc(data.ipa)}/</span>`:'발음기호 미등록'}<span class="wb-ipa-label">미국식</span></p>
      <div class="wb-definition"><div class="wb-pos" aria-label="품사">${data.pos.length?data.pos.map(pos=>`<span>${esc(pos)}</span>`).join(''):'<span class="wb-unclassified">품사 미분류</span>'}</div><p>${esc(data.meaning)}</p></div>
      ${!cardMode&&data.pos.length>1?'<p class="wb-sense-note">문맥에 따라 품사와 뜻이 달라질 수 있어요.</p>':''}
      ${exampleMarkup(word,cardMode)}
    </article>`;
  }
  function render(focus=false) {
    const container=document.querySelector('#wordList');if(!container)return;
    if(typeof swipeCleanup==='function')swipeCleanup();swipeCleanup=null;
    const workspace=document.querySelector('.wb-workspace'),cardMode=ui.mode==='card';
    workspace.classList.toggle('is-card-mode',cardMode);workspace.dataset.exampleLayout='all';workspace.dataset.density='normal';
    document.body.classList.toggle('card-mode',cardMode);window.MobileUI?.cardMode(cardMode);
    const items=displayRows(),index=selection(items),grouped=groups();
    document.querySelectorAll('[data-wordbook-mode]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.wordbookMode===ui.mode)));
    document.querySelectorAll('[data-filter]').forEach(button=>{const active=button.dataset.filter===wordFilter;button.setAttribute('aria-pressed',String(active));button.classList.toggle('primary',active);button.classList.toggle('secondary',!active);});
    const collection=document.querySelector('#wbCollection');if(collection)collection.value=wordFilter;
    document.querySelector('#wordbookCount').textContent=`${labels.find(([key])=>key===wordFilter)?.[1]||'전체'} · ${fmt(items.length)}개${ui.query.trim()?` · “${ui.query.trim()}” 검색 결과`:''}`;
    document.querySelector('#wbFiltersToggle').classList.toggle('has-filter',Boolean(ui.query.trim()||wordFilter!=='all'));
    if(!items.length){container.innerHTML=`<section class="card empty wb-empty"><h2>${['personal','sentences'].includes(wordFilter)?'저장한 단어가 없어요':'표시할 단어가 없어요'}</h2><p class="muted">${['personal','sentences'].includes(wordFilter)?'영어 문장의 단어를 선택한 뒤 + 버튼으로 저장하세요.':'도구에서 검색·필터를 확인해 보세요.'}</p></section>`;rememberReader(items);window.MenuAudio?.refresh();return;}
    if(ui.mode==='card') {
      container.innerHTML=`<div class="wb-card-view"><div class="wb-card-stage">${wordMarkup(items[index],true,grouped)}</div><div class="wb-navigation" role="group" aria-label="단어 카드 이동"><button class="secondary" id="wordbookPrev" ${index===0?'disabled':''}>${icon('previous')}<span>이전</span></button><span role="status" aria-live="polite"><strong>${fmt(index+1)}</strong><span> / ${fmt(items.length)}</span><small class="wb-swipe-hint" aria-hidden="true">좌우로 넘기기</small></span><button class="primary" id="wordbookNext" ${index===items.length-1?'disabled':''}><span>다음</span>${icon('next')}</button></div></div>`;
      const target=()=>container.querySelector('.wb-flashcard');
      const key=()=>target()?.dataset.wordbookId||'';
      const isActive=()=>ui.mode==='card'&&container.isConnected&&document.querySelector('#wordList')===container;
      const canMove=step=>isActive()&&!ui.filtersOpen&&key()===items[index].id&&[-1,1].includes(step)&&index+step>=0&&index+step<items.length;
      const moveCore=step=>{if(!canMove(step))return false;const word=items[index+step],item=audioItemsFor([word])[0],commit=()=>{ui.audioFocus=rows().some(row=>row.id===word.id)?null:word;ui.selected=selectionKey(word);ui.exampleIndex=0;render(true);return true;};if(window.MenuAudio?.navigateCard){window.MenuAudio.navigateCard(item,{queue:()=>audioItemsFor(displayRows()),commit});return true;}return commit();};
      const move=step=>{if(!canMove(step))return;if(window.MobileUI?.transitionCard)return window.MobileUI.transitionCard({direction:step,target,key,canMove,isActive:()=>isActive()&&!ui.filtersOpen,navigate:()=>moveCore(step)});moveCore(step);};
      for(const [id,step]of [['wordbookPrev',-1],['wordbookNext',1]])document.querySelector('#'+id).onclick=()=>move(step);
      const card=container.querySelector('.wb-flashcard');
      swipeCleanup=window.MobileUI?.bindSwipe(container.querySelector('.wb-card-view'),{prev:()=>moveCore(-1),next:()=>moveCore(1),motion:{target,key,canMove,isActive:()=>isActive()&&!ui.filtersOpen}});
      container.querySelectorAll('[data-wb-example-tab]').forEach(button=>button.onclick=()=>{ui.exampleIndex=Number(button.dataset.wbExampleTab);selectExample(card,true);scheduleFit();rememberReader();});
    } else {
      container.innerHTML=`<div class="wb-list-view">${items.slice(0,wordLimit).map(word=>wordMarkup(word,false,grouped)).join('')}</div>${items.length>wordLimit?`<button class="secondary wb-more" id="wordbookMore">더 보기 (${fmt(Math.min(wordLimit,items.length))} / ${fmt(items.length)})</button>`:''}`;
      const more=document.querySelector('#wordbookMore');if(more)more.onclick=()=>{wordLimit+=40;render();};
    }
    const find=id=>words().find(word=>word.id===id);
    container.querySelectorAll('[data-wb-listen]').forEach(button=>button.onclick=()=>{const word=find(button.dataset.wbListen);if(word)speak(word.word);});
    container.querySelectorAll('[data-wb-listen-example]').forEach(button=>button.onclick=()=>{const word=find(button.dataset.wbListenExample),pair=word&&examples(word)[Number(button.dataset.exampleIndex)];if(pair)speak(pair[0]);});
    container.querySelectorAll('[data-wb-star]').forEach(button=>button.onclick=()=>{
      const word=find(button.dataset.wbStar);if(!word)return;
      const peers=grouped.get(keyOf(word.word))||[word],saved=peers.some(w=>state.progress[w.id]?.star);
      if(saved)for(const peer of peers){if(state.progress[peer.id]?.star)state.progress[peer.id].star=false;}
      else {const progress=state.progress[word.id]||{level:0,attempts:0,correct:0,due:Date.now()};state.progress[word.id]={...progress,star:true};}
      save();render();
    });
    container.querySelectorAll('[data-wb-edit]').forEach(button=>button.onclick=()=>window.PersonalVocabulary?.edit(button.dataset.wbEdit,button));
    container.querySelectorAll('[data-wb-delete]').forEach(button=>button.onclick=()=>{if(confirm('직접 추가한 이 단어를 삭제할까요?')){clearAudioFocus();state.custom=state.custom.filter(w=>w.id!==button.dataset.wbDelete);delete state.progress[button.dataset.wbDelete];save();render();}});
    if(focus)document.querySelector('#wordbookCurrent')?.focus({preventScroll:true});
    markAudio();scheduleFit();rememberReader(items);
    window.MenuAudio?.refresh();
  }
  function selectExample(card,tabs) {
    const pairs=[...card.querySelectorAll('.wb-examples li')];
    if(ui.exampleIndex>=pairs.length)ui.exampleIndex=0;
    pairs.forEach((row,index)=>row.hidden=tabs&&index!==ui.exampleIndex);
    card.querySelectorAll('[data-wb-example-tab]').forEach(button=>button.setAttribute('aria-pressed',String(Number(button.dataset.wbExampleTab)===ui.exampleIndex)));
  }
  function fitCard() {
    const workspace=document.querySelector('.wb-workspace.is-card-mode'),card=workspace?.querySelector('.wb-flashcard');
    if(!card||!card.clientHeight)return;
    const mobile=window.matchMedia?window.matchMedia('(max-width:760px)').matches:window.innerWidth<=760;
    workspace.dataset.density='normal';workspace.dataset.exampleLayout='all';selectExample(card,false);
    if(!mobile)return;
    if(card.scrollHeight>card.clientHeight+2)workspace.dataset.density='compact';
    if(card.scrollHeight>card.clientHeight+2){workspace.dataset.exampleLayout='tabs';selectExample(card,true);}
  }
  function scheduleFit(){if(fitFrame!==null&&window.cancelAnimationFrame)cancelAnimationFrame(fitFrame);if(window.requestAnimationFrame)fitFrame=requestAnimationFrame(()=>{fitFrame=null;fitCard();});else fitCard();}
  window.addEventListener('resize',scheduleFit);window.visualViewport?.addEventListener('resize',scheduleFit);
  document.fonts?.ready.then(scheduleFit);document.fonts?.addEventListener('loadingdone',scheduleFit);
  const audioKey=value=>String(value||'').trim().replace(/\s+/g,' ').toLowerCase();
  function markAudio(){
    const card=document.querySelector('#wordList .wb-flashcard');if(!card)return;
    const active=card.dataset.wordbookId===ui.audioWordId;
    if(active)card.setAttribute('aria-current','true');else card.removeAttribute('aria-current');
    card.querySelectorAll('.wb-examples li').forEach(row=>{const p=row.querySelector('[lang="en"]'),current=active&&audioKey(p?.textContent)===ui.audioText;if(current)row.setAttribute('aria-current','true');else row.removeAttribute('aria-current');});
  }
  function followAudio(item,context={}){
    const container=document.querySelector('#wordList');if(!container)return false;
    if(ui.mode!=='card')return true;
    if(ui.filtersOpen||document.body.classList.contains('lesson-mode'))return false;
    const text=audioKey(item?.english);if(!text)return false;
    const owns=word=>audioKey(word.word)===text||examples(word).some(pair=>audioKey(pair[0])===text);
    const id=item.audioOwnerPage==='words'?item.audioOwnerId:String(item.id||'').replace(/:(?:word|example:\d+)$/,'');
    const current=container.querySelector('.wb-flashcard'),allWords=words(),candidates=rows();
    const target=allWords.find(word=>word.id===id&&owns(word))||allWords.find(word=>word.id===current?.dataset.wordbookId&&owns(word))||candidates.find(owns)||vocabulary().find(owns);
    if(!target)return false;
    ui.audioFocus=candidates.some(word=>word.id===target.id)?null:target;
    ui.audioText=text;ui.audioWordId=target.id;
    const exampleIndex=examples(target).findIndex(pair=>audioKey(pair[0])===text);ui.exampleIndex=Math.max(0,exampleIndex);
    if(current?.dataset.wordbookId!==target.id){window.MobileUI?.cancelMotion?.();ui.selected=selectionKey(target);render();}
    else{markAudio();scheduleFit();rememberReader();}
    return true;
  }
  function openDaily(section='daily'){
    restoreReader();wordFilter=section==='all'?'all':'daily';wordLimit=40;ui.mode='list';ui.query='';ui.selected='';ui.exampleIndex=0;
    show('words');
  }
  return {page:pageView,openDaily,render,examples,metadata,rows,followAudio,resumeAudioItem,audioItems:()=>audioItemsFor(rows())};
})();
