/* One persistent transport for prerecorded sentences and native device speech. */
(() => {
  'use strict';
  if(window.MenuAudio)return;
  const titles={home:'전체 문장',words:'단어장',everyday:'생활영어',translation:'번역 연습',lab:'문법·패턴',news:'뉴스 전체',pronunciation:'발음 연습',review:'복습',stats:'전체 문장',settings:'전체 문장'};
  let page='',sourcePage='',queueTitle='',rows=[],index=0,phase='idle',engine='',message='',panelOpen=false,repeatAll=false,run=0,ownCall=0,nextTimer=null,utterance=null,ownedQueue=null,segmentStart=0,segmentEnd=0,pendingAdvance=false,charIndex=0,snapshot=null,savedPrefs=null,returnFocus=null,apiRef=null,unsubscribe=null,barResize=null,observer=null,autoOwned=false,completed=false,lastHeight=-1;
  const listeners=new Set(),wrapped=new WeakSet();
  let following=false,followStamp='',followSurface=null,lifecycleSuspended=false,lifecycleTtsPaused=false,reconciling=false;
  let ownedNewsQueue=null,newsUnsubscribe=null;
  let checkpointReady=false,checkpointRestoring=false,encodedRows=null,encodedQueue=null,lastSavedRows=null,lastCheckpointStamp='',lastCheckpointAt=0,resumeCursor=null;
  function followCurrent(force=false){
    if(following||window.MobileUI?.isCardMoving?.()||!(['loading','playing','paused'].includes(phase)||force&&phase==='error')||document.body.classList.contains('lesson-mode'))return;
    const adapters={everyday:[window.Everyday,'.everyday-browser'],translation:[window.TranslationLibrary,'.translation-browser'],words:[window.Wordbook,'.wb-workspace'],lab:[window.LabAudio,'.wg-lab']},entry=adapters[page],item=rows[currentIndex()];
    if(!entry||!item||typeof entry[0]?.followAudio!=='function')return;
    const id=rawId(item),sourceMatches=sourcePage===page||item.audioOwnerPage===page||(page==='everyday'&&/^everyday-\d{4}$/.test(id))||(page==='translation'&&/^tr\d{4}$/.test(id)),surface=document.querySelector(entry[1]);
    if(!sourceMatches||!surface)return;
    const stamp=[page,sourcePage,phase,item.audioOwnerId||'',id,item.english].join('\u001f');
    if(!force&&stamp===followStamp&&surface===followSurface)return;
    following=true;
    try{if(entry[0].followAudio(item,{queue:rows,sourcePage,phase,index:currentIndex()})!==false){followStamp=stamp;followSurface=document.querySelector(entry[1])||surface;}}
    catch(error){followStamp=stamp;followSurface=surface;console.warn('Could not match the playing sentence to its card.',error);}
    finally{following=false;}
  }
  const inside=fn=>{ownCall++;try{return fn();}finally{ownCall--;}};
  const rawId=item=>String(item?.sourceId||item?.id||'').replace(/^(?:ec|et)(?=\d{4}$)/,'everyday-').replace(/^tt(?=\d{4}$)/,'tr');
  function normalise(items){const result=[],seen=new Set();for(const item of Array.isArray(items)?items:[]){const values=item?.english?[item]:item?.word?[{...item,english:item.word,tts:true},...(item.sentence&&item.sentence!==item.word?[{...item,id:item.id+':example',english:item.sentence,tts:true}]:[])]:[];for(const value of values){const text=String(value.english||'').trim(),lang=value.lang||'en-US';if(!text||(!/^ko\b/i.test(lang)&&(!/[a-z]/i.test(text)||/[가-힣]/.test(text))))continue;const id=rawId(value),news=/^news:/.test(id),recorded=!value.tts&&/^(?:tr\d{4}|everyday-\d{4})$/.test(id),key=(recorded?id:lang+'|'+(value.audioOwnerPage||'')+'|'+(value.audioOwnerId||''))+'|'+text.toLowerCase().replace(/\s+/g,' ');if(seen.has(key))continue;seen.add(key);result.push({...value,english:text,lang,...(recorded?{sourceId:id}:{}),menuAudioKind:news?'news':recorded?'recorded':'tts'});}}return result;}
  function items(forPage=page){let selected=[];try{if(['home','stats','settings'].includes(forPage))selected=[...(window.EVERYDAY_BANK||[]),...(window.TRANSLATION_BANK||[])];else if(forPage==='words')selected=window.Wordbook?.audioItems?.()||[];else if(forPage==='everyday')selected=window.Everyday?.filtered?.()||[];else if(forPage==='translation')selected=window.TranslationLibrary?.items?.()||[];else if(forPage==='lab')selected=window.LabAudio?.items?.()||[];else if(forPage==='news')selected=window.News?.audioItems?.()||[];else if(forPage==='pronunciation')selected=window.Pronunciation?.audioItems?.()||[];else if(forPage==='review')selected=typeof due==='function'?due():[];}catch{}return normalise(selected);}
  function currentIndex(){if(engine==='news'&&ownedNewsQueue)applyNews(window.NewsAudio?.getState?.());return Math.max(0,Math.min(index-(pendingAdvance?1:0),rows.length-1));}
  function canStep(delta){return rows.length>1&&(repeatAll||(delta<0?currentIndex()>0:currentIndex()<rows.length-1));}
  function state(){const at=currentIndex();return{page,sourcePage,title:queueTitle,index:at,count:rows.length,queue:rows,item:rows[at]||null,phase,active:['loading','playing','paused'].includes(phase),playing:phase==='playing',paused:phase==='paused',engine,repeatAll,message,panelOpen,autoOwned,completed,currentTime:['recorded','news'].includes(engine)?snapshot?.currentTime||0:0,elapsed:['recorded','news'].includes(engine)?snapshot?.elapsed||0:0,duration:['recorded','news'].includes(engine)?snapshot?.duration||0:0,charIndex};}
  function clearNext(){if(nextTimer!==null)clearTimeout(nextTimer);nextTimer=null;}
  function remember(){const api=window.TranslationAudio;if(!savedPrefs&&api)savedPrefs={repeat:api.repeat,random:api.random,loopQueue:api.loopQueue};}
  function restore(){if(savedPrefs&&window.TranslationAudio){Object.assign(window.TranslationAudio,savedPrefs);savedPrefs=null;}}
  function cancelEngines(){window.StudyPlayback?.release('menu');resumeCursor=null;lifecycleSuspended=false;lifecycleTtsPaused=false;++run;clearNext();ownedQueue=null;ownedNewsQueue=null;utterance=null;pendingAdvance=false;inside(()=>{window.NewsAudio?.stop();window.TranslationAudio?.stop();if('speechSynthesis'in window){speechSynthesis.cancel();if(speechSynthesis.paused&&typeof speechSynthesis.resume==='function')speechSynthesis.resume();}});snapshot=null;charIndex=0;engine='';}
  function busy(){if(window.Pronunciation?.isBusy?.()){message='녹음·평가를 마친 뒤 재생해 주세요.';render();return true;}const own=document.querySelector('#pronRecording');if(own&&!own.paused)own.pause();return false;}
  function ensureLauncher(){const main=document.querySelector('#main');if(!main?.querySelector||main.querySelector('[data-menu-audio-open]')||document.body.classList.contains('lesson-mode'))return;const host=main.querySelector('.home-heading')||main.querySelector('.title-row');if(!host)return;const button=document.createElement('button');button.type='button';button.className='focus-audio-launch secondary';button.setAttribute('data-menu-audio-open','');button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-controls','menuAudioBar');button.textContent='듣기';button.onclick=()=>openPanel();host.append(button);}
  function layout(){const bar=document.querySelector('#menuAudioBar'),height=panelOpen&&bar&&!bar.hidden?Math.ceil(bar.getBoundingClientRect().height)+12:0;if(height===lastHeight)return;lastHeight=height;document.documentElement.style.setProperty('--persistent-audio-height',height+'px');document.body.classList.toggle('has-audio-player',Boolean(height));window.MobileUI?.fitLesson?.();}
  function mount(){let bar=document.querySelector('#menuAudioBar');if(!bar){bar=document.createElement('div');bar.id='menuAudioBar';bar.className='menu-audio-bar';document.body.append(bar);}const modal=panelOpen?Array.from(document.querySelectorAll('dialog[open]')).at(-1):null,host=modal||document.querySelector('.main-wrap')||document.body;if(bar.parentElement!==host)host.append(bar);
    if(!bar.querySelector('#menuAudioToggle')){bar.innerHTML='<div class="menu-audio-top"><div class="menu-audio-copy"><span id="menuAudioStatus" class="menu-audio-status" role="status"></span><p id="menuAudioCurrent" lang="en"></p></div><button type="button" id="menuAudioClose" aria-label="음성 플레이어 닫기">닫기</button></div><div class="menu-audio-timeline"><progress id="menuAudioProgress" max="1" value="0" aria-label="문장 재생 진행"></progress><span id="menuAudioTime"></span></div><div class="menu-audio-navigation" role="group" aria-label="문장 이동"><button type="button" id="menuAudioPrevious" aria-label="이전 문장 재생">‹ 이전 문장</button><button type="button" id="menuAudioNext" aria-label="다음 문장 재생">다음 문장 ›</button></div><div class="menu-audio-controls"><button type="button" id="menuAudioToggle" class="menu-audio-play">재생</button><button type="button" id="menuAudioStop" class="menu-audio-stop">정지</button><label class="menu-audio-repeat"><input type="checkbox" id="menuAudioRepeat">반복</label></div><span id="menuAudioMessage" class="sentence-sr-only" role="status"></span>';
      bar.setAttribute('role','dialog');bar.setAttribute('aria-modal','false');bar.setAttribute('aria-label','공용 음성 플레이어');bar.querySelector('#menuAudioClose').onclick=()=>closePanel();bar.querySelector('#menuAudioPrevious').onclick=()=>step(-1);bar.querySelector('#menuAudioNext').onclick=()=>step(1);bar.querySelector('#menuAudioToggle').onclick=()=>['playing','loading'].includes(phase)?pause():play();bar.querySelector('#menuAudioStop').onclick=()=>stop();bar.querySelector('#menuAudioRepeat').onchange=e=>{repeatAll=Boolean(e.target.checked);if(engine==='news')window.NewsAudio?.setRepeat(repeatAll);render();};if(window.ResizeObserver){barResize=new ResizeObserver(layout);barResize.observe(bar);}}
    if(bar.hidden===panelOpen)bar.hidden=!panelOpen;return bar;
  }
  const clock=value=>{const v=Math.max(0,Math.floor(value||0));return Math.floor(v/60)+':'+String(v%60).padStart(2,'0');};
  function render(){const bar=mount(),at=currentIndex(),item=rows[at],status=bar.querySelector('#menuAudioStatus'),current=bar.querySelector('#menuAudioCurrent'),toggle=bar.querySelector('#menuAudioToggle'),close=bar.querySelector('#menuAudioClose');
    const states={idle:'재생 준비',stopped:'정지됨',loading:'음성 준비 중',playing:'재생 중',paused:'일시정지',error:'재생 확인 필요'},text=(queueTitle||titles[page]||'음성')+' · '+(rows.length?`${at+1}/${rows.length} · `:'')+(message||states[phase]);if(status.textContent!==text)status.textContent=text;if(current.textContent!==(item?.english||'재생할 문장이 없어요.'))current.textContent=item?.english||'재생할 문장이 없어요.';current.lang=/^ko\b/i.test(item?.lang||'')?'ko':'en';
    toggle.textContent=['playing','loading'].includes(phase)?'일시정지':phase==='paused'?(resumeCursor?.kind==='tts'?'문장 다시 듣기':'이어 듣기'):'재생';toggle.setAttribute('aria-label',toggle.textContent==='재생'?'처음부터 재생':toggle.textContent);toggle.disabled=!rows.length;bar.querySelector('#menuAudioStop').disabled=!rows.length||['idle','stopped'].includes(phase);bar.querySelector('#menuAudioRepeat').checked=repeatAll;bar.querySelector('#menuAudioPrevious').disabled=!canStep(-1);bar.querySelector('#menuAudioNext').disabled=!canStep(1);
    close.disabled=!['idle','stopped'].includes(phase);close.title=close.disabled?'정지한 뒤 닫을 수 있어요.':'플레이어 닫기';bar.dataset.phase=phase;const progress=bar.querySelector('#menuAudioProgress'),time=bar.querySelector('#menuAudioTime');progress.value=['recorded','news'].includes(engine)&&snapshot?.duration?Math.min(1,Math.max(0,snapshot.elapsed/snapshot.duration)):item&&charIndex?Math.min(1,charIndex/item.english.length):0;time.textContent=['recorded','news'].includes(engine)&&snapshot?.duration?clock(snapshot.elapsed)+' / '+clock(snapshot.duration):engine==='tts'?'기기 음성':'';bar.querySelector('#menuAudioMessage').textContent=message;document.body.classList.toggle('menu-audio-playing',['loading','playing'].includes(phase));document.body.classList.toggle('menu-audio-paused',phase==='paused');layout();followCurrent();const value=state();checkpoint();for(const listener of [...listeners])try{listener(value);}catch{}
  }
  function openPanel(){returnFocus=document.activeElement;attach();const selected=items(),signature=value=>value.map(v=>v.menuAudioKind+'|'+(v.sourceId||v.id||'')+'|'+v.english).join('\n');if(!rows.length||sourcePage!==page||signature(selected)!==signature(rows)){cancelEngines();restore();rows=selected;index=0;sourcePage=page;queueTitle=titles[page]||'전체 문장';phase='stopped';autoOwned=false;completed=false;repeatAll=true;message=rows.length?'':'재생할 문장이 없어요.';}panelOpen=true;render();return true;}

  function closePanel(restoreFocus=true){if(!['idle','stopped'].includes(phase))return false;panelOpen=false;rows=[];index=0;phase='idle';message='';queueTitle='';sourcePage='';autoOwned=false;completed=false;render();if(restoreFocus&&returnFocus?.isConnected)returnFocus.focus?.({preventScroll:true});returnFocus=null;window.AppUpdates?.applyIfReady?.();return true;}
  function stop(note='',keepPanel=true){cancelEngines();restore();index=0;completed=false;phase=rows.length?'stopped':'idle';message=typeof note==='string'?note:'';render();return true;}
  function fail(text){const at=currentIndex();cancelEngines();restore();index=at;phase='error';message=text;panelOpen=true;render();}
  function complete(){cancelEngines();restore();index=0;completed=true;phase='stopped';message='재생을 마쳤어요.';render();}
  function schedule(token){clearNext();nextTimer=setTimeout(()=>{nextTimer=null;if(token===run&&phase!=='paused'&&['playing','loading'].includes(phase))next(token);},40);}
  function next(token){if(token!==run||!['playing','loading'].includes(phase))return;if(index>=rows.length){if(repeatAll&&rows.length)index=0;else{complete();return;}}const item=rows[index];charIndex=0;pendingAdvance=false;
    if(item.menuAudioKind==='news'){startNews(index);return;}
    if(item.menuAudioKind==='recorded'){window.StudyPlayback?.release('menu');const api=window.TranslationAudio;if(!api?.subscribe){fail('문장 음성을 불러오지 못했어요. 다시 재생해 주세요.');return;}segmentStart=index;segmentEnd=index+1;while(segmentEnd<rows.length&&rows[segmentEnd].menuAudioKind==='recorded')segmentEnd++;engine='recorded';phase='loading';message='';remember();inside(()=>{if('speechSynthesis'in window){speechSynthesis.cancel();if(speechSynthesis.paused)speechSynthesis.resume();}api.repeat=false;api.random=false;api.loopQueue=false;const offset=resumeCursor?.kind==='recorded'&&resumeCursor.index===index?resumeCursor.elapsed:0;api.start(rows.slice(segmentStart,segmentEnd),0,false,{elapsed:offset});});ownedQueue=api.queue;const value=api.getState?.()||api.currentSnapshot?.();if(value)onAudio(value);else render();return;}
    if(!('speechSynthesis'in window)||typeof window.SpeechSynthesisUtterance!=='function'){fail('기기 음성을 시작할 수 없어요. Safari나 Chrome에서 다시 재생해 주세요.');return;}engine='tts';resumeCursor=null;phase='loading';message='';ownedQueue=null;snapshot=null;inside(()=>window.TranslationAudio?.stop());const u=new SpeechSynthesisUtterance(item.english);utterance=u;u.lang=item.lang||'en-US';u.rate=item.rate||.92;const voices=speechSynthesis.getVoices?.()||[];u.voice=voices.find(v=>v.lang.toLowerCase()===u.lang.toLowerCase()&&/^en/i.test(u.lang)&&/Alex|Aaron|David|Guy|Tom|Matthew/i.test(v.name))||voices.find(v=>v.lang.toLowerCase()===u.lang.toLowerCase())||voices.find(v=>v.lang.toLowerCase().startsWith(u.lang.slice(0,2).toLowerCase()))||null;
    const valid=()=>token===run&&utterance===u;u.onstart=()=>{if(!valid())return;if(phase==='paused')inside(()=>speechSynthesis.pause());else{phase='playing';render();}};u.onboundary=e=>{if(!valid())return;charIndex=Math.min(item.english.length,Math.max(charIndex,e.charIndex||0));render();};u.onpause=()=>{if(valid()&&speechSynthesis.paused&&['playing','loading'].includes(phase)){phase='paused';render();}};u.onresume=()=>{
      if(!valid())return;
      // A native interruption can resume speech after our foreground check.
      // Keep the user's paused state authoritative until an explicit Play.
      if(document.hidden&&['playing','loading'].includes(phase)){suspendForLifecycle();return;}
      if(phase==='paused'){
        if(!speechSynthesis.paused)try{if(typeof speechSynthesis.pause!=='function')throw Error('pause');inside(()=>speechSynthesis.pause());}catch{fail('기기 음성을 일시정지하지 못했어요. 정지 후 다시 재생해 주세요.');}
        return;
      }
      if(!speechSynthesis.paused&&phase==='playing')render();
    };u.onend=()=>{if(!valid())return;if(lifecycleTtsPaused&&phase==='paused'){fail('기기 음성이 종료됐어요. 재생을 누르면 이 문장을 처음부터 읽어요.');return;}utterance=null;charIndex=item.english.length;index++;pendingAdvance=true;if(phase==='paused')render();else schedule(token);};u.onerror=e=>{if(valid())fail(lifecycleTtsPaused&&phase==='paused'?'기기 음성이 종료됐어요. 재생을 누르면 이 문장을 처음부터 읽어요.':e.error==='not-allowed'?'재생을 한 번 더 눌러 기기 음성을 시작해 주세요.':'기기 음성이 중단됐어요. 정지 후 다시 재생해 주세요.');};
    try{inside(()=>{speechSynthesis.cancel();if(speechSynthesis.paused)speechSynthesis.resume();window.StudyPlayback?.begin('menu',true);speechSynthesis.speak(u);});render();}catch{fail('기기 음성을 시작하지 못했어요. 다시 재생해 주세요.');}
  }
  function start(values,at=0,options={}){if(options.auto&&rows.length&&panelOpen&&!(autoOwned&&completed&&phase==='stopped'))return false;if(busy())return false;attach();attachNews();const selected=normalise(values);if(!selected.length)return false;cancelEngines();restore();rows=options.random?selected.map(v=>({v,n:Math.random()})).sort((a,b)=>a.n-b.n).map(x=>x.v):selected;index=Math.max(0,Math.min(Number(at)||0,rows.length-1));autoOwned=Boolean(options.auto);completed=false;sourcePage=page;queueTitle=options.title||titles[page]||'문장';repeatAll=Boolean(options.repeatAll??(!options.single&&options.loopQueue));panelOpen=true;returnFocus=document.activeElement;phase='loading';message='';remember();next(run);return true;}
  function speak(text,options={}){return start([{id:'tts-single',english:String(text||''),tts:true,lang:options.lang||'en-US',rate:options.rate||.85}],0,{single:true,auto:options.auto,title:options.title||(/^ko/i.test(options.lang||'')?'한국어 문장':'문장 듣기')});}
  function play(){if(busy())return false;if(phase==='paused'&&engine==='tts'&&utterance&&!speechSynthesis.speaking&&!speechSynthesis.pending){fail('기기 음성이 종료됐어요. 재생을 누르면 이 문장을 처음부터 읽어요.');return false;}lifecycleSuspended=false;lifecycleTtsPaused=false;attach();if(!rows.length)openPanel();if(!rows.length)return false;panelOpen=true;message='';if(phase==='paused'){phase='loading';if(engine==='news'&&ownedNewsQueue){window.NewsAudio.resume();return true;}if(pendingAdvance){pendingAdvance=false;next(run);}else if(engine==='recorded'&&ownedQueue){inside(()=>window.TranslationAudio.resume());render();}else if(engine==='tts'&&utterance){try{if(typeof speechSynthesis.resume!=='function')throw Error('resume');phase='playing';window.StudyPlayback?.begin('menu',true);inside(()=>speechSynthesis.resume());render();}catch{fail('기기 음성 이어 듣기를 시작하지 못했어요. 정지 후 다시 재생해 주세요.');}}else next(run);return true;}if(['playing','loading'].includes(phase))return true;const at=phase==='error'?index:0;cancelEngines();index=at;phase='loading';remember();next(run);return true;}
  function pause(){if(!['playing','loading'].includes(phase))return false;phase='paused';message='';clearNext();window.StudyPlayback?.release('menu');if(engine==='news'&&ownedNewsQueue){window.NewsAudio.pause();return true;}if(engine==='recorded'&&ownedQueue)inside(()=>window.TranslationAudio.pause());else if(engine==='tts'&&utterance)try{if(typeof speechSynthesis.pause!=='function')throw Error('pause');inside(()=>speechSynthesis.pause());}catch{fail('이 기기 음성을 일시정지하지 못했어요. 정지 후 다시 재생해 주세요.');return false;}render();return true;}
  function step(delta){if(engine==='news'&&ownedNewsQueue){window.NewsAudio.reconcile();return window.NewsAudio.step(delta);}const direction=Math.sign(Number(delta)||0);if(!direction||!canStep(direction)||busy())return false;const at=(currentIndex()+direction+rows.length)%rows.length;const wasFollowing=following;following=true;try{window.MobileUI?.cancelMotion?.();}finally{following=wasFollowing;}cancelEngines();index=at;phase='loading';panelOpen=true;message='';completed=false;autoOwned=false;remember();next(run);return true;}
  function navigateCard(item,options={}){
    const previousFollowing=following;let committed=false,changed=false;
    const commit=()=>{if(!committed){committed=true;return options.commit?.();}};
    following=true;
    try{
      if(previousFollowing||document.body.classList.contains('lesson-mode')||!['loading','playing','paused'].includes(phase)||busy()){commit();return false;}
      const target=normalise([item])[0];if(!target){commit();return false;}
      const text=value=>String(value.english||'').trim().toLowerCase().replace(/\s+/g,' ');
      const matches=value=>target.audioOwnerPage&&target.audioOwnerId?value.audioOwnerPage===target.audioOwnerPage&&value.audioOwnerId===target.audioOwnerId&&text(value)===text(target):target.menuAudioKind==='recorded'?value.menuAudioKind==='recorded'&&rawId(value)===rawId(target):value.menuAudioKind===target.menuAudioKind&&value.lang===target.lang&&text(value)===text(target);
      let selected=rows,at=selected.findIndex(matches);
      if(at<0){selected=normalise(typeof options.queue==='function'?options.queue():options.queue);at=selected.findIndex(matches);if(at<0){selected.push(target);at=selected.length-1;}}
      const paused=phase==='paused',replace=selected!==rows;
      attach();cancelEngines();
      if(replace){restore();rows=selected;sourcePage=page;queueTitle=titles[page]||'문장 듣기';}
      index=at;phase=paused?'paused':'loading';panelOpen=true;message='';autoOwned=false;completed=false;
      commit();changed=true;
      if(paused)render();else{remember();next(run);}
      return true;
    }finally{following=previousFollowing;if(changed&&!following)followCurrent();}
  }
  function attachNews(){if(!newsUnsubscribe&&window.NewsAudio?.subscribe)newsUnsubscribe=window.NewsAudio.subscribe(onNews);}
  function applyNews(value){
    if(!value||!ownedNewsQueue||value.queue!==ownedNewsQueue)return false;
    index=Math.max(0,Math.min(value.index,rows.length-1));snapshot=value;phase=value.phase;message=value.message||'';pendingAdvance=false;return true;
  }
  function onNews(value){if(!applyNews(value))return;if(value.ended&&value.phase==='stopped'){complete();return;}render();}
  function startNews(at,options={}){
    attachNews();const api=window.NewsAudio;
    if(!api?.available?.()){engine='news';phase='error';message='뉴스 음원을 준비하고 있어요. 잠시 후 재생을 다시 눌러 주세요.';api?.load?.().then(()=>{if(engine==='news'&&phase==='error'){message='뉴스 음원이 준비됐어요. 재생을 눌러 주세요.';render();}}).catch(()=>{});render();return false;}
    if(!rows.every(row=>row.menuAudioKind==='news')){fail('뉴스 재생 목록을 다시 선택해 주세요.');return false;}
    inside(()=>{window.TranslationAudio?.stop();if('speechSynthesis'in window)speechSynthesis.cancel();});
    engine='news';ownedNewsQueue=rows;phase=options.paused?'paused':'loading';message='';
    const accepted=api.start(rows,at,{repeat:repeatAll,rate:window.TranslationAudio?.rate||1,...options});
    if(!accepted){ownedNewsQueue=null;fail('뉴스 재생 목록을 다시 선택해 주세요.');return false;}render();return true;
  }
  function restoreNews(saved){
    checkpointRestoring=true;const token=++run;
    const fallback=saved.queue.map(ref=>({id:ref[0]==='n'?ref[1]:ref[4],english:ref[0]==='n'?ref[2]:ref[1],tts:false,lang:'en-US',audioOwnerPage:'news',audioOwnerId:ref[0]==='n'?ref[1]:ref[4]}));
    const apply=(restored,ready)=>{
      if(run!==token)return false;
      cancelEngines();rows=normalise(restored);index=Math.min(saved.index,rows.length-1);sourcePage=saved.sourcePage;queueTitle=saved.title;repeatAll=saved.repeatAll;panelOpen=true;phase=saved.phase==='stopped'?'stopped':'paused';autoOwned=false;completed=false;pendingAdvance=false;
      if([.75,.9,1,1.1,1.25].includes(saved.rate)&&window.TranslationAudio)window.TranslationAudio.rate=saved.rate;
      if(!ready){engine='news';phase='error';message='뉴스 음원을 불러오지 못했어요. 인터넷 연결 후 재생을 다시 눌러 주세요.';render();return false;}
      if(phase==='stopped'){render();return true;}
      const sameMedia=Boolean(saved.newsRevision&&saved.newsRevision===window.NewsAudio.mediaRevision());
      return startNews(index,{paused:true,elapsed:sameMedia?saved.elapsed:0,currentTime:sameMedia?saved.currentTime:undefined,revision:sameMedia?saved.newsRevision:undefined});
    };
    window.NewsAudio.load().then(()=>{
      const restored=fallback.map(row=>window.NewsAudio.canonicalRow(row.id,row.english));
      if(restored.some(row=>!row))throw Error('news revision changed');
      apply(restored,true);
    }).catch(()=>apply(fallback,false)).finally(()=>{checkpointRestoring=false;checkpointReady=true;checkpoint(true);});return true;
  }
  function onAudio(value){if(!ownedQueue||value.queue!==ownedQueue||!['playing','loading','paused'].includes(phase))return;index=segmentStart+Math.min(value.index,Math.max(0,value.length-1));snapshot=checkpointMedia(value);if(value.positioned===true)resumeCursor=null;if(value.interrupted){phase='paused';message='음성이 일시정지됐어요. 이어 듣기를 눌러 주세요.';}if(value.ended){ownedQueue=null;index=segmentEnd;engine='';pendingAdvance=true;if(phase!=='paused')schedule(run);render();return;}if(value.message&&!value.playing&&!value.transitioning&&phase!=='paused'){fail(value.message);return;}if(!value.interrupted&&phase!=='paused')phase=value.playing?'playing':'loading';render();}
  function suspendForLifecycle(){
    if(!rows.length||!['loading','playing','paused'].includes(phase))return false;
    if(engine==='news'&&ownedNewsQueue){window.NewsAudio.reconcile();checkpoint(true);return true;}
    const wasActive=phase!=='paused';lifecycleSuspended=true;
    if(engine==='tts'&&utterance)lifecycleTtsPaused=true;
    if(wasActive)pause();
    else if(engine==='recorded'&&ownedQueue)inside(()=>window.TranslationAudio?.reconcile?.());
    if(phase==='paused'&&wasActive){message='화면을 벗어나 일시정지했어요. 이어 듣기를 눌러 주세요.';render();}
    return true;
  }
  function reconcileLifecycle(){
    if(document.hidden||reconciling)return false;
    reconciling=true;
    try{
      if(engine==='news'&&ownedNewsQueue){window.NewsAudio.reconcile();render();return true;}
      const held=lifecycleSuspended;lifecycleSuspended=false;
      if(engine==='recorded'&&ownedQueue&&['loading','playing','paused'].includes(phase)){
        inside(()=>window.TranslationAudio?.reconcile?.());
        if(held&&['loading','playing'].includes(phase))pause();
        else if(held&&phase==='paused'&&ownedQueue)inside(()=>window.TranslationAudio?.pause());
      }else if(engine==='tts'&&utterance&&phase==='paused'&&!pendingAdvance){
        if(!speechSynthesis.speaking&&!speechSynthesis.pending)fail('기기 음성이 종료됐어요. 재생을 누르면 이 문장을 처음부터 읽어요.');
        else if(held&&!speechSynthesis.paused)inside(()=>speechSynthesis.pause());
      }
      render();followCurrent(true);return true;
    }finally{reconciling=false;}
  }
  function encodeQueue(){
    if(encodedRows===rows)return encodedQueue;
    encodedRows=rows;encodedQueue=rows.map(item=>{
      if(item.menuAudioKind==='news')return['n',String(item.id),item.english];
      if(item.menuAudioKind==='recorded')return['r',rawId(item)];
      // A personal word's examples can be edited or refreshed when saving a new context.
      // Persist the exact queued text so its former example index cannot resolve to another sentence.
      if(item.audioOwnerPage==='words'&&String(item.audioOwnerId||'').startsWith('c'))return['t',item.english,item.lang||'en-US',Number.isFinite(item.rate)?item.rate:.92,String(item.id||'')];
      if(['words','lab'].includes(item.audioOwnerPage)&&item.audioOwnerId&&Number.isInteger(item.audioExampleIndex))return[item.audioOwnerPage==='words'?'w':'l',String(item.audioOwnerId),item.audioExampleIndex];
      return['t',item.english,item.lang||'en-US',Number.isFinite(item.rate)?item.rate:.92,String(item.id||'')];
    });return encodedQueue;
  }
  function checkpointMedia(value){
    if(resumeCursor?.kind==='recorded'&&resumeCursor.index===currentIndex()&&(value?.positioned===false||value?.pendingElapsed!=null||value?.transitioning&&value?.positioned!==true))return{...value,elapsed:resumeCursor.elapsed,duration:resumeCursor.duration||value?.duration||0,currentTime:resumeCursor.currentTime||value?.currentTime||0};
    return value;
  }
  function checkpoint(force=false){
    if(!checkpointReady||checkpointRestoring||!window.AppResume)return false;
    const at=currentIndex(),stamp=[at,phase,repeatAll,panelOpen,pendingAdvance].join('|'),now=Date.now();
    if(!force&&rows===lastSavedRows&&stamp===lastCheckpointStamp&&now-lastCheckpointAt<500)return false;
    lastSavedRows=rows;lastCheckpointStamp=stamp;lastCheckpointAt=now;
    if(!panelOpen||!rows.length)return window.AppResume.clearAudio();
    const media=engine==='news'?window.NewsAudio?.getState?.():engine==='recorded'?checkpointMedia(ownedQueue?window.TranslationAudio?.getState?.():snapshot):null;
    return window.AppResume.saveAudio({queue:encodeQueue(),index:at,elapsed:Math.max(0,media?.elapsed||0),duration:Math.max(0,media?.duration||0),currentTime:Math.max(0,media?.currentTime||0),phase,panelOpen:true,sourcePage,title:queueTitle.slice(0,160),repeatAll,rate:window.TranslationAudio?.rate||1,pendingAdvance,...(engine==='news'&&ownedNewsQueue?{newsRevision:window.NewsAudio?.mediaRevision?.()}:{} )});
  }
  function restoreCheckpoint(){
    if(checkpointReady||checkpointRestoring)return false;
    const newsSaved=window.AppResume?.readAudio?.();
    if(newsSaved?.queue?.length&&newsSaved.queue.every(ref=>ref[0]==='n'||ref[0]==='t'&&/^news:/.test(ref[4]||'')))return restoreNews(newsSaved);
    checkpointRestoring=true;
    try{
      const saved=window.AppResume?.readAudio?.();if(!saved)return false;
      const recorded=new Map([...(window.EVERYDAY_BANK||[]),...(window.TRANSLATION_BANK||[])].map(item=>[item.id,item]));
      const restored=[];let at=-1;
      for(let i=0;i<saved.queue.length;i++){
        const ref=saved.queue[i];let item;
        if(ref[0]==='r')item=recorded.get(ref[1]);
        else if(ref[0]==='w')item=window.Wordbook?.resumeAudioItem?.(ref[1],ref[2]);
        else if(ref[0]==='l')item=window.LabAudio?.resumeAudioItem?.(ref[1],ref[2]);
        else if(ref[0]==='t')item={id:ref[4],english:ref[1],lang:ref[2],rate:ref[3],tts:true};
        const value=normalise(item?[item]:[])[0];
        if(i===saved.index){if(!value)return false;at=restored.length;}
        if(value)restored.push(value);
      }
      if(at<0||!restored.length)return false;
      cancelEngines();rows=restored;sourcePage=saved.sourcePage;queueTitle=saved.title;repeatAll=saved.repeatAll;panelOpen=true;autoOwned=false;completed=false;pendingAdvance=saved.pendingAdvance;index=at+(pendingAdvance?1:0);phase=saved.phase==='stopped'?'stopped':'paused';
      if([.75,.9,1,1.1,1.25].includes(saved.rate)&&window.TranslationAudio)window.TranslationAudio.rate=saved.rate;
      if(phase==='paused'&&!pendingAdvance){
        const kind=rows[at].menuAudioKind;resumeCursor={kind,index:at,elapsed:saved.elapsed,duration:saved.duration,currentTime:saved.currentTime};engine=kind;
        if(kind==='recorded')snapshot={elapsed:saved.elapsed,duration:saved.duration,currentTime:saved.currentTime};
        message=kind==='recorded'?'마지막 위치 복원':'기기 음성 · 문장 처음부터';
      }else{engine='';message=phase==='paused'?'마지막 문장 복원':'';}
      render();followCurrent(true);return true;
    }finally{checkpointReady=true;checkpointRestoring=false;checkpoint(true);}
  }
  function attach(){const api=window.TranslationAudio;if(!api||apiRef===api)return;unsubscribe?.();apiRef=api;if(!wrapped.has(api)){wrapped.add(api);for(const name of ['start','pause','resume','stop','step']){const original=api[name];if(typeof original!=='function')continue;api[name]=function(...args){if(ownCall)return original.apply(this,args);if(name==='start')return start(args[0],args[1],{single:Boolean(args[2]),random:api.random,loopQueue:api.loopQueue,repeatAll:args[2]?false:api.repeat||api.loopQueue});if(rows.length){if(name==='pause')return pause();if(name==='resume')return play();if(name==='stop')return stop();if(name==='step')return step(args[0]);}return original.apply(this,args);};}}unsubscribe=api.subscribe?.(onAudio)||null;}
  function refresh(){attach();ensureLauncher();render();return rows.length;}
  function update(nextPage){page=nextPage;return refresh();}
  window.MenuAudio={start,speak,play,pause,stop,step,update,refresh,items,openPanel,closePanel,navigateCard,restoreCheckpoint,checkpoint:()=>checkpoint(true),follow:()=>followCurrent(true),getState:state,subscribe(listener){if(typeof listener!=='function')return()=>{};listeners.add(listener);listener(state());return()=>listeners.delete(listener);}};
  document.addEventListener('keydown',e=>{if(panelOpen&&e.key==='Escape'&&['idle','stopped'].includes(phase)){e.preventDefault();closePanel();}});
  window.addEventListener('pagehide',suspendForLifecycle);
  window.addEventListener('pageshow',reconcileLifecycle);
  document.addEventListener('visibilitychange',()=>document.hidden?suspendForLifecycle():reconcileLifecycle());
  document.addEventListener('freeze',suspendForLifecycle);
  document.addEventListener('resume',reconcileLifecycle);
  window.addEventListener('pagehide',()=>checkpoint(true));
  window.addEventListener('personal-vocabulary-change',()=>{encodedRows=null;checkpoint(true);});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)checkpoint(true);});
  document.addEventListener('freeze',()=>checkpoint(true));
  if(window.MutationObserver){observer=new MutationObserver(records=>{if(panelOpen&&records.some(r=>r.type==='childList'||r.attributeName==='open')){const bar=document.querySelector('#menuAudioBar'),modal=Array.from(document.querySelectorAll('dialog[open]')).at(-1),host=modal||document.querySelector('.main-wrap')||document.body;if(bar&&bar.parentElement!==host){host.append(bar);layout();}}});observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open']});}
  attach();attachNews();
})();
