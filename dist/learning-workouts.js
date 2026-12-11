/* Device-only study routines. Curated grammar, source sentences and local records. */
window.LearningWorkouts = (() => {
  'use strict';
  const FOCUS={tense:'시제',number:'단복수·수일치',articles:'관사',prepositions:'전치사',collocation:'단어 조합',vocabulary:'어휘',listening:'듣기',reading:'읽기',other:'기타 문법'};
  const TYPE={transform:'문장 변형',personal:'내 단어 실전',dictation:'받아쓰기',collocation:'단어 조합',newsWord:'기사 핵심 단어',newsTranslation:'기사 문장 번역',newsMeaning:'기사 내용 확인'};
  let serial=0,activeRun=null,hubReturn='home';
  const ctx=()=>window.WorkoutContext||{};
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const normal=value=>String(value??'').normalize('NFC').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[.,!?;:"()…]/g,(mark,index,text)=>mark==='.'&&/\d/.test(text[index-1]||'')&&/\d/.test(text[index+1]||'')?mark:'').trim().replace(/\s+/g,' ').toLowerCase();
  const canonical=value=>normal(value).replace(/\bcan't\b/g,'cannot').replace(/\bwon't\b/g,'will not').replace(/\bshan't\b/g,'shall not').replace(/\b(\p{L}+)n't\b/gu,'$1 not').replace(/\bi'm\b/g,'i am').replace(/\b(you|we|they)'re\b/g,'$1 are').replace(/\b(i|you|we|they)'ve\b/g,'$1 have').replace(/\b(i|you|he|she|it|we|they)'ll\b/g,'$1 will').replace(/\bcan not\b/g,'cannot');
  const clone=value=>JSON.parse(JSON.stringify(value));
  const state=()=>ctx().getState?.()||{};
  function data(){const value=state().workouts;return{version:1,progress:{...(value?.progress||{})},attempts:Array.isArray(value?.attempts)?value.attempts.filter(row=>row&&typeof row==='object'&&typeof row.id==='string'&&typeof row.correct==='boolean'&&Number.isFinite(row.at)).slice(-500):[],newsLessons:{...(value?.newsLessons||{})},settings:{dictationMode:'gap',level:0,...value?.settings}};}
  function persist(next){try{const commit=ctx().commit;return typeof commit==='function'&&commit({...state(),workouts:next})!==false;}catch{return false;}}
  const main=()=>typeof document==='undefined'?null:document?.querySelector?.('#main');
  const hash=text=>{let n=2166136261;for(const c of String(text))n=Math.imul(n^c.codePointAt(0),16777619);return(n>>>0).toString(36);};
  const goal=()=>Math.max(1,Math.min(30,Number(ctx().goal?.())||10));
  const progressFor=item=>data().progress[item.id]||{};
  const safeURL=value=>{try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.href:'';}catch{return'';}};
  const sourceRefs=item=>(item.sourceRefs||[]).map(value=>typeof value==='string'?(window.WORKOUT_DATA?.sources||[]).find(row=>row.id===value):value).filter(Boolean);
  function sourceMarkup(item){const refs=sourceRefs(item);return refs.length?`<details class="lw-sources"><summary>용법·문장 출처</summary>${refs.map(ref=>{const url=safeURL(ref.url);return url?`<p><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(ref.publisher||'자료')} · ${esc(ref.name||ref.title||'원문')}</a>${ref.usage?`<small>${esc(ref.usage)}</small>`:''}</p>`:'';}).join('')}</details>`:'';}
  function focusOf(item){
    if(FOCUS[item.focus])return item.focus;
    const tag=String(item.focus||'')+' '+String(item.grammar||'')+' '+String(item.topic||'');
    if(/plural|number|agreement|복수|단수|수.?일치|3인칭/i.test(tag))return'number';
    if(/tense|시제|현재|과거|미래|완료|진행형/i.test(tag))return'tense';
    if(/article|관사/i.test(tag))return'articles';
    if(/preposition|전치사/i.test(tag))return'prepositions';
    if(/collocation|연어|조합/i.test(tag))return'collocation';
    if(item.workoutType==='dictation')return'listening';
    if(/news/i.test(item.workoutType||''))return'reading';
    return item.word?'vocabulary':'other';
  }
  function record(item,correct,{daily=false,defer=false}={}){
    const d=data(),now=Date.now(),old=d.progress[item.id]||{},focus=focusOf(item),streak=correct?(Number(old.streak)||0)+1:0;
    d.progress[item.id]={attempts:(Number(old.attempts)||0)+1,correct:(Number(old.correct)||0)+(correct?1:0),lastWrong:!correct,lastAttempt:now,due:now+(correct?[1,3,7,14,30][Math.min(4,streak-1)]*86400000:600000),streak,focus,kind:item.workoutType||'legacy'};
    d.attempts.push({id:item.id,focus,kind:item.workoutType||'legacy',correct:Boolean(correct),at:now});d.attempts=d.attempts.slice(-500);
    if(defer)return d;
    if(daily){try{const commit=ctx().commitAttempt;return typeof commit==='function'&&commit(d,Boolean(correct),item)!==false;}catch{return false;}}
    return persist(d);
  }
  function observeLegacy(item,correct,options={}){if(!item||item.kind==='workout')return false;return record({id:'lw:legacy:'+String(item.id||hash(item.sentence||item.english||'')),focus:focusOf(item),workoutType:'legacy'},correct,{defer:Boolean(options.defer)});}
  function correctLegacy(item,{defer=false}={}){
    if(!item||item.kind==='workout')return null;
    const id='lw:legacy:'+String(item.id||hash(item.sentence||item.english||'')),d=data();let index=-1;
    for(let n=d.attempts.length-1;n>=0;n--)if(d.attempts[n].id===id){index=n;break;}
    const old=d.progress[id];if(index<0||d.attempts[index].correct||!old)return null;
    d.attempts[index]={...d.attempts[index],correct:true,correctedAt:Date.now()};
    let streak=0;for(let n=d.attempts.length-1;n>=0;n--){const row=d.attempts[n];if(row.id!==id)continue;if(!row.correct)break;streak++;}
    d.progress[id]={...old,correct:Math.min(Number(old.attempts)||0,(Number(old.correct)||0)+1),lastWrong:false,streak,due:Date.now()+[1,3,7,14,30][Math.min(4,Math.max(0,streak-1))]*86400000};
    return defer?d:persist(d);
  }
  function weaknessSummary(){
    const counts=new Map();for(const attempt of data().attempts){const focus=FOCUS[attempt.focus]?attempt.focus:'other';if(!counts.has(focus))counts.set(focus,{focus,label:FOCUS[focus],attempts:0,wrong:0,correct:0});const row=counts.get(focus);row.attempts++;if(attempt.correct)row.correct++;else row.wrong++;}
    return [...counts.values()].sort((a,b)=>b.wrong-a.wrong||a.correct/a.attempts-b.correct/b.attempts);
  }
  function asWork(item,type=item.workoutType||item.kind){return{...item,id:String(item.id).startsWith('lw:')?String(item.id):'lw:'+type+':'+item.id,kind:'workout',workoutType:type,focus:focusOf({...item,workoutType:type})};}
  const levelAllowed=(item,selected)=>!selected||Number(item.level||3)===selected;
  const filterLevel=items=>{const selected=Number(data().settings.level)||0;return items.filter(item=>levelAllowed(item,selected));};
  function arranged(items){const now=Date.now(),d=data();return items.map((item,index)=>({item,index,p:d.progress[item.id]||{}})).sort((a,b)=>Number((a.p.due||0)>now)-Number((b.p.due||0)>now)||Number(!a.p.lastWrong)-Number(!b.p.lastWrong)||(a.p.attempts||0)-(b.p.attempts||0)||(a.p.due||0)-(b.p.due||0)||a.index-b.index).map(row=>row.item);}
  const regexEscape=text=>String(text).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  function blankFor(sentence,word){
    const needle=regexEscape(String(word).normalize('NFC')).replace(/[’‘']/g,"['’‘]").replace(/\s+/g,'\\s+');
    try{const pattern=new RegExp('(^|[^\\p{L}\\p{M}])('+needle+')(?=$|[^\\p{L}\\p{M}])','iu'),match=sentence.match(pattern);return match?{question:sentence.replace(pattern,'$1_____'),answer:match[2]}:null;}catch{return null;}
  }
  function personalItems(){
    const all=ctx().personalWords?.()||[],definitions=[...new Set(all.filter(word=>!word.meaningMissing&&word.meaning&&word.meaning!=='뜻 미등록').map(word=>word.meaning))],d=data();
    return all.flatMap(word=>{
      const pairs=[],seen=new Set(),add=(english,korean)=>{if(typeof english!=='string'||normal(english)===normal(word.word)||seen.has(normal(english)))return;const blank=blankFor(english,word.word);if(!blank)return;seen.add(normal(english));pairs.push({english,korean:typeof korean==='string'&&!/해석 미등록/.test(korean)?korean:'',...blank});};
      for(const example of Array.isArray(word.sentenceExamples)?word.sentenceExamples:[])if(example)add(example.sentence,example.translation);
      add(word.sentence,word.exampleTranslation||word.translation);
      for(const pair of window.Wordbook?.examples?.(word)||[])add(pair[0],pair[1]);
      const id='lw:personal:'+word.id,p=d.progress[id]||{},example=pairs[(p.attempts||0)%Math.max(1,pairs.length)];
      if(example)return[{id,kind:'workout',workoutType:'personal',focus:'vocabulary',level:3,sourceWordId:word.id,word:word.word,meaning:word.meaningMissing?'':word.meaning,...example,prompt:'저장한 단어로 빈칸을 완성하세요.',explanation:`${word.word}${!word.meaningMissing&&word.meaning?' · '+word.meaning:''}\n저장한 단어의 실제 예문입니다.`}];
      if(word.meaningMissing||!word.meaning||word.meaning==='뜻 미등록')return[];
      const choices=[word.meaning,...definitions.filter(meaning=>meaning!==word.meaning).slice(0,3)];
      if(choices.length<2)return[{id,kind:'workout',workoutType:'personal',focus:'vocabulary',level:2,sourceWordId:word.id,english:word.word,korean:word.meaning,prompt:'이 뜻에 맞는 내 단어를 영어로 입력하세요.',answer:word.word,explanation:`${word.word} · ${word.meaning}`}];
      return[{id,kind:'workout',workoutType:'personal',focus:'vocabulary',level:2,sourceWordId:word.id,word:word.word,english:word.word,korean:word.meaning,prompt:'이 단어의 뜻을 고르세요.',question:word.word,answer:word.meaning,choices,choiceLanguage:'ko',explanation:`${word.word} · ${word.meaning}`}];
    });
  }
  function sentenceBank(){return(ctx().sentenceItems?.()||[]).filter(item=>item&&typeof item.english==='string'&&item.english.trim()&&item.id&&!/_+/.test(item.english));}
  function dictationItems(mode=data().settings.dictationMode){
    return sentenceBank().map((source,index)=>{
      const level=Number(source.workoutLevel||source.levelNumber)||Math.max(1,Math.min(5,Math.ceil(source.english.split(/\s+/).length/5)));
      const words=source.english.match(/\p{Script=Latin}[\p{Script=Latin}\p{M}]*(?:['’‘-]\p{Script=Latin}[\p{Script=Latin}\p{M}]*)*/gu)||[];
      const candidates=words.filter(word=>word.length>=4&&!/^(this|that|with|from|have|been|will|they|them|there|their|would|could|should)$/i.test(word));
      const word=candidates[index%Math.max(1,candidates.length)],blank=mode==='gap'&&word?blankFor(source.english,word):null;
      const refs=source.source?.url?[{url:source.source.url,publisher:source.source.publisher,title:source.source.title,usage:'기존 학습 문장 원문'}]:[];
      return{id:'lw:dictation:'+source.id+':'+(blank?'gap':'full'),kind:'workout',workoutType:'dictation',focus:'listening',level,sourceId:source.id,sourceItem:source,english:source.english,korean:source.korean||'',alternatives:[],answer:blank?.answer,question:blank?.question,dictationMode:blank?'gap':'full',prompt:blank?'음성을 듣고 빠진 단어를 입력하세요.':'음성을 듣고 영어 문장 전체를 입력하세요.',explanation:'대소문자와 문장 끝 구두점은 구분하지 않아요. 받아쓰기는 제시된 음성 문장을 기준으로 채점합니다.',sourceRefs:refs};
    });
  }
  function catalog(){const bank=window.WORKOUT_DATA||{};return[...(bank.transforms||[]).map(item=>asWork(item,'transform')),...(bank.collocations||[]).map(item=>asWork(item,'collocation')),...personalItems(),...dictationItems()];}
  function todayItems(limit=3){
    const bank=window.WORKOUT_DATA||{},groups=[personalItems(),(bank.transforms||[]).map(item=>asWork(item,'transform')),(bank.collocations||[]).map(item=>asWork(item,'collocation')),dictationItems()];
    const wanted=Math.max(0,Math.min(30,Number(limit)||0)),out=[],seen=new Set();
    for(let turn=0;out.length<wanted&&turn<wanted+1;turn++)for(const pool of groups){const items=arranged(pool.filter(item=>item.workoutType==='personal'||levelAllowed(item,Number(state().sentenceLevel)||0)));const item=items.find(candidate=>!seen.has(candidate.id));if(item){out.push(item);seen.add(item.id);}if(out.length>=wanted)break;}
    return out;
  }
  function prepare(){ctx().prepare?.();window.MobileUI?.homeMode?.(false);window.MobileUI?.lessonMode?.(false);window.MobileUI?.cardMode?.(false);document.body.classList.add('learning-workouts-mode');}
  function stop(){serial++;activeRun=null;ctx().audioStop?.();window.SentenceWords?.close?.();document.body.classList.remove('learning-workouts-mode');}
  function exit(returnPage=hubReturn){stop();ctx().show?.(returnPage||'home');}
  function settingsUpdate(values){const d=data();d.settings={...d.settings,...values};return persist(d);}
  function openHub(returnPage=ctx().currentPage?.()||'home'){
    stop();hubReturn=returnPage;prepare();const d=data(),personal=personalItems().length,bank=window.WORKOUT_DATA||{};
    main().innerHTML=`<section class="lw-workspace lw-hub"><div class="lw-toolbar"><h1>골라서 연습</h1><button type="button" class="secondary" id="lwBack">닫기</button></div><div class="lw-body"><label class="lw-level">연습 난이도<select id="lwLevel" aria-label="연습 난이도"><option value="0">전체 단계</option>${[1,2,3,4,5].map(n=>`<option value="${n}" ${Number(d.settings.level)===n?'selected':''}>${n}단계</option>`).join('')}</select></label><div class="lw-mode-grid">${[['transform','문장 변형',`${(bank.transforms||[]).length}문제 · 시제와 단복수`],['personal','내 단어 실전',`${personal}단어 · 예문으로 복습`],['dictation','받아쓰기',`${sentenceBank().length}문장 · 음성으로 연습`],['collocation','단어 조합',`${(bank.collocations||[]).length}문제 · 자연스러운 표현`],['weakness','약점별 연습','틀린 문항의 주제로 다시 풀기'],['news','뉴스 미니 수업','핵심 단어 5개 · 번역 2 · 내용 확인 3']].map(([mode,label,description])=>`<button type="button" class="secondary lw-mode" data-lw-mode="${mode}"><strong>${label}</strong><span>${description}</span></button>`).join('')}</div><fieldset class="lw-dictation-settings"><legend>받아쓰기 방식</legend>${[['gap','일부 빈칸'],['full','문장 전체']].map(([value,label])=>`<button type="button" class="secondary" data-lw-dictation="${value}" aria-pressed="${d.settings.dictationMode===value}">${label}</button>`).join('')}</fieldset></div></section>`;
    main().querySelector('#lwBack').onclick=()=>exit(returnPage);
    main().querySelector('#lwLevel').onchange=event=>{if(!settingsUpdate({level:Number(event.target.value)}))event.target.value=d.settings.level;};
    main().querySelectorAll('[data-lw-dictation]').forEach(button=>button.onclick=()=>{if(settingsUpdate({dictationMode:button.dataset.lwDictation})){main().querySelectorAll('[data-lw-dictation]').forEach(row=>row.setAttribute('aria-pressed',String(row===button)));}});
    main().querySelectorAll('[data-lw-mode]').forEach(button=>button.onclick=()=>{const mode=button.dataset.lwMode;if(mode==='news'){stop();ctx().show?.('news');return;}if(mode==='weakness')return openWeakness(returnPage);if(mode==='personal')return openPersonal(returnPage);const pool=mode==='dictation'?dictationItems():(mode==='transform'?bank.transforms||[]:bank.collocations||[]).map(item=>asWork(item,mode));run(arranged(filterLevel(pool)).slice(0,goal()),{returnPage,title:TYPE[mode]});});
  }
  function openPersonal(returnPage=ctx().currentPage?.()||'words'){const all=personalItems(),pool=arranged(filterLevel(all));if(!pool.length){empty(all.length?'이 단계에는 연습할 내 단어가 없어요':'연습할 내 단어가 없어요',all.length?'연습 난이도를 전체 단계로 바꾸면 저장한 단어로 연습할 수 있어요.':'예문이 있거나 뜻을 등록한 단어를 저장해 주세요. 단어장 ✎ 버튼에서 뜻과 예문을 수정할 수 있어요.',returnPage);if(all.length){const button=document.createElement('button');button.type='button';button.className='secondary';button.textContent='전체 단계로 연습';button.onclick=()=>{if(settingsUpdate({level:0}))openPersonal(returnPage);};main().querySelector('.lw-actions').prepend(button);}return;}run(pool.slice(0,goal()),{returnPage,title:'내 단어 실전'});}
  function openWeakness(returnPage=ctx().currentPage?.()||'home'){
    stop();hubReturn=returnPage;prepare();const summary=weaknessSummary(),items=filterLevel(catalog());
    main().innerHTML=`<section class="lw-workspace lw-hub"><div class="lw-toolbar"><h1>약점별 연습</h1><button type="button" class="secondary" id="lwBack">닫기</button></div><div class="lw-body"><p class="lw-note">이 기능을 추가한 뒤 푼 문항의 주제로 분류합니다. 입력한 답의 오답 원인을 자동 진단한 결과는 아니에요.</p>${summary.length?`<div class="lw-weakness-list">${summary.map(row=>`<button type="button" class="secondary" data-lw-focus="${row.focus}" ${items.some(item=>focusOf(item)===row.focus)?'':'disabled'}><strong>${row.label}</strong><span>오답 ${row.wrong} / ${row.attempts}회 · 정답률 ${Math.round(row.correct/row.attempts*100)}%</span></button>`).join('')}</div>`:'<p>아직 분류할 학습 기록이 없어요. 먼저 문장 변형이나 받아쓰기를 풀어 보세요.</p>'}<h2>주제 골라 풀기</h2><div class="lw-focus-grid">${Object.entries(FOCUS).filter(([focus])=>items.some(item=>focusOf(item)===focus)).map(([focus,label])=>`<button type="button" class="secondary" data-lw-focus="${focus}">${label}</button>`).join('')}</div></div></section>`;
    main().querySelector('#lwBack').onclick=()=>exit(returnPage);main().querySelectorAll('[data-lw-focus]').forEach(button=>button.onclick=()=>run(arranged(items.filter(item=>focusOf(item)===button.dataset.lwFocus)).slice(0,goal()),{returnPage,title:FOCUS[button.dataset.lwFocus]+' 집중 연습'}));
  }
  function empty(heading,message,returnPage){stop();prepare();main().innerHTML=`<section class="lw-workspace lw-hub"><div class="lw-toolbar"><h1>${esc(heading)}</h1></div><div class="lw-body"><p>${esc(message)}</p></div><div class="lw-actions"><button type="button" class="primary" id="lwBack">돌아가기</button></div></section>`;main().querySelector('#lwBack').onclick=()=>exit(returnPage);}
  function expected(item){return String(item.answer??item.english??'');}
  function accepted(item,answer){return[expected(item),...(item.alternatives||[])].some(value=>canonical(value)===canonical(answer));}
  function shuffle(items,key){const rows=items.slice();let seed=parseInt(hash(key),36)||1;for(let i=rows.length-1;i>0;i--){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const j=seed%(i+1);[rows[i],rows[j]]=[rows[j],rows[i]];}return rows;}
  function renderItem(raw,hooks={}){
    const item=raw.kind==='workout'?raw:asWork(raw),token=++serial;ctx().audioStop?.();window.SentenceWords?.close?.();document.body.classList.add('learning-workouts-mode');
    const isCurrent=()=>serial===token&&main()?.querySelector('.lw-quiz')?.dataset.lwToken===String(token);
    const type=item.workoutType,newsWord=type==='newsWord',choice=Array.isArray(item.choices)&&item.choices.length>1,dictation=type==='dictation';let answered=false,selected='',lastInput='';
    const instruction=item.prompt||({newsTranslation:'한국어 뜻에 맞게 기사 원문을 영어로 입력하세요.',newsMeaning:item.question,collocation:'문맥에 맞는 단어 조합을 고르세요.'})[type]||'영어 답을 입력하세요.';
    let question='';
    if(newsWord)question=`<h2 class="lw-word" lang="en">${esc(item.word)}</h2><p>${esc(item.meaning)}</p>${item.meaningNote?`<p class="lw-note">${esc(item.meaningNote)}</p>`:''}<p class="sentence-english" lang="en">${esc(item.english)}</p><p class="sentence-korean">${esc(item.korean)}</p><button type="button" class="secondary" id="lwSaveWord">+ 내 단어장</button>`;
    else if(type==='transform')question=`<p class="lw-source-english" lang="en">${esc(item.sourceEnglish)}</p><p class="lw-prompt">${esc(instruction)}</p>`;
    else if(dictation)question=`<p class="lw-prompt">${esc(instruction)}</p>${item.dictationMode==='gap'?`<p class="lw-gap" lang="en">${esc(item.question)}</p>`:''}<div class="lw-listen-controls"><button type="button" class="secondary" id="lwListen">음성 듣기</button><button type="button" class="secondary" id="lwAudioStop" aria-label="받아쓰기 음성 정지">정지</button></div>`;
    else if(type==='newsTranslation')question=`<p class="lw-prompt">${esc(instruction)}</p><p class="sentence-korean">${esc(item.korean)}</p>`;
    else if(type==='newsMeaning')question=`<p class="lw-prompt">${esc(instruction)}</p><p class="sentence-english" lang="en">${esc(item.english)}</p>`;
    else question=`<p class="lw-prompt">${esc(instruction)}</p>${item.question?`<p class="lw-gap" lang="${item.choiceLanguage==='ko'?'en':'en'}">${esc(item.question)}</p>`:`<p class="sentence-korean">${esc(item.korean)}</p>`}${item.korean&&item.question&&!choice?`<p class="sentence-korean">${esc(item.korean)}</p>`:''}`;
    const choices=choice?shuffle([...new Set(item.choices.map(String))],item.id+':'+(progressFor(item).attempts||0)):[];
    main().innerHTML=`<section class="lw-workspace lw-quiz" data-lw-token="${token}" data-lw-id="${esc(item.id)}"><div class="lw-toolbar"><button type="button" class="secondary" id="lwExit" aria-label="연습 끝내기">닫기</button><strong>${esc(hooks.title||TYPE[type]||'학습')}</strong><span>${hooks.position||1} / ${hooks.total||1}</span></div><div class="lw-body"><div class="lw-meta"><span>${esc(FOCUS[focusOf(item)])}</span><span>${newsWord?'단어 익히기':choice?'보기 선택':dictation?'듣고 입력':'직접 입력'}</span></div>${question}${newsWord?'':`${!choice?'<p class="lw-answer-note">모범 답안과 비교해요.</p>':''}<form id="lwForm">${choice?`<div class="lw-choices" role="group" aria-label="정답 보기">${choices.map((value,index)=>`<button type="button" class="secondary" data-lw-choice="${index}" aria-pressed="false" lang="${item.choiceLanguage==='ko'||type==='newsMeaning'?'ko':'en'}">${esc(value)}</button>`).join('')}</div>`:`<label class="lw-answer-label" for="lwAnswer">${dictation&&item.dictationMode==='gap'||type==='personal'&&item.answer?'영어 단어':'영어 문장'}</label><textarea id="lwAnswer" rows="3" maxlength="2000" lang="en" autocapitalize="none" autocorrect="off" autocomplete="off" spellcheck="false" placeholder="영어로 입력하세요"></textarea>`}<div class="lw-form-actions"><button type="submit" class="primary" id="lwSubmit">정답 확인</button><button type="button" class="secondary" id="lwSkip">정답 보기</button></div></form>`}<p class="lw-status" role="status" id="lwStatus"></p><div class="lw-feedback" id="lwFeedback" hidden></div></div><div class="lw-actions" ${newsWord?'':'hidden'} id="lwNextActions"><button type="button" class="primary" id="lwNext">${hooks.last?'결과 보기':'다음'}</button></div></section>`;
    const root=main().querySelector('.lw-quiz');
    root.querySelector('#lwExit').onclick=()=>{if(!isCurrent())return;if(hooks.onExit)hooks.onExit();else exit(hooks.returnPage||hubReturn);};
    root.querySelector('#lwNext').onclick=()=>{if(isCurrent()&&(answered||newsWord)){ctx().audioStop?.();hooks.onNext?.();}};
    let audioRequest=0;
    const play=()=>{
      if(!isCurrent())return;const request=++audioRequest;root.querySelector('#lwStatus').textContent='음성을 준비하고 있어요…';
      try{const result=typeof ctx().audioPlay==='function'?ctx().audioPlay(item.sourceItem||item):ctx().speak?.(item.english);Promise.resolve(result).then(ok=>{if(isCurrent()&&request===audioRequest)root.querySelector('#lwStatus').textContent=ok===false?'음성을 재생하지 못했어요. 다시 눌러 주세요.':'음성 재생을 시작했어요.';}).catch(()=>{if(isCurrent()&&request===audioRequest)root.querySelector('#lwStatus').textContent='음성을 재생하지 못했어요. 다시 눌러 주세요.';});}
      catch{if(isCurrent()&&request===audioRequest)root.querySelector('#lwStatus').textContent='음성을 재생하지 못했어요. 다시 눌러 주세요.';}
    };
    if(newsWord){root.querySelector('#lwSaveWord').onclick=()=>{if(!isCurrent())return;const result=window.PersonalVocabulary?.add?.({word:item.word,sentence:item.english,translation:item.korean});root.querySelector('#lwStatus').textContent=result?.ok?(result.duplicate?'이미 저장한 단어예요.':'내 단어장에 저장했어요.'):result?.error||'단어를 저장하지 못했어요.';};return;}
    root.querySelector('#lwListen')?.addEventListener('click',play);root.querySelector('#lwAudioStop')?.addEventListener('click',()=>{if(isCurrent()){++audioRequest;ctx().audioStop?.();root.querySelector('#lwStatus').textContent='음성을 정지했어요.';}});
    root.querySelectorAll('[data-lw-choice]').forEach(button=>button.onclick=()=>{if(!isCurrent()||answered)return;selected=choices[Number(button.dataset.lwChoice)];root.querySelectorAll('[data-lw-choice]').forEach(row=>row.setAttribute('aria-pressed',String(row===button)));});
    function submit(skipped=false){
      if(!isCurrent()||answered)return;
      const answer=choice?selected:root.querySelector('#lwAnswer')?.value||'';
      if(!skipped&&!answer.trim()){root.querySelector('#lwStatus').textContent=choice?'보기를 선택해 주세요.':'영어 답을 입력해 주세요.';return;}
      const ok=!skipped&&accepted(item,answer);
      if(!record(item,ok,{daily:true})){root.querySelector('#lwStatus').textContent='학습 결과를 저장하지 못했어요. 저장 공간을 확인한 뒤 다시 눌러 주세요.';return;}
      answered=true;lastInput=answer;root.querySelectorAll('#lwForm button,#lwForm textarea').forEach(control=>control.disabled=true);root.querySelector('#lwStatus').textContent='';
      const feedback=root.querySelector('#lwFeedback');feedback.hidden=false;feedback.innerHTML=`<h2>${ok?'정답이에요':'다시 익혀 보세요'}</h2><p class="tr-correct" lang="en">${esc(item.english)}</p>${item.korean?`<p class="tr-feedback-korean">${esc(item.korean)}</p>`:''}${!choice&&!ok&&!skipped?(window.SentenceDiff?.render?.({english:expected(item),alternatives:item.alternatives||[]},lastInput,{accepted:false})||`<p class="lw-wrong-answer" lang="en">${esc(lastInput)}</p>`):''}${choice&&!ok?`<p>정답: <strong lang="${item.choiceLanguage==='ko'||type==='newsMeaning'?'ko':'en'}">${esc(expected(item))}</strong></p>`:''}${item.explanation?`<p class="lw-explanation">${esc(item.explanation).replace(/\n/g,'<br>')}</p>`:''}<div class="lw-feedback-tools"><button type="button" class="secondary" id="lwAnswerListen">문장 다시 듣기</button>${window.SentenceExplanation?.button?.({english:item.english,korean:item.korean||'',note:item.explanation||'',references:sourceRefs(item)},'문장 설명')||''}</div>${sourceMarkup(item)}`;
      root.querySelector('#lwAnswerListen').onclick=play;root.querySelector('#lwNextActions').hidden=false;
      hooks.onAnswer?.(ok,item);
    }
    root.querySelector('#lwForm').onsubmit=event=>{event.preventDefault();submit(false);};root.querySelector('#lwSkip').onclick=()=>submit(true);
  }
  function run(items,{returnPage=ctx().currentPage?.()||hubReturn,title='연습',article=null}={}){
    stop();hubReturn=returnPage;prepare();const valid=(Array.isArray(items)?items:[]).filter(item=>item&&item.id&&item.english).map(item=>item.kind==='workout'?item:asWork(item));
    if(!valid.length)return empty('이 조건에는 연습 문제가 없어요','단계를 전체로 바꾸거나 다른 연습을 골라 주세요.',returnPage);
    const session={items:valid,index:0,correct:0,graded:0,returnPage,title,article};activeRun=session;
    const next=()=>{if(activeRun!==session)return;session.index++;if(session.index>=session.items.length)return finish(session);draw();};
    const draw=()=>renderItem(session.items[session.index],{position:session.index+1,total:session.items.length,title,last:session.index===session.items.length-1,returnPage,onAnswer(ok,item){session.graded++;if(ok)session.correct++;},onNext:next,onExit:()=>exit(returnPage)});
    draw();
  }
  function finish(session){
    if(activeRun!==session)return;serial++;ctx().audioStop?.();
    if(session.article){const d=data();d.newsLessons[session.article.id]={completedAt:Date.now(),correct:session.correct,graded:session.graded,steps:session.items.length};persist(d);}
    main().innerHTML=`<section class="lw-workspace lw-summary"><div class="lw-toolbar"><h1>연습 완료</h1></div><div class="lw-body"><p class="lw-result-score"><strong>${session.correct}</strong> / ${session.graded}</p><p>${session.graded}문제 중 ${session.correct}문제를 맞혔어요.${session.article?' 핵심 단어 5개는 점수에 포함하지 않아요.':''}</p></div><div class="lw-actions"><button type="button" class="primary" id="lwDone">${session.returnPage==='news'?'기사로 돌아가기':'돌아가기'}</button><button type="button" class="secondary" id="lwWeakness">약점 보기</button></div></section>`;
    main().querySelector('#lwDone').onclick=()=>exit(session.returnPage);main().querySelector('#lwWeakness').onclick=()=>openWeakness(session.returnPage);
  }
  function runNews(article,plan){
    const source={url:article.url,publisher:article.publisher||'London School of Economics',title:article.title,usage:'기사 원문·기존 한국어 번역'},items=[];
    for(const word of plan.words||[])items.push({id:'lw:news:'+article.id+':word:'+hash(word.word),kind:'workout',workoutType:'newsWord',focus:'vocabulary',word:word.word,meaning:word.meaning,meaningNote:word.meaningNote,english:word.sentence,korean:word.korean||'',sourceRefs:[source]});
    for(const item of [...(plan.translations||[]),...(plan.comprehension||[])])items.push(asWork({...item,sourceRefs:[source]},item.kind==='newsMeaning'?'newsMeaning':'newsTranslation'));
    run(items,{returnPage:'news',title:'뉴스 미니 수업',article});
  }
  return Object.freeze({openHub,openPersonal,openWeakness,todayItems,renderItem,run,runNews,stop,record,observeLegacy,correctLegacy,catalog,weaknessSummary,personalItems,dictationItems,accepted,focusOf});
})();
