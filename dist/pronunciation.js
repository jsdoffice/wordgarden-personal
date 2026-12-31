// Local experimental sound comparison. No uploads or persistent learning records.
(() => {
  'use strict';
  const P={mode:'sentence',query:'',category:'',item:null,run:0,phase:'idle',worker:null,pending:new Map(),seq:0,loaded:null,capture:null,url:null};
  const $=id=>document.getElementById(id),html=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const normal=value=>String(value||'').toLocaleLowerCase().trim();
  const supportedWords=new Set(DICTIONARY.map(w=>normal(w.word)));
  let referenceData=null,referenceLoad=null;
  let navigationEpoch=0,swipeCleanup=null,navigationBusy=false;
  const currentText=()=>P.item?(P.mode!=='word'?P.item.english:P.item.word):'';
  const isHere=()=>Boolean($('pronunciationPage'));
  function status(message){const el=$('pronStatus');if(el)el.textContent=message;}
  function controls(){
    const busy=P.phase!=='idle',ready=Boolean(P.item);
    if(busy&&!navigationBusy){window.MobileUI?.cancelMotion?.();++navigationEpoch;navigationBusy=true;bindTargetSwipe();}else if(!busy)navigationBusy=false;
    for(const id of ['pronRecord','pronFile','pronListen','pronRandom','pronSearch','pronCategory','pronChoice','pronSentence','pronEveryday','pronWord'])if($(id))$(id).disabled=busy||!ready;
    // Empty results must still allow searching and switching modes.
    for(const id of ['pronSearch','pronCategory','pronSentence','pronEveryday','pronWord'])if($(id))$(id).disabled=busy;
    for(const button of $('pronunciationPage')?.querySelectorAll('.se-trigger')||[])button.disabled=busy||!ready;
    if($('pronRecord'))$('pronRecord').disabled=busy||!ready||!window.isSecureContext||!navigator.mediaDevices?.getUserMedia||!(window.AudioContext||window.webkitAudioContext);
    if($('pronRetry'))$('pronRetry').disabled=$('pronRecord')?.disabled??true;
    if($('pronPrepare'))$('pronPrepare').disabled=busy||Boolean(P.loaded);
    if($('pronStop'))$('pronStop').disabled=!['requesting','recording'].includes(P.phase);
    if($('pronCancel'))$('pronCancel').hidden=!busy;
    if($('pronStatus'))$('pronStatus').setAttribute('aria-busy',String(P.phase==='analyzing'));
    const found=candidates(),index=found.findIndex(item=>item.id===P.item?.id);
    if($('pronPrevious'))$('pronPrevious').disabled=busy||index<=0;
    if($('pronNext'))$('pronNext').disabled=busy||index<0||index>=found.length-1;
    window.MenuAudio?.refresh?.();
  }
  function releaseCapture(){
    const c=P.capture;P.capture=null;if(!c)return;clearInterval(c.timer);
    if(c.processor){c.processor.onaudioprocess=null;try{c.processor.disconnect();}catch{}}
    for(const node of [c.source,c.gain])try{node?.disconnect();}catch{}
    c.stream?.getTracks().forEach(t=>t.stop());if(c.context?.state!=='closed')c.context?.close().catch(()=>{});
  }
  function releasePlayback(){window.StudyPlayback?.release('recording');const audio=$('pronRecording');if(audio){audio.pause();audio.removeAttribute('src');audio.load();}if(P.url)URL.revokeObjectURL(P.url);P.url=null;}
  function discardWorker(){P.worker?.terminate();P.worker=null;P.loaded=null;for(const {reject,timer}of P.pending.values()){clearTimeout(timer);reject(Object.assign(new Error('분석을 중단했어요.'),{code:'aborted'}));}P.pending.clear();}
  function resetAttempt(terminate=false){
    ++P.run;releaseCapture();releasePlayback();if(terminate)discardWorker();P.phase='idle';
    if($('pronResult'))$('pronResult').innerHTML='';if($('pronPlayback'))$('pronPlayback').hidden=true;controls();
  }
  function stop(){resetAttempt(true);}
  function rpc(type,payload={}){
    if(!P.worker){
      P.worker=new Worker('pronunciation-worker.js',{type:'module'});
      P.worker.onmessage=({data})=>{const pending=P.pending.get(data?.id);if(!pending)return;clearTimeout(pending.timer);P.pending.delete(data.id);if(data.ok)pending.resolve(data.result??data);else pending.reject(Object.assign(new Error(data.error?.message||'분석하지 못했어요.'),data.error||{}));};
      P.worker.onerror=()=>{discardWorker();status('분석 자료를 실행하지 못했어요. Safari를 업데이트하거나 다시 시도해 주세요.');controls();};
    }
    const id=++P.seq;return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{P.pending.delete(id);reject(Object.assign(new Error('분석 시간이 길어졌어요. 짧게 다시 녹음해 주세요.'),{code:'timeout'}));discardWorker();},90000);
      P.pending.set(id,{resolve,reject,timer});try{P.worker.postMessage({id,type,...payload});}catch(error){clearTimeout(timer);P.pending.delete(id);reject(error);}
    });
  }
  function model(){if(!P.loaded)P.loaded=rpc('load').catch(error=>{P.loaded=null;throw error;});return P.loaded;}
  function pool(){return P.mode==='everyday'?(window.EVERYDAY_BANK||[]):P.mode==='sentence'?translationItems():studyWords.filter(w=>supportedWords.has(normal(w.word)));}
  function categoryOf(item){return P.mode!=='word'?item.topic||'기타':item.category||'내 단어';}
  function candidates(){return pool().filter(item=>(!P.category||categoryOf(item)===P.category)&&(!P.query||normal([item.english,item.korean,item.word,item.meaning].filter(Boolean).join(' ')).includes(normal(P.query))));}
  function targetKey(){return P.item?`${P.mode}:${P.item.id}`:null;}
  function targetMotion(){
    const stage=$('pronTarget'),root=$('pronunciationPage'),epoch=navigationEpoch,mode=P.mode;
    const target=()=>stage?.querySelectorAll('.pron-target-motion-card')[0]||null,key=()=>target()?.dataset.pronKey||null;
    const isActive=()=>Boolean(stage&&stage.isConnected!==false&&$('pronTarget')===stage&&$('pronunciationPage')===root&&epoch===navigationEpoch&&P.mode===mode&&P.phase==='idle'&&key()&&key()===targetKey()&&!Array.from(document.querySelectorAll('.pron-tools')).some(detail=>detail.open));
    const canMove=direction=>{if(!isActive()||![-1,1].includes(direction))return false;const rows=candidates(),index=rows.findIndex(item=>item.id===P.item?.id);return index>=0&&index+direction>=0&&index+direction<rows.length;};
    return{target,key,isActive,canMove};
  }
  function moveTo(id){
    if(P.phase!=='idle'||!isHere())return false;
    const item=candidates().find(row=>row.id===id);if(!item||item.id===P.item?.id)return false;
    resetAttempt();P.item=item;refreshList();return true;
  }
  function move(direction,motion=targetMotion()){
    if(!motion.canMove(direction))return false;
    const rows=candidates(),index=rows.findIndex(item=>item.id===P.item?.id);return moveTo(rows[index+direction].id);
  }
  function chooseTarget(id,direction=1){
    const motion=targetMotion(),key=motion.key(),target=motion.target();
    const canMove=()=>motion.isActive()&&candidates().some(item=>item.id===id)&&id!==P.item?.id;
    if(!canMove())return false;
    const navigate=()=>motion.isActive()&&motion.key()===key&&motion.target()===target&&canMove()?moveTo(id):false;
    if(window.MobileUI?.transitionCard)return window.MobileUI.transitionCard({direction,...motion,canMove,navigate});return navigate();
  }
  function bindTargetSwipe(){
    swipeCleanup?.();swipeCleanup=null;const stage=$('pronTarget');if(!stage||!isHere())return;
    const motion=targetMotion();swipeCleanup=window.MobileUI?.bindSwipe(stage,{prev:()=>move(-1,motion),next:()=>move(1,motion),motion})||null;
  }
  function refreshList(){
    const found=candidates();
    const visible=found.slice(0,300),prior=P.item;P.item=found.find(item=>item.id===prior?.id)||visible[0]||null;if(P.item&&!visible.some(w=>w.id===P.item.id))visible.unshift(P.item);
    $('pronChoice').innerHTML=visible.map(item=>`<option value="${html(item.id)}">${html(P.mode!=='word'?item.english:item.word+' — '+item.meaning)}</option>`).join('');$('pronChoice').disabled=!visible.length;if(P.item)$('pronChoice').value=P.item.id;
    $('pronCount').textContent=found.length>300?`검색 결과 ${found.length.toLocaleString('ko-KR')}개 중 앞 300개를 표시해요. 검색어로 좁혀 보세요.`:`${found.length.toLocaleString('ko-KR')}개를 선택할 수 있어요.`;
    if(prior?.id!==P.item?.id)resetAttempt();renderTarget();
  }
  function renderTarget(){
    const item=P.item,wordIpa=item&&P.mode==='word'?item.ipa||referenceData?.words?.[normal(item.word)]?.ipa||'':'';
    $('pronTarget').innerHTML=item?`<article class="pron-target-motion-card" data-pron-key="${html(targetKey())}"><p class="pron-target-en" lang="en">${html(currentText())}</p><p class="pron-target-ko">${html(P.mode!=='word'?item.korean:item.meaning)}</p>${wordIpa?`<p class="pron-dictionary-ipa">미국 영어 발음 참고 <span lang="en">/${html(window.StudyIPA.symbols(wordIpa).replace(/^\/|\/$/g,''))}/</span></p>`:''}${sentenceExplanation()}</article>`:'<p class="muted">검색 결과가 없어요. 검색어나 분류를 바꿔 주세요.</p>';
    if(P.mode==='word'&&!item?.ipa&&!referenceData&&!referenceLoad)referenceLoad=fetch('pronunciation-targets.json').then(r=>{if(!r.ok)throw Error('reference');return r.json();}).then(data=>{referenceData=data;if(isHere()&&P.mode==='word'&&P.phase==='idle')renderTarget();}).catch(()=>{referenceLoad=null;});
    controls();bindTargetSwipe();status(item?'기준 음성을 듣고, 자연스럽게 한 번 읽어 보세요.':'다른 단어나 문장을 찾아보세요.');
  }
  function sentenceExplanation(){
    if(!P.item)return '';
    const item=P.item,refs=P.mode==='everyday'?(item.sourceIds||[]).map(id=>(window.EVERYDAY_SOURCES||[]).find(ref=>ref.id===id)).filter(Boolean):item.source?[{...item.source,publisher:'VOA Learning English'}]:[];
    const references=refs.filter(ref=>{try{const u=new URL(ref.url);return u.protocol==='https:'&&!u.username&&!u.password&&['learningenglish.voanews.com','learnenglish.britishcouncil.org','learnenglishteens.britishcouncil.org','dictionary.cambridge.org','americanenglish.state.gov','www.americanenglish.org','americanenglish.org'].includes(u.hostname);}catch{return false;}});
    const origin=P.mode==='everyday'?(item.sourceUsage==='verbatim'?'VOA 학습 대화 원문 · 한국어 번역: 정단어':'자체 작성한 생활영어 예문·번역입니다. 공식 자료는 용법 참고용이에요.'):[item.source?.author,item.source?.date?.slice(0,10)].filter(Boolean).join(' · ');
    return window.SentenceExplanation?.button({english:currentText(),korean:P.mode==='word'?item.meaning||'':item.korean||'',note:[item.grammar,item.note,origin].filter(Boolean).join('\n'),references})||'';
  }
  function renderCategories(){$('pronCategory').innerHTML='<option value="">모든 주제</option>'+[...new Set(pool().map(categoryOf))].sort((a,b)=>a.localeCompare(b,'ko')).map(c=>`<option value="${html(c)}">${html(c)}</option>`).join('');}
  function pageView(){
    window.MobileUI?.cancelMotion?.();++navigationEpoch;swipeCleanup?.();swipeCleanup=null;
    stop();
    main.innerHTML=title('','발음 평가','')+`<div id="pronunciationPage" class="pron-page"><section class="card pron-intro"><details><summary>점수 안내 · 실험 기능 ⓘ</summary><p>100점 만점의 기준 소리 일치 점수와 음절별 5단계 등급을 보여줘요. 음성 인식에 따른 연습용 추정치이며, 강세·억양이나 발음 정확도를 검증한 점수는 아닙니다.</p><p class="muted">첫 분석 때 약 5MB의 모델 자료를 내려받아요. 녹음은 서버로 전송하지 않으며, 화면을 나가면 삭제됩니다.</p><button id="pronPrepare" class="secondary" type="button">분석 자료 준비</button></details></section><section class="card pron-workspace"><div class="pron-modes" role="group" aria-label="연습 종류"><button id="pronSentence" type="button">VOA 문장</button><button id="pronEveryday" type="button">생활영어</button><button id="pronWord" type="button">단어</button></div><details class="pron-tools"><summary>검색 · 문장 선택</summary><div class="pron-filters"><label>검색<input id="pronSearch" type="search" placeholder="영어 또는 한국어로 찾기" autocomplete="off"></label><label>주제<select id="pronCategory"></select></label></div><label class="pron-choice-label">연습할 항목<select id="pronChoice" aria-describedby="pronCount"></select></label><p id="pronCount" class="muted" role="status"></p></details><div id="pronTarget" class="pron-target" tabindex="0" aria-label="연습할 항목, 좌우로 밀어서 이동"></div><div class="pron-target-navigation"><button id="pronPrevious" class="secondary" type="button">← 이전</button><button id="pronNext" class="secondary" type="button">다음 →</button></div><div class="pron-actions"><button id="pronListen" class="secondary" type="button">기준 음성 듣기</button><button id="pronRandom" class="secondary" type="button">무작위 선택</button><button id="pronRecord" class="primary" type="button">녹음 시작</button><button id="pronStop" class="secondary" type="button" disabled>녹음 끝내기</button><button id="pronCancel" class="text-btn" type="button" hidden>분석 취소</button></div><p id="pronStatus" class="pron-status" role="status" aria-live="polite"></p><p class="pron-help">최대 20초. 조용한 곳에서 마이크를 입에서 조금 떨어뜨려 읽어 주세요.</p><details class="pron-tools"><summary>녹음 파일로 평가하기</summary><label class="pron-file-label">녹음 파일 선택<input id="pronFile" name="녹음 파일 선택" type="file" accept="audio/*" aria-describedby="pronFileHelp"></label><p id="pronFileHelp" class="pron-help">20초 이하, 10MB 이하의 음성 파일도 기기 안에서 분석할 수 있어요. 지원 형식은 브라우저마다 달라요.</p></details><section id="pronPlayback" class="pron-playback" hidden><h2>내 녹음 다시 듣기</h2><audio id="pronRecording" controls playsinline aria-label="내 녹음 다시 듣기"></audio><h3>내 목소리의 리듬</h3><div id="pronBars" class="pron-bars" role="img" aria-label="내 녹음의 상대 음량 흐름"></div><p class="pron-help">높이는 녹음 안에서의 상대 음량이에요. 강세의 옳고 그름을 판단하지 않습니다. 기준 음성과 번갈아 들어보세요.</p></section><section id="pronResult" class="pron-result" aria-live="polite"></section></section></div>`;
    for(const [id,mode] of [['pronSentence','sentence'],['pronEveryday','everyday'],['pronWord','word']])$(id).setAttribute('aria-pressed',String(P.mode===mode));
    const root=$('pronunciationPage'),isCurrent=()=>$('pronunciationPage')===root;
    for(const [id,mode]of [['pronSentence','sentence'],['pronEveryday','everyday'],['pronWord','word']])$(id).onclick=()=>{if(!isCurrent()||P.phase!=='idle'||P.mode===mode)return;window.MobileUI?.cancelMotion?.();++navigationEpoch;resetAttempt();P.mode=mode;P.query='';P.category='';P.item=null;$('pronSearch').value='';for(const [button,m] of [['pronSentence','sentence'],['pronEveryday','everyday'],['pronWord','word']])$(button).setAttribute('aria-pressed',String(mode===m));renderCategories();refreshList();};
    $('pronSearch').value=P.query;$('pronSearch').oninput=e=>{if(!isCurrent()||P.phase!=='idle'||e.target!==$('pronSearch')){e.target.value=P.query;return;}window.MobileUI?.cancelMotion?.();++navigationEpoch;P.query=e.target.value;refreshList();};$('pronCategory').onchange=e=>{if(!isCurrent()||P.phase!=='idle'||e.target!==$('pronCategory')||(e.target.value&&!pool().some(item=>categoryOf(item)===e.target.value))){e.target.value=P.category;return;}window.MobileUI?.cancelMotion?.();++navigationEpoch;P.category=e.target.value;refreshList();};
    $('pronChoice').onchange=e=>{const id=e.target.value,rows=candidates(),index=rows.findIndex(item=>item.id===id),prior=rows.findIndex(item=>item.id===P.item?.id),listed=Array.from($('pronChoice').querySelectorAll('option')).some(option=>option.value===id||option.getAttribute?.('value')===id);e.target.value=P.item?.id||'';if(!isCurrent()||P.phase!=='idle'||e.target!==$('pronChoice')||index<0||!listed)return;for(const detail of document.querySelectorAll('.pron-tools'))detail.open=false;chooseTarget(id,index>=prior?1:-1);};
    $('pronListen').onclick=()=>{if(!P.item)return;$('pronRecording')?.pause();if(P.mode!=='word')TranslationAudio.start([P.item],0,true);else speak(P.item.word);};
    $('pronRandom').onclick=()=>{if(!isCurrent()||P.phase!=='idle')return;const choices=candidates().filter(item=>item.id!==P.item?.id);if(!choices.length)return;for(const detail of document.querySelectorAll('.pron-tools'))detail.open=false;chooseTarget(choices[Math.floor(Math.random()*choices.length)].id,1);};
    for(const[id,direction]of[['pronPrevious',-1],['pronNext',1]])$(id).onclick=()=>{if(!isCurrent()||P.phase!=='idle')return;const motion=targetMotion();if(!motion.canMove(direction))return;const rows=candidates(),index=rows.findIndex(item=>item.id===P.item?.id);chooseTarget(rows[index+direction].id,direction);};
    $('pronPrepare').onclick=async()=>{resetAttempt();const run=P.run;P.phase='preparing';controls();status('분석 모델을 이 기기에 준비하고 있어요…');try{await model();if(run===P.run&&isHere())status('기기 내 분석 준비가 끝났어요. 문장이나 단어를 녹음해 보세요.');}catch(error){if(run===P.run&&isHere())status('분석 자료를 받지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.');}finally{if(run===P.run&&isHere()){P.phase='idle';controls();}}};
    $('pronRecord').onclick=startRecording;$('pronStop').onclick=()=>{if(P.phase==='requesting'){resetAttempt();status('마이크 연결을 취소했어요.');}else finishRecording();};
    $('pronCancel').onclick=()=>{resetAttempt(true);status('분석을 취소했어요. 다시 시작할 수 있어요.');};$('pronFile').onchange=loadFile;
    const recording=$('pronRecording');
    recording.onplay=()=>{window.MenuAudio?.stop?.('',true);window.StudyPlayback?.begin('recording');};
    recording.onpause=recording.onended=recording.onerror=()=>window.StudyPlayback?.release('recording');
    renderCategories();$('pronCategory').value=P.category;refreshList();
    if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia||!(window.AudioContext||window.webkitAudioContext)){status('이 브라우저에서는 마이크 녹음이 지원되지 않아요. 지원되는 음성 파일을 선택하거나 Safari에서 열어 주세요.');}
  }
  async function startRecording(){
    if(!P.item)return;resetAttempt();const run=P.run;P.phase='requesting';controls();status('마이크 사용을 허용해 주세요.');window.MenuAudio?.stop?.('',true);window.StudyPlayback?.beforeCapture();const AC=window.AudioContext||window.webkitAudioContext;
    try{
      const context=new AC(),capture={context,stream:null,chunks:[],length:0,sampleRate:context.sampleRate};P.capture=capture;await context.resume();if(run!==P.run||P.capture!==capture||!isHere()){if(context.state!=='closed')await context.close();return;}
      const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:false});
      if(run!==P.run||!isHere()){stream.getTracks().forEach(t=>t.stop());if(context.state!=='closed')await context.close();return;}
      capture.stream=stream;capture.source=context.createMediaStreamSource(stream);capture.processor=context.createScriptProcessor(2048,1,1);capture.gain=context.createGain();capture.gain.gain.value=0;
      capture.processor.onaudioprocess=event=>{if(P.capture!==capture||P.phase!=='recording')return;const input=event.inputBuffer.getChannelData(0),remaining=Math.max(0,Math.round(20*capture.sampleRate)-capture.length);if(remaining){const part=input.slice(0,remaining);capture.chunks.push(part);capture.length+=part.length;}if(capture.length>=20*capture.sampleRate)finishRecording();};
      capture.source.connect(capture.processor);capture.processor.connect(capture.gain);capture.gain.connect(context.destination);P.phase='recording';controls();status('녹음 중 · 0 / 20초');const started=Date.now();
      capture.timer=setInterval(()=>{if(P.capture!==capture)return;const elapsed=(Date.now()-started)/1000;status(`녹음 중 · ${Math.min(20,Math.floor(elapsed))} / 20초`);if(elapsed>=20)finishRecording();},250);
    }catch(error){if(run!==P.run)return;releaseCapture();P.phase='idle';controls();status(error.name==='NotAllowedError'?'마이크 권한이 꺼져 있어요. Safari의 웹사이트 설정에서 마이크를 허용하고 다시 눌러 주세요.':'마이크를 열지 못했어요. 다른 녹음 앱을 닫고 다시 시도해 주세요.');}
  }
  function finishRecording(){if(P.phase!=='recording'||!P.capture)return;const c=P.capture,run=P.run,samples=new Float32Array(c.length);let offset=0;for(const part of c.chunks){samples.set(part,offset);offset+=part.length;}releaseCapture();analyze(samples,c.sampleRate,run);}
  async function loadFile(event){
    const file=event.target.files?.[0];event.target.value='';if(!file)return;resetAttempt();const run=P.run;
    if(file.size>10*1024*1024){status('10MB 이하의 음성 파일을 선택해 주세요.');return;}
    P.phase='analyzing';controls();status('선택한 파일을 기기에서 읽고 있어요.');window.MenuAudio?.stop?.('',true);let context;
    try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw Error('unsupported');context=new AC();const bytes=await file.arrayBuffer();if(run!==P.run)return;const audio=await context.decodeAudioData(bytes);if(run!==P.run)return;if(!audio.duration||audio.duration>20){status('20초 이하의 음성 파일을 선택해 주세요.');P.phase='idle';controls();return;}const samples=new Float32Array(audio.length);for(let c=0;c<audio.numberOfChannels;c++){const channel=audio.getChannelData(c);for(let i=0;i<samples.length;i++)samples[i]+=channel[i]/audio.numberOfChannels;}await analyze(samples,audio.sampleRate,run);}catch(error){if(run===P.run){P.phase='idle';controls();status('이 음성 파일을 읽지 못했어요. WAV, MP3 또는 M4A 파일을 다시 선택해 주세요.');}}finally{if(context&&context.state!=='closed')context.close().catch(()=>{});}
  }
  function wavBlob(samples,rate){const buffer=new ArrayBuffer(44+samples.length*2),view=new DataView(buffer);const text=(at,s)=>{for(let i=0;i<s.length;i++)view.setUint8(at+i,s.charCodeAt(i));};text(0,'RIFF');view.setUint32(4,36+samples.length*2,true);text(8,'WAVE');text(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);text(36,'data');view.setUint32(40,samples.length*2,true);for(let i=0;i<samples.length;i++){const s=Math.max(-1,Math.min(1,samples[i]));view.setInt16(44+i*2,s<0?s*32768:s*32767,true);}return new Blob([buffer],{type:'audio/wav'});}
  function playback(samples,rate){releasePlayback();P.url=URL.createObjectURL(wavBlob(samples,rate));$('pronRecording').src=P.url;$('pronPlayback').hidden=false;const bins=64,energy=[];for(let b=0;b<bins;b++){const start=Math.floor(b*samples.length/bins),end=Math.floor((b+1)*samples.length/bins);let sum=0;for(let i=start;i<end;i++)sum+=samples[i]*samples[i];energy.push(Math.sqrt(sum/Math.max(1,end-start)));}const peak=Math.max(...energy,.00001);$('pronBars').innerHTML=energy.map(v=>`<i style="height:${Math.max(3,Math.round(v/peak*100))}%"></i>`).join('');}
  async function analyze(samples,sampleRate,run){
    if(run!==P.run||!isHere())return;P.phase='analyzing';controls();const text=currentText();
    if(!samples.length||samples.some(x=>!Number.isFinite(x))){P.phase='idle';controls();status('녹음된 소리가 없어요. 다시 시도해 주세요.');return;}
    playback(samples,sampleRate);status('분석 자료를 준비하고 있어요. 첫 실행에는 잠시 시간이 걸릴 수 있어요.');
    try{await model();if(run!==P.run||!isHere())return;status('기기 안에서 소리 차이를 비교하고 있어요…');const result=await rpc('analyze',{samples,sampleRate,text});if(run!==P.run||!isHere())return;renderResult(result);$('pronResult').scrollIntoView({block:'start'});status('점수와 음절별 등급을 확인해 보세요. 기준 음성을 듣고 다시 도전할 수 있어요.');}
    catch(error){if(run!==P.run||!isHere())return;const messages={silence:'소리가 너무 작거나 거의 없어요. 마이크를 확인하고 다시 녹음해 주세요.',clipping:'소리가 너무 커서 찌그러졌어요. 마이크에서 조금 떨어져 다시 읽어 주세요.',noise_suspected:'주변 소리가 많아 비교하기 어려워요. 조용한 곳에서 다시 녹음해 주세요.',no_speech:'읽은 소리를 충분히 찾지 못했어요. 문장 전체를 다시 읽어 주세요.',too_long:'20초 이하로 녹음해 주세요.',unsupported_text:'이 항목은 아직 안정적으로 비교하기 어려워요. 다른 항목을 골라 주세요.',load_failed:'분석 자료를 받지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.',model_error:'소리를 분석하지 못했어요. 조금 더 짧게 다시 읽어 주세요.',aborted:'분석이 중단됐어요. 다시 시작할 수 있어요.'};status(messages[error.code]||error.message||'분석하지 못했어요. 다시 시도해 주세요.');}
    finally{if(run===P.run&&isHere()){P.phase='idle';controls();}}
  }
  function renderResult(result){
    const f=result.feedback;
    if(!f||!Number.isFinite(f.score))throw Error('점수를 계산하지 못했어요. 다시 녹음해 주세요.');
    const groups=new Map();for(const part of f.syllables){const s={...part,ipa:window.StudyIPA.symbols(part.ipa)};if(!groups.has(s.wordIndex))groups.set(s.wordIndex,[]);groups.get(s.wordIndex).push(s);}
    const counts=Object.fromEntries(f.bands.map(b=>[b.grade,f.syllables.filter(s=>s.grade===b.grade).length]));
    $('pronResult').innerHTML=`<div class="pron-result-head"><span class="pron-badge">${P.mode==='everyday'?'생활영어 발음 결과':P.mode==='sentence'?'VOA 문장 발음 결과':'단어 발음 결과'}</span><h2>기준 소리 일치 점수</h2></div><div class="pron-result-context"><p lang="en">${html(currentText())}</p><p>${html(P.mode==='word'?P.item.meaning:P.item.korean)}</p><span class="muted">${html(P.mode==='word'?P.item.category:P.item.topic)}</span>${sentenceExplanation()}</div><div class="pron-score-panel"><div class="pron-score-number" aria-label="100점 만점에 ${f.score}점"><strong>${f.score}</strong><span>/ 100</span></div><div><span class="pron-grade pron-grade-${f.grade}" lang="en">${f.grade}</span><p>비교한 소리 ${f.total}개 중<br><strong>${f.matched}개가 비슷하게 인식됐어요.</strong></p></div></div><p class="pron-score-note">음성 인식으로 계산한 연습용 점수예요. 잘 읽어도 낮게 나올 수 있으며, 실제 발음 정확도나 강세 점수는 아닙니다.</p><div class="pron-breakdown"><h3>음절별 결과 <span>${f.syllables.length}음절</span></h3><p class="pron-help">단어 아래에 음절 순서대로 표시했어요. / / 안은 기준 발음기호이며, 음절 경계는 추정값이에요.</p><div class="pron-grade-legend" aria-label="음절 등급과 개수">${f.bands.map(b=>`<span class="pron-grade pron-grade-${b.grade}"><span lang="en">${b.grade}</span> <b>${counts[b.grade]}</b></span>`).join('')}</div><div class="pron-word-results">${[...groups.values()].map(parts=>`<article class="pron-word-result"><h4 lang="en">${html(parts[0].word||'기준 문장')}</h4><ol class="pron-syllables" aria-label="${html(parts[0].word||'문장')} 음절 결과">${parts.map(s=>`<li class="pron-syllable pron-grade-${s.grade}" aria-label="${s.number}번째 음절 ${html(s.ipa)}, ${s.grade}, ${s.score}점"><span class="pron-syllable-order">${s.number}음절</span><span class="pron-syllable-ipa" lang="en">/${html(s.ipa)}/</span><strong lang="en">${s.grade}</strong><span class="pron-syllable-score">${s.score}점</span></li>`).join('')}</ol></article>`).join('')}</div>${!f.syllables.length?'<p class="pron-help">이 항목은 모음 음절을 구분하지 못해 전체 점수만 표시해요.</p>':''}</div><div class="pron-actions pron-result-actions"><button id="pronResultListen" type="button" class="secondary">기준 음성 다시 듣기</button><button id="pronRetry" type="button" class="primary">다시 녹음하기</button></div><details class="pron-details"><summary>점수와 등급은 어떻게 계산하나요?</summary><p>기준 음소와 인식된 음소를 순서대로 비교해요. 일치한 음소 ÷ (기준 음소 + 추가로 인식된 음소) × 100을 반올림합니다. 각 음절에도 같은 계산을 적용해요. 짧은 음절은 소리 하나 차이로 점수가 크게 달라질 수 있어요.</p><ul class="pron-band-list">${f.bands.map(b=>`<li><strong lang="en">${b.grade}</strong><span>${b.range}점</span></li>`).join('')}</ul><p>추가 소리는 바로 앞 음절에 포함하고, 맨 앞의 추가 소리는 첫 음절에 포함해요. 감지되지 않은 소리는 모델의 인식 누락일 수도 있어요. 모음이 없는 소리는 전체 점수에만 포함합니다.</p><p>음절은 기준 발음의 모음과 자음 연결 규칙으로 나눕니다. 사전의 철자 분절과 다를 수 있어요. 강세·억양·유창성·원어민 수준은 평가하지 않습니다.</p></details><p class="pron-help">녹음과 결과는 이 화면에서만 사용해요. 기존 정답률이나 복습 기록에는 반영하지 않습니다.</p>`;
    $('pronResultListen').onclick=()=>$('pronListen').click();
    $('pronRetry').disabled=$('pronRecord').disabled&&P.phase==='idle';
    $('pronRetry').onclick=()=>{if($('pronRecord')&&!$('pronRecord').disabled)$('pronRecord').click();};
    controls();
  }
  window.pronunciationPage=pageView;window.Pronunciation={stop,isBusy:()=>P.phase!=='idle',audioItems:()=>P.phase==='idle'?candidates():[],open(mode='sentence',itemId){if(isHere()&&P.phase!=='idle')return;P.mode=['sentence','everyday','word'].includes(mode)?mode:'sentence';P.query='';P.category='';P.item=pool().find(item=>item.id===itemId)||null;show('pronunciation');}};window.addEventListener('pagehide',stop);
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&isHere()){stop();status('화면이 숨겨져 녹음과 분석을 중단했어요. 다시 시작해 주세요.');}});
})();
