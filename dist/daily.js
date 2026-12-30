/* Daily is a separate route. It shares the existing word IDs and one backup transaction. */
window.Daily=(()=>{
  'use strict';
  const E=DailyEngine, todayKey=()=>E.dateKey(), stages=['뜻 고르기','영단어 쓰기','빈칸 채우기'];
  const icons={
    audio:'<path d="M11 4 5 9H2v6h3l6 5zM15 8q4 4 0 8M18 5q7 7 0 14"/>',
    prev:'<path d="m15 6-6 6 6 6"/>',next:'<path d="m9 6 6 6-6 6"/>',
    calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 5 3 3 5-5"/>',
    check:'<path d="m5 12 5 5 9-10"/>',wrong:'<path d="m6 6 12 12M18 6 6 18"/>',
    bell:'<path d="M18 10a6 6 0 0 0-12 0c0 5-2 5-2 7h16c0-2-2-2-2-7M10 20q2 2 4 0M12 2v2"/>',
    book:'<path d="M12 6Q8 3 2 5v14q5-2 10 1 5-3 10-1V5q-6-2-10 1v14"/>',
    arrow:'<path d="M4 12h16m-7-7 7 7-7 7"/>'
  };
  const svg=name=>'<svg class="dy-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+icons[name]+'</svg>';
  const dateTitle=k=>Number(k.slice(5,7))+'월 '+Number(k.slice(8))+'일 '+ '일월화수목금토'[new Date(k+'T00:00Z').getUTCDay()]+'요일';
  let bank=null,active='',live=null,clock=null,month='',busy=false,opened=false,questionId=0;
  // Keep old prompts available for saved lessons, but never assign them to new ones.
  const course=new Map(),levels=['생활 영어 · 하','생활 영어 · 중','생활 영어 · 중상','고급'];
  const logs=()=>state.daily||{};
  function getBank(){
    if(bank)return bank;
    const dict=new Map(DICTIONARY.map(row=>[row.word,row]));
    const examples=new Map([...window.EVERYDAY_BANK,...window.TRANSLATION_BANK].map(r=>[r.id,r]));
    bank=new Map();
    for(const rows of [window.DAILY_LEXICON,window.DAILY_ARCHIVE||[]])for(const [word,pos,ipa,ko,example,meaning] of rows){
      const src=dict.get(word);
      if(!src||bank.has(word))continue;
      const pair=meaning?null:examples.get(example);
      const en=pair?pair.english:example,kr=pair?pair.korean:meaning;
      if(!kr||!en||!pos||!ko||!ipa)continue;
      const parts=en.split(new RegExp('\\b'+word+'\\b','i'));
      if(parts.length!==2)continue;
      bank.set(word,{word,pos,ipa,ko,en,kr,parts,id:src.id,level:window.DAILY_LEVELS[word]||0});
      if(rows===window.DAILY_LEXICON)course.set(word,bank.get(word));
    }
    return bank;
  }
  function studyWords(){
    getBank();
    return Array.from(course.values(),r=>{
      const exam=r.level===4;
      return {id:r.id,word:r.word,kind:'word',meaning:r.ko,ipa:r.ipa,
        sentence:r.en,translation:r.kr,track:exam?'exam':'life',
        level:r.level,category:levels[r.level-1]};
    });
  }
  function studiedWords(){
    const studied=new Set();
    for(const row of words())if(state.progress[row.id]?.attempts)studied.add(row.word.toLowerCase());
    return studied;
  }
  function lesson(k){
    const map=getBank(),prior=logs()[k];
    const saved=E.valid(prior);
    if(saved&&prior.tries&&prior.words.every(w=>map.has(w)))return prior;
    const pending=E.resume(logs(),k);
    if(pending&&pending.words.every(w=>map.has(w)))return pending;
    if(saved&&!prior.tries&&prior.curriculum===83){
      const excluded=E.yesterdayWords(logs(),k);
      if(prior.words.every(w=>course.has(w)&&!excluded.has(w)))return prior;
    }
    const next=E.select(course,logs(),studiedWords(),k);
    return next&&saved&&prior.previous?{...next,previous:prior.previous}:next;
  }
  function startNext(){
    if(!opened||busy||roll()||live.stage!==3)return;
    if(logs()[active]!==live&&JSON.stringify(logs()[active])!==JSON.stringify(live)){pageView();return;}
    const next=E.nextRoutine(course,logs(),studiedWords(),active);
    if(!next||!window.WorkoutContext?.commit({...state,daily:{...logs(),[active]:next}}))return;
    pageView();
    window.scrollTo(0,0);
  }
  function homeLabel(){
    const k=todayKey(),s=logs()[k],n=E.routineNumber(logs(),k);
    return n+'회차'+(s?.stage===3?' 완료 ✓':s?.tries||E.resume(logs(),k)?' 이어서':' · 20단어');
  }
  // MobileUI tracks both the height and the pan of the visual viewport.
  // Fit the actual question, including the translation, before the next paint.
  let fitFrame=0;
  function fitTyping(){
    fitFrame=0;
    if(!opened)return;
    const root=main.querySelector('#dy-lesson');
    const focused=root?.querySelector('.dy-form input:focus');
    const typing=Boolean(focused&&(window.matchMedia('(max-width:760px), (pointer:coarse)').matches||
      document.body.classList.contains('keyboard-open')||(window.visualViewport?.height||innerHeight)<=560));
    document.body.classList.toggle('dy-typing',typing);
    if(!root)return;
    delete root.dataset.fit;
    if(!typing)return;
    for(const size of ['compact','tight','small']){
      if(root.scrollHeight<=root.clientHeight)break;
      root.dataset.fit=size;
    }
    root.scrollTop=0;
  }
  function scheduleFit(){
    if(opened&&!fitFrame)fitFrame=requestAnimationFrame(fitTyping);
  }
  window.addEventListener('resize',scheduleFit);
  window.visualViewport?.addEventListener('resize',scheduleFit);
  document.fonts?.ready.then(scheduleFit);
  function stop(){
    clearTimeout(clock);clock=null;busy=false;opened=false;
    cancelAnimationFrame(fitFrame);fitFrame=0;
    document.body.classList.remove('daily-mode','dy-typing');
  }
  function pageView(){
    stop();opened=true;
    document.body.classList.add('daily-mode');
    active=todayKey();live=lesson(active);month=active.slice(0,7);
    main.innerHTML=`<section class="dy" aria-label="데일리 학습">
      <div class="dy-heading"><h1>데일리</h1><span class="dy-date">${dateTitle(active)}</span>
        <button class="dy-mobile-cal" type="button">${svg('calendar')} 도장 달력</button>
      </div>
      <div class="dy-layout"><div id="dy-lesson"></div>
        <div class="dy-side"><section class="dy-calendar" aria-label="도장 달력" id="dy-cal"></section>
        <button type="button" class="dy-book">${svg('book')}<span>이번 루틴 단어장</span><b>20개</b>${svg('next')}</button>
        <button type="button" class="dy-book dy-course">${svg('book')}<span>전체 학습 단어</span><b>${course.size.toLocaleString('ko-KR')}개</b>${svg('next')}</button>
        <button type="button" class="dy-reminder">${svg('bell')} 오전 9시 30분 캘린더 알림</button></div>
      </div>
      <dialog class="dy-dialog" aria-label="데일리 정보"></dialog>
    </section>`;
    main.querySelector('.dy-book').onclick=()=>{if(roll())return;Wordbook.openDaily();};
    main.querySelector('.dy-course').onclick=()=>Wordbook.openDaily('all');
    main.querySelector('.dy-reminder').onclick=reminder;
    main.querySelector('.dy-mobile-cal').onclick=()=>{month=active.slice(0,7);modal('도장 달력','<div id="dy-cal-pop"></div>');calendar(main.querySelector('#dy-cal-pop'));};
    calendar(main.querySelector('#dy-cal'));
    // Even review cannot supply a new set if yesterday covered the entire pool.
    if(!live){
      main.querySelector('.dy-book').remove();
      main.querySelector('#dy-lesson').innerHTML='<div class="dy-card dy-complete"><h2>오늘 출제할 단어가 부족해요</h2><p>어제 푼 단어는 오늘 쉬어요.<br>내일 다음 회차가 열려요.</p></div>';
      return;
    }
    draw();
    // Preserve the daily selection even when other quizzes change vocabulary progress.
    const pin=()=>{
      // Reading yesterday's progress is not an attempt on the new date.
      if(!live||live.carriedTries===live.tries)return;
      if(opened&&logs()[active]!==live)window.WorkoutContext?.commit({...state,daily:{...logs(),[active]:live}});
    };
    if(window.WorkoutContext)pin();
    else document.addEventListener('DOMContentLoaded',pin,{once:true});
  }
  function modal(title,html){
    const box=main.querySelector('.dy-dialog');
    box.innerHTML=`<div class="dy-dialog-head"><h2>${esc(title)}</h2><button type="button" aria-label="닫기">${svg('wrong')}</button></div>${html}`;
    box.querySelector('button').onclick=()=>box.close();
    if(!box.open)box.showModal();
  }
  function reminder(){
    modal('데일리 알림',`<p>매일 오전 9시 30분 일정이에요.<br>한국 시간 기준이에요.</p>
      <p>아래 일정을 기기 캘린더에 추가하세요.<br>캘린더 알림을 켜야 받을 수 있어요.</p>
      <a class="dy-go" href="daily.ics">캘린더에 추가하기 ${svg('calendar')}</a>`);
  }
  function calendar(el){
    if(!el)return;
    const first=new Date(month+'-01T00:00:00Z');
    const y=first.getUTCFullYear(),m=first.getUTCMonth(),days=new Date(Date.UTC(y,m+1,0)).getUTCDate();
    const count=Object.keys(logs()).filter(k=>k.slice(0,7)===month&&E.hasStamp(logs()[k])).length;
    let cells='<span></span>'.repeat(first.getUTCDay());
    for(let i=1;i<=days;i++){
      const k=month+'-'+String(i).padStart(2,'0'),done=E.completed(logs()[k]),s=(done||logs()[k]?.tries)?logs()[k]:null;
      const cls=[done?'stamped':s?'partial':'',k===active?'today':'',k>active?'later':''].join(' ');
      const label=dateTitle(k)+(done?' '+done+'회 완료 · 도장 1개':s?k===active?' 진행 중':' 미완료':'');
      const date=`<span>${i}</span>${done?svg('check'):''}`;
      cells+=s?`<button type="button" class="${cls}" data-log="${k}" aria-label="${label}">${date}</button>`:`<span class="${cls}" aria-label="${label}">${date}</span>`;
    }
    el.innerHTML=`<div class="dy-cal-top"><strong>${y}년 ${m+1}월</strong><button type="button" aria-label="이전 달">${svg('prev')}</button><button type="button" aria-label="다음 달" ${month>=active.slice(0,7)?'disabled':''}>${svg('next')}</button></div>
    <div class="dy-grid">${[...'일월화수목금토'].map(d=>'<b>'+d+'</b>').join('')}${cells}</div>
    <div class="dy-cal-foot"><span>이달의 도장 <b>${count}개</b></span><span>연속 완료 <b>${E.streak(logs(),active)}일</b></span></div>`;
    el.querySelectorAll('.dy-cal-top button').forEach((b,i)=>b.onclick=()=>{
      month=new Date(Date.UTC(y,m+(i?1:-1),1)).toISOString().slice(0,7);calendar(el);
    });
    el.querySelectorAll('[data-log]').forEach(b=>b.onclick=()=>{
      const k=b.dataset.log,s=logs()[k];
      const first=E.routineNumber(logs(),k,0);
      const sets=E.routines(s).filter(set=>k===active||set.tries);
      const summary=sets.map((set,n)=>{
        const unfinished=k!==active&&set.stage!==3;
        const title=(first+n)+'회차';
        const status=set.stage===3?'완료':set.tries?(set.stage+1)+'단계'+(unfinished?'에서 중단':' 진행 중'):'시작 전';
        const attempts=set.tries-(set.carriedTries||0);
        const list=set.words.map((w,i)=>{
          const r=getBank().get(w);
          if(!r)return '';
          const wrong=set.errors.some(a=>a.includes(i));
          return `<li><b lang="en">${esc(w)}</b><span>${esc(r.ko)}</span>${wrong?'<small>오답</small>':''}</li>`;
        }).join('');
        return `<details class="dy-history" ${n===sets.length-1?'open':''}><summary>${title} · ${status} · ${attempts}문항</summary><ul class="dy-list">${list}</ul></details>`;
      }).reverse().join('');
      modal(dateTitle(k),'<p>완료한 루틴 '+E.completed(s)+'회 · '+E.completed(s)*20+'단어'+(E.hasStamp(s)?' · 도장 1개':'')+'</p>'+summary);
    });
  }
  function stepper(){
    return '<ol class="dy-steps">'+stages.map((label,i)=>`<li class="${i===live.stage?'now':i<live.stage?'past':''}" ${i===live.stage?'aria-current="step"':''}><i>${i<live.stage?svg('check'):i+1}</i>${label}</li>`).join('')+'</ol>';
  }
  function finish(){
    const missed=new Set(live.errors.flat()).size,done=E.completed(live);
    return `<div class="dy-complete"><div class="dy-seal">${svg('check')}<b>완료</b></div><h2>${E.routineNumber(logs(),active)}회차를 마쳤어요</h2>
      <p>오늘 총 ${done*20}단어 · 도장 1개</p>
      <div class="dy-results">${stages.map((name,i)=>`<div><span>${name}</span><b>${20-live.errors[i].length} / 20</b></div>`).join('')}</div>
      <p>첫 시도 정답 수예요.<br>${missed?'틀린 '+missed+'개도 모두 다시 맞혔어요.':'세 단계 모두 한 번에 맞혔어요.'}</p>
      <button class="dy-go" type="button" id="dy-next">다음 20단어 시작 ${svg('arrow')}</button>
      <button class="dy-review-link" type="button" id="dy-review">이번 루틴 단어장 보기</button></div>`;
  }
  function draw(focus=false){
    if(!opened)return;
    const root=main.querySelector('#dy-lesson');
    if(!root)return;
    const s=live,id=++questionId;
    if(s.stage===3){
      root.innerHTML=stepper()+'<div class="dy-card">'+finish()+'</div>';
      scheduleFit();
      root.querySelector('#dy-next').onclick=startNext;
      root.querySelector('#dy-review').onclick=()=>Wordbook.openDaily();
      calendar(main.querySelector('#dy-cal'));
      if(focus)window.scrollTo(0,0);
      return;
    }
    const row=bank.get(s.words[s.order[s.pos]]),step=s.stage;
    const instruction=['단어의 뜻을 고르세요','뜻에 맞는 영단어를 쓰세요','빈칸에 들어갈 단어를 쓰세요'][step];
    const pos='<span class="dy-pos">'+esc(row.pos)+'</span>';
    const prompt=[
      `<div class="dy-word"><span lang="en">${esc(row.word)}</span><button class="dy-sound" type="button" aria-label="발음 듣기">${svg('audio')}</button></div><div class="dy-ipa">${pos}<span lang="en">/${esc(row.ipa)}/</span></div>`,
      `<div class="dy-meaning">${esc(row.ko)}</div>${pos}`,
      `<div class="dy-sentence" lang="en">${esc(row.parts[0])}<span class="dy-gap" aria-label="빈칸"></span>${esc(row.parts[1])}</div><p class="dy-kr">${esc(row.kr)}</p>`
    ][step];
    const opts=step===0?E.options(s,bank,active):[];
    const interaction=step===0?
      '<div class="dy-choices">'+opts.map((v,i)=>`<button type="button" data-index="${i}"><i>${i+1}</i><span>${esc(v)}</span></button>`).join('')+'</div>':
      `<form class="dy-form"><input type="text" aria-label="영단어 입력" placeholder="영단어 입력" lang="en" inputmode="text" enterkeyhint="done" autocomplete="off" autocorrect="off" autocapitalize="off" maxlength="70" spellcheck="false"><button type="submit" class="dy-go" disabled>정답 확인 ${svg('arrow')}</button></form>`;
    const round=E.routineNumber(logs(),active)+'회차 · '+(s.round?'오답 '+s.round+'차':s.repeats?'복습 '+s.repeats+'개':'20단어');
    const card=stepper()+`<section class="dy-card" data-stage="${step}">
      <div class="dy-counter"><span>${round}</span><div role="progressbar" aria-label="이번 회차" aria-valuemin="0" aria-valuenow="${s.pos}" aria-valuemax="${s.order.length}"><i style="width:${s.pos/s.order.length*100}%"></i></div><strong>${s.pos+1} <span>/ ${s.order.length}</span></strong>
        ${step?'<button class="dy-dismiss" type="button" aria-label="키보드 닫기">'+svg('next')+'</button>':''}</div>
      <div class="dy-prompt" aria-live="polite"><h2>${instruction}</h2>${prompt}</div>
      ${interaction}
      <div class="dy-feedback" role="status"><button type="button" class="dy-skip">모르겠어요</button></div></section>`;
    // Keep the active input attached across typed questions on mobile.
    if(step&&root.querySelector('input')&&document.activeElement===root.querySelector('input')){
      const next=document.createElement('template');
      next.innerHTML=card;
      for(const name of ['.dy-steps','.dy-counter','.dy-prompt','.dy-feedback']){
        root.querySelector(name).replaceWith(next.content.querySelector(name));
      }
      root.querySelector('.dy-card').dataset.stage=String(step);
    }else root.innerHTML=card;
    const sound=root.querySelector('.dy-sound');
    if(sound)sound.onclick=()=>speak(row.word);
    const input=root.querySelector('input'),form=root.querySelector('form');
    if(form){
      const go=form.querySelector('button');
      input.value='';input.classList.remove('right','wrong');go.disabled=true;
      input.onbeforeinput=e=>{if(busy)e.preventDefault();};
      input.oninput=()=>go.disabled=busy||!input.value.trim();
      input.onkeydown=e=>{
        if(e.key==='Escape'&&!e.isComposing)input.blur();
        if(e.key==='Enter'&&(e.isComposing||e.keyCode===229||e.repeat))e.preventDefault();
      };
      form.onsubmit=e=>{e.preventDefault();if(input.value.trim())answer(input.value);};
      const dismiss=root.querySelector('.dy-dismiss');
      dismiss.onpointerdown=root.querySelector('.dy-skip').onpointerdown=go.onpointerdown=e=>{if(document.activeElement===input)e.preventDefault();};
      dismiss.onclick=()=>input.blur();
      input.onfocus=input.onblur=scheduleFit;
      if(focus&&document.activeElement!==input)input.focus({preventScroll:true});
      scheduleFit();
    }
    const buttons=root.querySelectorAll('[data-index]');
    buttons.forEach(b=>b.onclick=()=>answer(opts[Number(b.dataset.index)]));
    root.querySelector('.dy-skip').onclick=()=>answer('');
    function answer(value){
      if(!opened||busy||id!==questionId||roll())return;
      busy=true;
      const ok=E.check(value,row,step);
      const next=E.record(state,live,row,ok,active,Date.now());
      if(!window.WorkoutContext?.commit(next)){busy=false;return;}
      live=next.daily[active];
      buttons.forEach(b=>{
        b.disabled=true;
        const v=opts[Number(b.dataset.index)];
        if(v===row.ko)b.classList.add('right');
        else if(value===v)b.classList.add('wrong');
      });
      if(input){input.classList.add(ok?'right':'wrong');form.querySelector('button').disabled=true;}
      const feedback=root.querySelector('.dy-feedback');
      feedback.classList.add(ok?'right':'wrong');
      const transition=live.stage!==step||live.round!==s.round;
      const status=transition?(live.stage===3?'이번 루틴 완료':live.stage!==step?'다음은 '+stages[live.stage]:'오답 '+live.order.length+'개 다시 풀기'):'';
      feedback.innerHTML=svg(ok?'check':'wrong')+'<span>'+(ok?'정답이에요':esc(row.word)+' · '+esc(row.ko))+(status?'<small>'+esc(status)+'</small>':'')+'</span>';
      if(input)scheduleFit();
      if(live.stage===3||live.tries===(live.carriedTries||0)+1)calendar(main.querySelector('#dy-cal'));
      clock=setTimeout(()=>{busy=false;if(!roll())draw(step>0||live.stage===1);},ok?(transition?1100:550):(transition?2100:1650));
    }
  }
  function roll(){
    if(!opened)return false;
    if(!main.querySelector('#dy-lesson')){stop();return true;}
    const k=todayKey();
    if(k!==active){
      const pending=E.resume(logs(),k);
      if(!pending||!live||pending.tries!==live.tries||pending.stage!==live.stage||
         pending.pos!==live.pos||pending.words.join()!==live.words.join()||pending.order.join()!==live.order.join()){
        pageView();return true;
      }
      // Keep the focused input and any answer submitted right across midnight.
      live=pending;active=k;month=k.slice(0,7);
      main.querySelector('.dy-date').textContent=dateTitle(k);
      calendar(main.querySelector('#dy-cal'));
      calendar(main.querySelector('#dy-cal-pop'));
    }
    return false;
  }
  document.addEventListener('keydown',e=>{
    if(!opened||busy||e.repeat||e.altKey||e.ctrlKey||e.metaKey||e.isComposing||live?.stage!==0||e.target.closest?.('input,textarea,select,[contenteditable]')||document.querySelector('dialog[open]'))return;
    if(/^[1-4]$/.test(e.key)){e.preventDefault();main.querySelector('#dy-lesson [data-index="'+(Number(e.key)-1)+'"]')?.click();}
  });
  function tick(){
    if(document.hidden)return;
    if(opened)roll();
    const node=document.querySelector('#dy-home-label');
    if(node)node.textContent=homeLabel();
  }
  setInterval(tick,15000);
  document.addEventListener('visibilitychange',tick);
  window.addEventListener('pageshow',tick);
  window.addEventListener('storage',event=>{
    if(event.key!==key||!event.newValue)return;
    try{
      const saved=JSON.parse(event.newValue);
      if(!saved||!saved.history||!saved.progress||!Array.isArray(saved.custom))return;
      const changed=opened&&JSON.stringify(saved.daily?.[active])!==JSON.stringify(logs()[active]);
      state=saved;
      if(changed)pageView();
      else tick();
    }catch{}
  });
  return {page:pageView,stop,homeLabel,todayKey,
    studyWords,
    wordSet:()=>new Set((opened&&active===todayKey()?live:lesson(todayKey()))?.words),
    row:w=>getBank().get(w.toLowerCase())};
})();
