/* Apply verified app releases without touching a learner's saved records. */
(() => {
  'use strict';
  if (window.AppUpdates) return;
  const release=document.documentElement?.dataset.release||'v82-vocabulary-3500-20261230';
  let seenController=Boolean(navigator.serviceWorker?.controller);
  let registration=null,pending=false,reloading=false,checking=false,lastCheck=0,phase='idle',detail='',failures=0;
  const watched=new WeakSet();
  function safe(){
    if(document.querySelector('#dy-lesson .dy-prompt')||document.querySelector('dialog[open]')||window.MenuAudio?.getState?.().panelOpen)return false;
    if(document.body.classList.contains('lesson-mode')||document.body.classList.contains('learning-workouts-mode')||document.body.classList.contains('menu-audio-playing')||window.TranslationAudio?.playing||window.speechSynthesis?.speaking)return false;
    const stop=document.getElementById('pronStop'),cancel=document.getElementById('pronCancel'),recording=document.getElementById('pronRecording');
    if(stop&&!stop.disabled&&!stop.hidden||cancel&&!cancel.hidden||recording&&!recording.paused&&!recording.ended)return false;
    const focused=document.activeElement;
    return !focused||!['INPUT','TEXTAREA','SELECT'].includes(focused.tagName)&&!focused.isContentEditable;
  }
  function panel(){
    let node=document.getElementById('appUpdateStatus');
    if(!node){
      node=document.createElement('div');node.id='appUpdateStatus';node.className='app-update-status';node.hidden=true;node.setAttribute('aria-label','앱 업데이트');
      node.innerHTML='<span id="appUpdateText" role="status"></span><button type="button" id="appUpdateApply">업데이트 적용</button><button type="button" id="appUpdateRetry">다시 확인</button><button type="button" id="appUpdateClose" aria-label="업데이트 안내 닫기">닫기</button>';
      document.body.append(node);
      node.querySelector('#appUpdateApply').onclick=()=>applyIfReady(true);
      node.querySelector('#appUpdateRetry').onclick=()=>check();
      node.querySelector('#appUpdateClose').onclick=()=>{node.hidden=true;};
    }
    return node;
  }
  function show(nextPhase,text){
    phase=nextPhase;detail=text||'';
    if(phase==='error')failures++;
    const node=panel();node.dataset.state=phase;
    node.querySelector('#appUpdateText').textContent=detail;
    node.querySelector('#appUpdateApply').hidden=!pending;
    node.querySelector('#appUpdateRetry').hidden=phase!=='error';
    node.hidden=!detail||!['pending','error'].includes(phase);
  }
  function applyIfReady(requested=false){
    if(!pending||reloading)return false;
    if(!safe()){
      show('pending',requested?'풀이 또는 입력을 마친 뒤 메뉴를 이동하면 업데이트돼요.':'새 버전이 준비됐어요. 풀이 또는 입력을 마친 뒤 메뉴를 이동하면 적용돼요.');
      return false;
    }
    reloading=true;pending=false;show('applying','새 버전을 적용하고 있어요.');
    window.location.reload();return true;
  }
  function observe(worker){
    if(!worker||watched.has(worker))return;watched.add(worker);
    let activated=worker.state==='activated';
    const changed=()=>{
      if(worker.state==='activated')activated=true;
      if(worker.state==='installing')show('installing','새 학습 화면을 준비하고 있어요. 현재 학습은 계속할 수 있어요.');
      else if(worker.state==='installed'&&seenController)show('installing','새 버전을 확인했어요. 적용을 준비하고 있어요.');
      else if(worker.state==='redundant'&&!activated&&!reloading&&!pending){if(navigator.onLine===false)show('idle','');else show('error','업데이트 연결이 지연됐어요. 현재 학습은 계속할 수 있어요. 다시 확인해 주세요.');}
    };
    worker.addEventListener('statechange',changed);changed();
  }
  async function check(){
    if(checking||!('serviceWorker'in navigator)||['localhost','127.0.0.1','::1'].includes(window.location.hostname))return false;
    checking=true;lastCheck=Date.now();
    const previousFailures=failures;
    try{
      if(!registration){
        registration=await navigator.serviceWorker.register('sw.js',{updateViaCache:'none'});
        registration.addEventListener('updatefound',()=>observe(registration.installing));
        observe(registration.installing);
      }
      await registration.update();
      if(registration.waiting)observe(registration.waiting);
      if(phase==='error'&&failures===previousFailures&&!registration.installing&&!pending)show('idle','');
      return true;
    }catch{
      if(!pending&&!reloading){if(navigator.onLine===false)show('idle','');else show('error','업데이트를 확인하지 못했어요. 현재 학습은 계속할 수 있어요. 연결 후 다시 확인해 주세요.');}
      return false;
    }finally{checking=false;}
  }
  window.AppUpdates={applyIfReady,check,getState:()=>({release,phase,detail,pending,reloading,checking})};
  if(!('serviceWorker'in navigator)||['localhost','127.0.0.1','::1'].includes(window.location.hostname))return;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if(reloading)return;
    // A first installation claims an already current document; it needs no reload.
    if(!seenController){seenController=true;show('idle','');return;}
    pending=true;applyIfReady();
  });
  window.addEventListener('online',()=>check());
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-lastCheck>60000)check();});
  check();
})();
