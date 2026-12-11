/* Device-only study routines. Curated grammar, source sentences and local records. */
window.LearningWorkouts = (() => {
  'use strict';
  const FOCUS={tense:'시제',number:'단복수·수일치',articles:'관사',prepositions:'전치사',collocation:'단어 조합',vocabulary:'어휘',listening:'듣기',reading:'읽기',other:'기타 문법'};
  const TYPE={transform:'문장 바꿔 말하기',personal:'내 단어 실전',dictation:'받아쓰기',collocation:'단어 조합',newsWord:'기사 핵심 단어',newsTranslation:'기사 문장 번역',newsMeaning:'기사 내용 확인',confusion:'헷갈린 표현'};
  let serial=0,activeRun=null,hubReturn='home';
  const ctx=()=>window.WorkoutContext||{};
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const normal=value=>String(value??'').normalize('NFC').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[.,!?;:"()…]/g,(mark,index,text)=>mark==='.'&&/\d/.test(text[index-1]||'')&&/\d/.test(text[index+1]||'')?mark:'').trim().replace(/\s+/g,' ').toLowerCase();
  const canonical=value=>normal(value).replace(/\bcan't\b/g,'cannot').replace(/\bwon't\b/g,'will not').replace(/\bshan't\b/g,'shall not').replace(/\b(\p{L}+)n't\b/gu,'$1 not').replace(/\bi'm\b/g,'i am').replace(/\b(you|we|they)'re\b/g,'$1 are').replace(/\b(i|you|we|they)'ve\b/g,'$1 have').replace(/\b(i|you|he|she|it|we|they)'ll\b/g,'$1 will').replace(/\bcan not\b/g,'cannot');
  const clone=value=>JSON.parse(JSON.stringify(value));
  const state=()=>ctx().getState?.()||{};
  function data(){const value=state().workouts;return{...(value&&typeof value==='object'&&!Array.isArray(value)?value:{}),version:1,confusions:{...(value?.confusions&&typeof value.confusions==='object'&&!Array.isArray(value.confusions)?value.confusions:{})},progress:{...(value?.progress||{})},attempts:Array.isArray(value?.attempts)?value.attempts.filter(row=>row&&typeof row==='object'&&typeof row.id==='string'&&typeof row.correct==='boolean'&&Number.isFinite(row.at)).slice(-500):[],newsLessons:{...(value?.newsLessons||{})},settings:{dictationMode:'gap',level:0,...value?.settings}};}
  function persist(next){try{const commit=ctx().commit;return typeof commit==='function'&&commit({...state(),workouts:next})!==false;}catch{return false;}}
  const main=()=>typeof document==='undefined'?null:document?.querySelector?.('#main');
  let answerRevealFrame=0;
  function revealAnswer(){
    if(answerRevealFrame)return;
    const queue=window.requestAnimationFrame?.bind(window)||window.setTimeout.bind(window);
    answerRevealFrame=queue(()=>{
      answerRevealFrame=0;
      const input=document.activeElement,scroller=main();
      if(window.innerWidth>760||!document.body.classList.contains('learning-workouts-mode')||!document.body.classList.contains('keyboard-open')||input?.id!=='lwAnswer'||input.disabled||!scroller?.contains(input))return;
      const form=input.closest('form'),view=window.visualViewport,viewportTop=view?.offsetTop||0,bounds=scroller.getBoundingClientRect(),entry=input.getBoundingClientRect(),answer=form?.getBoundingClientRect();
      if(!answer)return;
      const top=Math.max(bounds.top,viewportTop)+10,bottom=Math.min(bounds.bottom,viewportTop+(view?.height||window.innerHeight))-10;
      // Scroll only this practice screen, so Safari cannot pan the entire app
      // while the input and its submit buttons are being kept in view together.
      const delta=answer.bottom>bottom?Math.min(answer.bottom-bottom,entry.top-top):entry.top<top?entry.top-top:0;
      if(Math.abs(delta)>1)scroller.scrollTop+=delta;
    });
  }
  document.addEventListener('focusin',revealAnswer);
  window.addEventListener('resize',revealAnswer);
  window.visualViewport?.addEventListener('resize',revealAnswer);
  window.visualViewport?.addEventListener('scroll',revealAnswer);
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
  function record(item,correct,{daily=false,defer=false,answer='',skipped=false}={}){
    const d=data(),now=Date.now(),old=d.progress[item.id]||{},focus=focusOf(item),streak=correct?(Number(old.streak)||0)+1:0;
    d.progress[item.id]={attempts:(Number(old.attempts)||0)+1,correct:(Number(old.correct)||0)+(correct?1:0),lastWrong:!correct,lastAttempt:now,due:now+(correct?[1,3,7,14,30][Math.min(4,streak-1)]*86400000:600000),streak,focus,kind:item.workoutType||'legacy'};
    const attempt={id:item.id,focus,kind:item.workoutType||'legacy',correct:Boolean(correct),at:now};
    if(!correct&&!skipped){const pair=deriveConfusion(item,answer);if(pair){const link=saveConfusion(d,pair,now);attempt.confusionId=link.id;attempt.confusionContextKey=link.key;}}
    if(item.workoutType==='confusion'&&item.confusionId&&d.confusions[item.confusionId]){const pair=d.confusions[item.confusionId];d.confusions[item.confusionId]={...pair,reviewAttempts:(pair.reviewAttempts||0)+1,reviewCorrect:(pair.reviewCorrect||0)+(correct?1:0),lastReviewAt:now,lastReviewWrong:!correct,due:d.progress[item.id].due};}
    d.attempts.push(attempt);d.attempts=d.attempts.slice(-500);
    if(defer)return d;
    if(daily){try{const commit=ctx().commitAttempt;return typeof commit==='function'&&commit(d,Boolean(correct),item)!==false;}catch{return false;}}
    return persist(d);
  }
  function observeLegacy(item,correct,options={}){if(!item||item.kind==='workout')return false;return record({...item,originalSourceId:item.id,queueSourceId:item.sourceId||item.id,id:'lw:legacy:'+String(item.id||hash(item.sentence||item.english||'')),focus:focusOf(item),workoutType:'legacy'},correct,{defer:Boolean(options.defer),answer:options.answer||'',skipped:Boolean(options.skipped)});}
  function correctLegacy(item,{defer=false}={}){
    if(!item||item.kind==='workout')return null;
    const id='lw:legacy:'+String(item.id||hash(item.sentence||item.english||'')),d=data();let index=-1;
    for(let n=d.attempts.length-1;n>=0;n--)if(d.attempts[n].id===id){index=n;break;}
    const old=d.progress[id];if(index<0||d.attempts[index].correct||!old)return null;
    removeConfusionContribution(d,d.attempts[index]);
    d.attempts[index]={...d.attempts[index],correct:true,correctedAt:Date.now()};
    let streak=0;for(let n=d.attempts.length-1;n>=0;n--){const row=d.attempts[n];if(row.id!==id)continue;if(!row.correct)break;streak++;}
    d.progress[id]={...old,correct:Math.min(Number(old.attempts)||0,(Number(old.correct)||0)+1),lastWrong:false,streak,due:Date.now()+[1,3,7,14,30][Math.min(4,Math.max(0,streak-1))]*86400000};
    return defer?d:persist(d);
  }
  const phraseOK=value=>typeof value==='string'&&value.length>0&&value.length<=80&&value.trim().split(/\s+/).length<=4&&/^\p{Script=Latin}[\p{Script=Latin}\p{M}]*(?:['’‘-]\p{Script=Latin}[\p{Script=Latin}\p{M}]*)*(?: \p{Script=Latin}[\p{Script=Latin}\p{M}]*(?:['’‘-]\p{Script=Latin}[\p{Script=Latin}\p{M}]*)*)*$/u.test(value);
  function targetFor(item){
    if(item.workoutType==='legacy')return String(item.answer??(['translation','typing'].includes(item.kind)||item.english&&!item.word?item.english:item.word)??'');
    return expected(item);
  }
  function comparisonTokens(text){return[...String(text).matchAll(/\p{Script=Latin}[\p{Script=Latin}\p{M}]*(?:['’‘-]\p{Script=Latin}[\p{Script=Latin}\p{M}]*)*|\d+(?:\.\d+)?/gu)].map(match=>({word:match[0],value:normal(match[0]),start:match.index,end:match.index+match[0].length}));}
  function deriveConfusion(item,answer){
    if(!item||item.workoutType==='confusion'||typeof answer!=='string'||!answer.trim()||answer.length>2000)return null;
    const target=targetFor(item);if(!target||target.length>2000||[target,...(item.alternatives||[])].some(value=>canonical(value)===canonical(answer)))return null;
    const english=String(item.english||item.sentence||'').trim();if(!english||english.length>2000||/_+/.test(english))return null;
    let correct='',wrong='',question='',authoredChoice=false;
    const choices=Array.isArray(item.choices)?item.choices.map(String):[];
    if(choices.includes(answer)&&choices.includes(target)&&phraseOK(target)&&phraseOK(answer)){
      const blank=blankFor(english,target);if(!blank)return null;correct=target;wrong=answer;question=typeof item.question==='string'&&/_+/.test(item.question)?item.question:blank.question;authoredChoice=true;
    }else if(phraseOK(target)&&phraseOK(answer)&&item.question&&/_+/.test(item.question)&&!['translation','typing'].includes(item.kind)&&item.workoutType!=='newsTranslation'){
      const blank=blankFor(english,target);if(!blank)return null;correct=target;wrong=answer;question=item.question;
    }else{
      const expectedTokens=comparisonTokens(target),actualTokens=comparisonTokens(answer);let begin=0;
      while(begin<expectedTokens.length&&begin<actualTokens.length&&expectedTokens[begin].value===actualTokens[begin].value)begin++;
      let endExpected=expectedTokens.length,endActual=actualTokens.length;
      while(endExpected>begin&&endActual>begin&&expectedTokens[endExpected-1].value===actualTokens[endActual-1].value){endExpected--;endActual--;}
      // Only one replaced token is sufficiently clear. Reordering, missing words,
      // several unrelated differences, and whole rewritten sentences stay out.
      if(endExpected-begin!==1||endActual-begin!==1)return null;
      correct=expectedTokens[begin].word;wrong=actualTokens[begin].word;
      if(!phraseOK(correct)||!phraseOK(wrong)||normal(correct)===normal(wrong))return null;
      let first=begin,last=endExpected;
      if(begin>0&&/^(look|looks|looked|looking)$/i.test(expectedTokens[begin-1].word)&&/^(at|for)$/i.test(correct)&&/^(at|for)$/i.test(wrong)){
        const anchor=expectedTokens[begin-1].word;correct=anchor+' '+correct;wrong=anchor+' '+wrong;first--;
      }
      if(normal(english)!==normal(target)){
        const blank=blankFor(english,correct);if(!blank)return null;question=blank.question;
      }else question=target.slice(0,expectedTokens[first].start)+'_____'+target.slice(expectedTokens[last-1].end);
    }
    if(!phraseOK(correct)||!phraseOK(wrong)||normal(correct)===normal(wrong)||!question||question.length>2000)return null;
    const focus=focusOf(item),pairKey=normal(wrong)+'|'+normal(correct)+'|'+focus,id='cf:'+hash(pairKey)+hash('pair:'+pairKey);
    const sourceId=String(item.id||'').slice(0,180);if(!sourceId)return null;
    const contextKey=sourceId+'|'+normal(english)+'|'+normal(target),key='cx:'+hash(contextKey)+hash('context:'+contextKey);
    const refs=sourceRefs(item).slice(0,8).map(ref=>({url:safeURL(ref.url),publisher:String(ref.publisher||'').slice(0,120),name:String(ref.name||ref.title||'').slice(0,240),usage:String(ref.usage||'').slice(0,240)})).filter(ref=>ref.url&&ref.url.length<=2048);
    const sourceKind=['transform','personal','dictation','collocation','newsTranslation'].includes(item.workoutType)?item.workoutType:'legacy';
    const custom=(ctx().personalWords?.()||[]).find(word=>word.id===item.sourceWordId||word.id===item.originalSourceId||word.id===item.queueSourceId||word.id===item.id);
    const sourceWordId=String(item.sourceWordId||custom?.id||'').slice(0,180),queueSourceId=String(item.queueSourceId||item.sourceItem?.id||item.sourceId||sourceWordId||sourceId).slice(0,180);
    return{id,wrong,correct,focus,context:{key,sourceId,sourceWordId,queueSourceId,sourceWord:String(item.word||custom?.word||'').slice(0,60),sourceKind,english,korean:String(item.korean||item.translation||'').slice(0,2000),question,sourceAnswer:target,submittedAnswer:answer.trim(),explanation:String(item.explanation||item.note||'').slice(0,2000),level:Math.max(1,Math.min(5,Number(item.workoutLevel||item.levelNumber||item.level)||3)),sourceRefs:refs,authoredChoice}};
  }
  function saveConfusion(d,derived,now){
    const old=d.confusions[derived.id],prior=old&&old.wrong&&old.correct?old:null,contexts=Array.isArray(prior?.contexts)?prior.contexts:[],existing=contexts.find(context=>context.key===derived.context.key);
    const context={...derived.context,capturedAt:now,count:(Number(existing?.count)||0)+1};delete context.authoredChoice;
    const next={id:derived.id,wrong:derived.wrong,correct:derived.correct,focus:derived.focus,occurrences:(Number(prior?.occurrences)||0)+1,createdAt:prior?.createdAt||now,lastWrongAt:now,contexts:[...contexts.filter(row=>row.key!==context.key),context].slice(-3),reviewAttempts:Number(prior?.reviewAttempts)||0,reviewCorrect:Number(prior?.reviewCorrect)||0,lastReviewAt:Number(prior?.lastReviewAt)||0,lastReviewWrong:Boolean(prior?.lastReviewWrong),due:now};
    d.confusions[derived.id]=next;
    const rows=Object.values(d.confusions).filter(row=>row&&row.id&&Array.isArray(row.contexts)).sort((a,b)=>(b.lastWrongAt||0)-(a.lastWrongAt||0));d.confusions=Object.fromEntries(rows.slice(0,200).map(row=>[row.id,row]));
    return{id:derived.id,key:context.key};
  }
  function removeConfusionContribution(d,attempt){
    const row=d.confusions[attempt.confusionId];if(!row)return;
    if((row.occurrences||0)<=1){delete d.confusions[attempt.confusionId];return;}
    const contexts=(row.contexts||[]).flatMap(context=>context.key!==attempt.confusionContextKey?[context]:context.count>1?[{...context,count:context.count-1}]:[]);
    if(!contexts.length){delete d.confusions[attempt.confusionId];return;}
    d.confusions[attempt.confusionId]={...row,occurrences:row.occurrences-1,contexts};
  }
  function liveContext(context){
    if(!context?.english||!context.question)return false;
    if(context.sourceWordId){
      const word=(ctx().personalWords?.()||[]).find(row=>row.id===context.sourceWordId);if(!word)return false;
      const texts=[word.sentence,...(Array.isArray(word.sentenceExamples)?word.sentenceExamples.map(row=>row?.sentence):[]),...(window.Wordbook?.examples?.(word)||[]).map(row=>row[0])].filter(Boolean);
      return texts.some(text=>normal(text)===normal(context.english))||normal(context.english)===normal(word.word)&&normal(context.korean)===normal(word.meaning);
    }
    if(context.sourceKind==='transform'||context.sourceKind==='collocation'){
      const bank=context.sourceKind==='transform'?window.WORKOUT_DATA?.transforms:window.WORKOUT_DATA?.collocations;
      const current=(bank||[]).find(row=>asWork(row,context.sourceKind).id===context.sourceId);
      return Boolean(current&&normal(current.english)===normal(context.english));
    }
    return true;
  }
  function confusionItems(selectedLevel=0){
    const now=Date.now();
    return Object.values(data().confusions).filter(row=>row&&phraseOK(row.correct)&&phraseOK(row.wrong)&&Array.isArray(row.contexts)).flatMap(row=>{
      const contexts=row.contexts.filter(context=>liveContext(context)&&(!selectedLevel||Number(context.level||3)===Number(selectedLevel)));if(!contexts.length)return[];
      const context=contexts[(Number(row.reviewAttempts)||0)%contexts.length];
      return[{id:'lw:confusion:'+row.id,kind:'workout',workoutType:'confusion',confusionId:row.id,sourceId:context.queueSourceId||context.sourceWordId||context.sourceId,focus:FOCUS[row.focus]?row.focus:'other',level:context.level,english:context.english,korean:context.korean,question:context.question,answer:row.correct,choices:[row.correct,row.wrong],prompt:'이 문장에서 예시 답안에 해당하는 표현을 고르세요.',explanation:`내가 제출한 표현: ${row.wrong}\n예시 답안의 표현: ${row.correct}${context.explanation?'\n'+context.explanation:''}`,sourceRefs:context.sourceRefs,confusionContext:context,confusionWrong:row.wrong,occurrences:row.occurrences,reviewMistakes:Math.max(0,(Number(row.reviewAttempts)||0)-(Number(row.reviewCorrect)||0)),wrongCount:(Number(row.occurrences)||0)+Math.max(0,(Number(row.reviewAttempts)||0)-(Number(row.reviewCorrect)||0)),currentWrong:Boolean(row.lastReviewWrong)||!row.lastReviewAt||Number(row.lastWrongAt||0)>Number(row.lastReviewAt||0),recentWrongAt:Math.max(Number(row.lastWrongAt)||0,row.lastReviewWrong?Number(row.lastReviewAt)||0:0),due:row.due||0}];
    }).sort((a,b)=>Number(a.due>now)-Number(b.due>now)||(b.wrongCount||0)-(a.wrongCount||0)||Number(b.currentWrong)-Number(a.currentWrong)||(b.recentWrongAt||0)-(a.recentWrongAt||0)||a.due-b.due||String(a.id).localeCompare(String(b.id)));
  }
  function openConfusions(returnPage=ctx().currentPage?.()||'home'){
    stop();hubReturn=returnPage;prepare();const all=confusionItems(),items=filterLevel(all);
    main().innerHTML=`<section class="lw-workspace lw-hub lw-confusions"><div class="lw-toolbar"><h1>헷갈린 표현</h1><button type="button" class="secondary" id="lwBack">닫기</button></div><div class="lw-body"><p class="lw-note">직접 제출한 답에서 한 곳의 표현 차이가 명확한 항목입니다. 다른 번역도 가능하므로, 이 문장의 예시 답안과 비교해 보세요.</p>${items.length?`<button type="button" class="primary" id="lwConfusionAll">${items.length}짝 연습하기</button>${items.map(item=>`<article class="card lw-confusion-card"><div class="lw-confusion-pair"><p><small>이 문장에서 내 답</small><strong lang="en">${esc(item.confusionWrong)}</strong></p><p><small>예시 답안의 표현</small><strong lang="en">${esc(item.answer)}</strong></p></div><p class="lw-source-english" lang="en">${esc(item.english)}</p>${item.korean?`<p>${esc(item.korean)}</p>`:''}${item.confusionContext.explanation?`<p class="lw-explanation">${esc(item.confusionContext.explanation)}</p>`:''}<p class="lw-note">${esc(FOCUS[focusOf(item)])} · 같은 대비 ${item.occurrences}회</p><div class="lw-form-actions"><button type="button" class="secondary" data-lw-pair="${esc(item.confusionId)}">이 짝 연습</button><button type="button" class="secondary" data-lw-forget="${esc(item.confusionId)}">삭제</button></div></article>`).join('')}`:`<h2>${all.length?'이 단계에는 저장된 표현 짝이 없어요':'아직 저장된 표현 짝이 없어요'}</h2><p>${all.length?'연습 난이도를 전체 단계로 바꿔 확인해 보세요.':'선택하거나 직접 입력한 오답에서 명확한 표현 차이가 생기면 여기에 모입니다. 정답 보기만 한 문항은 추가하지 않아요.'}</p>${all.length?'<button type="button" class="secondary" id="lwConfusionLevelAll">전체 단계로 보기</button>':''}`}</div></section>`;
    main().querySelector('#lwBack').onclick=()=>exit(returnPage);
    main().querySelector('#lwConfusionAll')?.addEventListener('click',()=>run(items.slice(0,goal()),{returnPage,title:'헷갈린 표현'}));
    main().querySelector('#lwConfusionLevelAll')?.addEventListener('click',()=>{if(settingsUpdate({level:0}))openConfusions(returnPage);});
    main().querySelectorAll('[data-lw-pair]').forEach(button=>button.onclick=()=>{const item=items.find(row=>row.confusionId===button.dataset.lwPair);if(item)run([item],{returnPage,title:'헷갈린 표현'});});
    main().querySelectorAll('[data-lw-forget]').forEach(button=>button.onclick=()=>{const d=data();delete d.confusions[button.dataset.lwForget];if(persist(d))openConfusions(returnPage);else button.textContent='저장 실패 · 재시도';});
  }
  function openTransforms(returnPage=ctx().currentPage?.()||'home'){
    stop();hubReturn=returnPage;prepare();const settings=data().settings,category=['tense','subject','number'].includes(settings.transformCategory)?settings.transformCategory:'all';
    main().innerHTML=`<section class="lw-workspace lw-hub"><div class="lw-toolbar"><h1>문장 바꿔 말하기</h1><button type="button" class="secondary" id="lwBack">닫기</button></div><div class="lw-body"><div class="lw-focus-grid" role="group" aria-label="바꿔 말하기 유형">${[['all','전체'],['tense','시제'],['subject','주어'],['number','단복수']].map(([value,label])=>`<button type="button" class="secondary" data-lw-transform-category="${value}" aria-pressed="${category===value}">${label}</button>`).join('')}</div><label class="lw-level">연습 난이도<select id="lwTransformLevel">${[0,1,2,3,4,5].map(level=>`<option value="${level}" ${Number(settings.level||0)===level?'selected':''}>${level?level+'단계':'전체 단계'}</option>`).join('')}</select></label><p class="lw-note" id="lwTransformCount"></p><button type="button" class="primary" id="lwTransformStart">연습 시작</button></div></section>`;
    let selected=category;const pool=()=>filterLevel((window.WORKOUT_DATA?.transforms||[]).filter(item=>selected==='all'||item.category===selected).map(item=>asWork(item,'transform'))),refresh=()=>{const rows=pool();main().querySelector('#lwTransformCount').textContent=rows.length?`${rows.length}문제 · 원문을 조건에 맞게 바꿔 입력하세요.`:'이 유형·단계에는 문제가 없어요. 전체 단계를 선택해 보세요.';main().querySelector('#lwTransformStart').disabled=!rows.length;};
    main().querySelector('#lwBack').onclick=()=>exit(returnPage);main().querySelector('#lwTransformLevel').onchange=event=>{if(settingsUpdate({level:Number(event.target.value)}))refresh();};
    main().querySelectorAll('[data-lw-transform-category]').forEach(button=>button.onclick=()=>{selected=button.dataset.lwTransformCategory;settingsUpdate({transformCategory:selected});main().querySelectorAll('[data-lw-transform-category]').forEach(row=>row.setAttribute('aria-pressed',String(row===button)));refresh();});
    main().querySelector('#lwTransformStart').onclick=()=>run(arranged(pool()).slice(0,goal()),{returnPage,title:'문장 바꿔 말하기'});refresh();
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
      if(example)return[{id,kind:'workout',workoutType:'personal',focus:'vocabulary',level:3,sourceWordId:word.id,sourceId:word.id,word:word.word,meaning:word.meaningMissing?'':word.meaning,...example,prompt:'저장한 단어로 빈칸을 완성하세요.',explanation:`${word.word}${!word.meaningMissing&&word.meaning?' · '+word.meaning:''}\n저장한 단어의 실제 예문입니다.`}];
      if(word.meaningMissing||!word.meaning||word.meaning==='뜻 미등록')return[];
      const choices=[word.meaning,...definitions.filter(meaning=>meaning!==word.meaning).slice(0,3)];
      if(choices.length<2)return[{id,kind:'workout',workoutType:'personal',focus:'vocabulary',level:2,sourceWordId:word.id,sourceId:word.id,english:word.word,korean:word.meaning,prompt:'이 뜻에 맞는 내 단어를 영어로 입력하세요.',answer:word.word,explanation:`${word.word} · ${word.meaning}`}];
      return[{id,kind:'workout',workoutType:'personal',focus:'vocabulary',level:2,sourceWordId:word.id,sourceId:word.id,word:word.word,english:word.word,korean:word.meaning,prompt:'이 단어의 뜻을 고르세요.',question:word.word,answer:word.meaning,choices,choiceLanguage:'ko',explanation:`${word.word} · ${word.meaning}`}];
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
  function catalog(){const bank=window.WORKOUT_DATA||{};return[...(bank.transforms||[]).map(item=>asWork(item,'transform')),...(bank.collocations||[]).map(item=>asWork(item,'collocation')),...personalItems(),...dictationItems(),...confusionItems()];}
  function todayItems(limit=3){
    const wanted=Math.max(0,Math.min(30,Number(limit)||0));if(!wanted)return[];
    const now=Date.now(),bank=window.WORKOUT_DATA||{},progress=data().progress,selectedLevel=Number(state().sentenceLevel)||0,totals={};
    for(const row of Object.values(progress))if(row&&['personal','collocation','dictation'].includes(row.kind))totals[row.kind]=(totals[row.kind]||0)+(Number(row.attempts)||0);
    const eligible=items=>items.filter(item=>item.workoutType==='personal'||levelAllowed(item,selectedLevel));
    // Pair frequency includes original mistakes and later failed pair reviews.
    // Do not pass this ordered list through the generic low-attempt sorter.
    const allPairs=eligible(confusionItems(selectedLevel)),duePairs=allPairs.filter(item=>item.due<=now),pairs=duePairs.length?duePairs:allPairs;
    const transforms=eligible((bank.transforms||[]).map(item=>asWork(item,'transform'))).sort((a,b)=>{
      const pa=progress[a.id]||{},pb=progress[b.id]||{},wrongA=Math.max(0,(Number(pa.attempts)||0)-(Number(pa.correct)||0)),wrongB=Math.max(0,(Number(pb.attempts)||0)-(Number(pb.correct)||0));
      return wrongB-wrongA||Number((pa.due||0)>now)-Number((pb.due||0)>now)||Number(Boolean(pb.lastWrong))-Number(Boolean(pa.lastWrong))||(pb.lastWrong?pb.lastAttempt||0:0)-(pa.lastWrong?pa.lastAttempt||0:0)||(pa.due||0)-(pb.due||0)||String(a.id).localeCompare(String(b.id));
    });
    const sourceKey=item=>String(item.sourceId||item.sourceWordId||item.id),sameSource=(a,b)=>sourceKey(a)===sourceKey(b)||normal(a.english)===normal(b.english),out=[],seen=new Set(),seenEnglish=new Set();
    const available=item=>item&&!seen.has(sourceKey(item))&&!seenEnglish.has(normal(item.english));
    const add=item=>{if(out.length>=wanted||!available(item))return false;out.push(item);seen.add(sourceKey(item));seenEnglish.add(normal(item.english));return true;};
    // Reserve one of each requested routine before optional practice can fill a
    // short daily goal. Prefer the highest ranked pair that permits both types.
    const firstPair=wanted>=2&&transforms.length?(pairs.find(pair=>transforms.some(item=>!sameSource(pair,item)))||pairs[0]):pairs[0];
    add(firstPair);add(transforms.find(available));
    const fillers=[{kind:'personal',items:arranged(eligible(personalItems()))},{kind:'collocation',items:arranged(eligible((bank.collocations||[]).map(item=>asWork(item,'collocation'))))},{kind:'dictation',items:arranged(eligible(dictationItems()))}].sort((a,b)=>(totals[a.kind]||0)-(totals[b.kind]||0));
    const groups=[...fillers.map(group=>group.items),pairs,transforms];
    for(let round=0;out.length<wanted&&round<wanted;round++){
      let added=false;for(const pool of groups){if(add(pool.find(available)))added=true;if(out.length>=wanted)break;}if(!added)break;
    }
    return out;
  }
  function dueItems(){
    const snapshot=data(),now=Date.now(),selectedLevel=Number(state().sentenceLevel)||0,regularKinds=new Set(['transform','personal','collocation','dictation']);
    const ids=new Set(),kinds=new Set();for(const [id,row]of Object.entries(snapshot.progress))if(row&&regularKinds.has(row.kind)&&Number(row.attempts)>0&&Number.isFinite(row.due)&&row.due<=now){ids.add(id);kinds.add(row.kind);}
    const hasDuePair=Object.values(snapshot.confusions).some(row=>row&&Number.isFinite(row.due)&&row.due<=now&&Array.isArray(row.contexts));
    // Badges normally need no source-bank work. Even an orphaned pair is checked
    // against its live contexts before a large dictation bank is constructed.
    if(!ids.size&&!hasDuePair)return[];
    const pairs=hasDuePair?confusionItems(selectedLevel).filter(item=>item.due<=now):[],bank=window.WORKOUT_DATA||{},regular=[];
    if(kinds.has('transform'))regular.push(...(bank.transforms||[]).map(item=>asWork(item,'transform')));
    if(kinds.has('collocation'))regular.push(...(bank.collocations||[]).map(item=>asWork(item,'collocation')));
    if(kinds.has('personal'))regular.push(...personalItems());
    if(kinds.has('dictation')){const modes=new Set([...ids].filter(id=>id.startsWith('lw:dictation:')).map(id=>id.endsWith(':full')?'full':'gap'));for(const mode of modes)regular.push(...dictationItems(mode));}
    const eligible=regular.filter(item=>ids.has(item.id)&&(item.workoutType==='personal'||levelAllowed(item,selectedLevel)));
    eligible.sort((a,b)=>{const pa=snapshot.progress[a.id]||{},pb=snapshot.progress[b.id]||{},wrongA=Math.max(0,(pa.attempts||0)-(pa.correct||0)),wrongB=Math.max(0,(pb.attempts||0)-(pb.correct||0));return wrongB-wrongA||Number(Boolean(pb.lastWrong))-Number(Boolean(pa.lastWrong))||(pa.due||0)-(pb.due||0)||(pb.lastWrong?pb.lastAttempt||0:0)-(pa.lastWrong?pa.lastAttempt||0:0)||String(a.id).localeCompare(String(b.id));});
    const seen=new Set(),seenEnglish=new Set();return[...pairs,...eligible].filter(item=>{const key=String(item.sourceId||item.sourceWordId||item.id),english=normal(item.english);if(seen.has(key)||seenEnglish.has(english))return false;seen.add(key);seenEnglish.add(english);return true;});
  }
  function reviewItems(legacy=[]){
    // Preserve each legacy card/typing record. Only additional representations
    // of their source are omitted from this review pass.
    const progress=state().progress||{},original=(Array.isArray(legacy)?legacy:[]).slice().sort((a,b)=>(progress[a.id]?.due||0)-(progress[b.id]?.due||0)),sources=new Set(original.map(item=>String(item.sourceId||item.id))),texts=new Set(original.map(item=>normal(item.english||item.sentence||'')).filter(Boolean));
    const extra=dueItems().filter(item=>!sources.has(String(item.sourceId||item.sourceWordId||item.id))&&!texts.has(normal(item.english)));
    return[...extra,...original];
  }
  function prepare(){ctx().prepare?.();window.MobileUI?.homeMode?.(false);window.MobileUI?.lessonMode?.(false);window.MobileUI?.cardMode?.(false);document.body.classList.add('learning-workouts-mode');}
  function stop(){serial++;activeRun=null;ctx().audioStop?.();window.SentenceWords?.close?.();document.body.classList.remove('learning-workouts-mode');}
  function exit(returnPage=hubReturn){stop();ctx().show?.(returnPage||'home');}
  function settingsUpdate(values){const d=data();d.settings={...d.settings,...values};return persist(d);}
  function openHub(returnPage=ctx().currentPage?.()||'home'){
    stop();hubReturn=returnPage;prepare();const d=data(),personal=personalItems().length,bank=window.WORKOUT_DATA||{};
    main().innerHTML=`<section class="lw-workspace lw-hub"><div class="lw-toolbar"><h1>골라서 연습</h1><button type="button" class="secondary" id="lwBack">닫기</button></div><div class="lw-body"><label class="lw-level">연습 난이도<select id="lwLevel" aria-label="연습 난이도"><option value="0">전체 단계</option>${[1,2,3,4,5].map(n=>`<option value="${n}" ${Number(d.settings.level)===n?'selected':''}>${n}단계</option>`).join('')}</select></label><div class="lw-mode-grid">${[['transform','문장 바꿔 말하기',`${(bank.transforms||[]).length}문제 · 시제와 단복수`],['personal','내 단어 실전',`${personal}단어 · 예문으로 복습`],['dictation','받아쓰기',`${sentenceBank().length}문장 · 음성으로 연습`],['collocation','단어 조합',`${(bank.collocations||[]).length}문제 · 자연스러운 표현`],['weakness','약점별 연습','틀린 문항의 주제로 다시 풀기'],['confusions','헷갈린 표현',`${confusionItems().length}짝 · 실제 제출한 표현 비교`],['news','뉴스 미니 수업','핵심 단어 5개 · 번역 2 · 내용 확인 3']].map(([mode,label,description])=>`<button type="button" class="secondary lw-mode" data-lw-mode="${mode}"><strong>${label}</strong><span>${description}</span></button>`).join('')}</div><fieldset class="lw-dictation-settings"><legend>받아쓰기 방식</legend>${[['gap','일부 빈칸'],['full','문장 전체']].map(([value,label])=>`<button type="button" class="secondary" data-lw-dictation="${value}" aria-pressed="${d.settings.dictationMode===value}">${label}</button>`).join('')}</fieldset></div></section>`;
    main().querySelector('#lwBack').onclick=()=>exit(returnPage);
    main().querySelector('#lwLevel').onchange=event=>{if(!settingsUpdate({level:Number(event.target.value)}))event.target.value=d.settings.level;};
    main().querySelectorAll('[data-lw-dictation]').forEach(button=>button.onclick=()=>{if(settingsUpdate({dictationMode:button.dataset.lwDictation})){main().querySelectorAll('[data-lw-dictation]').forEach(row=>row.setAttribute('aria-pressed',String(row===button)));}});
    main().querySelectorAll('[data-lw-mode]').forEach(button=>button.onclick=()=>{const mode=button.dataset.lwMode;if(mode==='confusions')return openConfusions(returnPage);if(mode==='transform')return openTransforms(returnPage);if(mode==='news'){stop();ctx().show?.('news');return;}if(mode==='weakness')return openWeakness(returnPage);if(mode==='personal')return openPersonal(returnPage);const pool=mode==='dictation'?dictationItems():(mode==='transform'?bank.transforms||[]:bank.collocations||[]).map(item=>asWork(item,mode));run(arranged(filterLevel(pool)).slice(0,goal()),{returnPage,title:TYPE[mode]});});
  }
  function openPersonal(returnPage=ctx().currentPage?.()||'words'){const all=personalItems(),pool=arranged(filterLevel(all));if(!pool.length){empty(all.length?'이 단계에는 연습할 내 단어가 없어요':'연습할 내 단어가 없어요',all.length?'연습 난이도를 전체 단계로 바꾸면 저장한 단어로 연습할 수 있어요.':'예문이 있거나 뜻을 등록한 단어를 저장해 주세요. 단어장 ✎ 버튼에서 뜻과 예문을 수정할 수 있어요.',returnPage);if(all.length){const button=document.createElement('button');button.type='button';button.className='secondary';button.textContent='전체 단계로 연습';button.onclick=()=>{if(settingsUpdate({level:0}))openPersonal(returnPage);};main().querySelector('.lw-actions').prepend(button);}return;}run(pool.slice(0,goal()),{returnPage,title:'내 단어 실전'});}
  function openWeakness(returnPage=ctx().currentPage?.()||'home'){
    stop();hubReturn=returnPage;prepare();const summary=weaknessSummary(),items=filterLevel(catalog());
    main().innerHTML=`<section class="lw-workspace lw-hub"><div class="lw-toolbar"><h1>약점별 연습</h1><button type="button" class="secondary" id="lwBack">닫기</button></div><div class="lw-body"><p class="lw-note">이 기능을 추가한 뒤 푼 문항의 주제로 분류합니다. 입력한 답의 오답 원인을 자동 진단한 결과는 아니에요.</p>${summary.length?`<div class="lw-weakness-list">${summary.map(row=>`<button type="button" class="secondary" data-lw-focus="${row.focus}" ${items.some(item=>focusOf(item)===row.focus)?'':'disabled'}><strong>${row.label}</strong><span>오답 ${row.wrong} / ${row.attempts}회 · 정답률 ${Math.round(row.correct/row.attempts*100)}%</span></button>`).join('')}</div>`:'<p>아직 분류할 학습 기록이 없어요. 먼저 문장 변형이나 받아쓰기를 풀어 보세요.</p>'}<button type="button" class="secondary" id="lwWeakConfusions">헷갈린 표현 ${confusionItems().length}짝</button><h2>주제 골라 풀기</h2><div class="lw-focus-grid">${Object.entries(FOCUS).filter(([focus])=>items.some(item=>focusOf(item)===focus)).map(([focus,label])=>`<button type="button" class="secondary" data-lw-focus="${focus}">${label}</button>`).join('')}</div></div></section>`;
    main().querySelector('#lwBack').onclick=()=>exit(returnPage);main().querySelector('#lwWeakConfusions').onclick=()=>openConfusions(returnPage);main().querySelectorAll('[data-lw-focus]').forEach(button=>button.onclick=()=>run(arranged(items.filter(item=>focusOf(item)===button.dataset.lwFocus)).slice(0,goal()),{returnPage,title:FOCUS[button.dataset.lwFocus]+' 집중 연습'}));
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
    // Keep Safari's keyboard layout stable until the intended button click runs.
    // A successful grade blurs the answer explicitly after its single atomic save.
    const keepAnswerFocus=event=>{
      if(!isCurrent()||event.isPrimary===false||event.button>0||!document.body.classList.contains('keyboard-open'))return;
      const input=document.activeElement,button=event.target?.closest?.('button');
      if(input?.id==='lwAnswer'&&!input.disabled&&root.contains(input)&&button&&!button.disabled&&root.contains(button)&&event.cancelable)event.preventDefault();
    };
    root.addEventListener('pointerdown',keepAnswerFocus,true);
    root.addEventListener('mousedown',keepAnswerFocus,true);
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
      if(!record(item,ok,{daily:true,answer,skipped})){root.querySelector('#lwStatus').textContent='학습 결과를 저장하지 못했어요. 저장 공간을 확인한 뒤 다시 눌러 주세요.';return;}
      answered=true;lastInput=answer;root.querySelector('#lwAnswer')?.blur();root.querySelectorAll('#lwForm button,#lwForm textarea').forEach(control=>control.disabled=true);root.querySelector('#lwStatus').textContent='';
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
  return Object.freeze({openHub,openPersonal,openWeakness,openTransforms,openConfusions,confusionItems,deriveConfusion,todayItems,dueItems,reviewItems,renderItem,run,runNews,stop,record,observeLegacy,correctLegacy,catalog,weaknessSummary,personalItems,dictationItems,accepted,focusOf});
})();
