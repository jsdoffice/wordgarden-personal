/* Request the media route only while playing a lesson. Do not change the
   device volume or the microphone permissions. News manages its own session. */
window.StudyPlayback=(()=>{
  'use strict';
  const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||
    (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  let owner='',previous=null,primer=null;
  function release(source){
    if(source!==owner)return;
    owner='';
    if(primer&&!primer.paused)primer.pause();
    try{
      const session=navigator.audioSession;
      if(previous!==null&&session?.type==='playback')session.type=previous;
    }catch{}
    previous=null;
  }
  function prime(){
    // Older iOS WebKit lacks AudioSession. Ask for the HTML media route in
    // the original tap using 120 ms of silent PCM. Never loop or delay speech.
    if(!ios||navigator.userActivation?.isActive===false)return;
    try{
      if(!primer){
        const size=960,bytes=new Uint8Array(44+size),view=new DataView(bytes.buffer);
        bytes.set([82,73,70,70,0,0,0,0,87,65,86,69,102,109,116,32,16,0,0,0,1,0,1,0,
                   64,31,0,0,64,31,0,0,1,0,8,0,100,97,116,97]);
        view.setUint32(4,size+36,true);view.setUint32(40,size,true);bytes.fill(128,44);
        primer=new Audio('data:audio/wav;base64,'+btoa(String.fromCharCode(...bytes)));
        primer.setAttribute('playsinline','');
      }
      primer.currentTime=0;
      primer.play()?.catch(()=>{});
    }catch{}
  }
  function begin(source,speech=false){
    if(!ios)return;
    if(owner&&owner!==source)release(owner);
    owner=source;
    try{
      const session=navigator.audioSession;
      if(session){
        if(previous===null)previous=session.type||'auto';
        if(session.type!=='playback')session.type='playback';
        if(session.type==='playback')return;
      }
    }catch{}
    if(speech)prime();
  }
  function beforeCapture(){
    if(!ios)return;
    if(owner)release(owner);
    try{
      const session=navigator.audioSession;
      if(session?.type==='playback')session.type='auto';
    }catch{}
  }
  window.addEventListener('pagehide',()=>{if(owner)release(owner);});
  return Object.freeze({begin,release,beforeCapture});
})();
