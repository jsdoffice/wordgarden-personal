/* Continuous native media for news: no sentence timers or background source swaps. */
(() => {
  'use strict';
  if(window.NewsAudio)return;
  const CONTENT='452f3b9bf287b6e2539b913dd849da27893018c6efdd6d6fa0d2e361bcc22e68';
  let manifest=null,canonical=null,articleTitles=null,request=null,audio=null,queue=[],cues=[],track=null,index=0,phase='idle',repeat=false,intent=false,message='',pendingTime=null,session=0,playTicket=0,ended=false,oldSessionType=null,ownsSession=false,metadataStamp='';
  const listeners=new Set();
  const number=value=>typeof value==='number'&&Number.isFinite(value);
  function path(value){return typeof value==='string'&&/^audio\/news-[a-z0-9-]+\.m4a$/.test(value)&&!value.includes('..');}
  function validTrack(row){return row&&path(row.src)&&number(row.duration)&&row.duration>0&&Number.isInteger(row.bytes)&&row.bytes>0&&/^[a-f0-9]{64}$/.test(row.sha256);}
  async function load(){
    if(manifest)return manifest;
    if(!request)request=(async()=>{
      const [m,d]=await Promise.all([fetch('./news-audio.json'),fetch('./news-data.json')]);
      if(!m.ok||!d.ok)throw Error('news audio unavailable');
      const value=await m.json(),text=await d.text();
      const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))].map(b=>b.toString(16).padStart(2,'0')).join('');
      if(value?.version!==1||value.contentSha256!==CONTENT||digest!==CONTENT||!validTrack(value.all)||!value.articles||!Array.isArray(value.cues))throw Error('news audio revision mismatch');
      const data=JSON.parse(text),items=[],titles=new Map();
      if(!Array.isArray(data.articles)||data.articles.length!==20)throw Error('news corpus invalid');
      for(const article of data.articles){
        if(!validTrack(value.articles[article.id]))throw Error('news article audio unavailable');
        titles.set(article.id,article.title);
        for(const sentence of article.sentences)items.push({id:'news:'+article.id+':'+sentence.id,articleId:article.id,sentenceId:sentence.id,english:sentence.en,tts:false,lang:'en-US',audioOwnerPage:'news',audioOwnerId:'news:'+article.id+':'+sentence.id});
      }
      if(items.length!==1274||value.cues.length!==items.length)throw Error('news cue count mismatch');
      let previous=0;const ids=new Set(),articleTimes=new Map();
      for(let i=0;i<items.length;i++){
        const cue=value.cues[i],item=items[i],article=value.articles[item.articleId];
        if(cue.id!==item.id||cue.articleId!==item.articleId||cue.sentenceId!==item.sentenceId||ids.has(cue.id)||![cue.start,cue.end,cue.articleStart,cue.articleEnd].every(number)||cue.start<0||cue.start<previous||cue.end<=cue.start||cue.end>value.all.duration+.15||cue.articleStart<0||cue.articleStart<(articleTimes.get(item.articleId)||0)||cue.articleEnd<=cue.articleStart||cue.articleEnd>article.duration+.15)throw Error('news cue timeline invalid');
        ids.add(cue.id);previous=cue.end;articleTimes.set(item.articleId,cue.articleEnd);
      }
      canonical=new Map(items.map((item,i)=>[item.id,{item,cue:value.cues[i]}]));articleTitles=titles;manifest=value;return value;
    })().catch(error=>{request=null;throw error;});
    return request;
  }
  function available(){return Boolean(manifest);}
  function canonicalRow(id,text){const row=canonical?.get(id);return row&&(!text||row.item.english===text)?{...row.item}:null;}
  function scope(rows){
    if(!manifest||!Array.isArray(rows)||!rows.length)return null;
    const selected=rows.map(row=>canonical.get(row.id));
    if(selected.some((row,i)=>!row||row.item.english!==rows[i].english))return null;
    const all=[...canonical.values()];
    if(selected.length===all.length&&selected.every((row,i)=>row===all[i]))return{track:manifest.all,cues:selected.map(row=>({...row.cue,start:row.cue.start,end:row.cue.end})),articleId:null};
    const id=selected[0].item.articleId,article=all.filter(row=>row.item.articleId===id);
    if(selected.length===article.length&&selected.every((row,i)=>row===article[i]))return{track:manifest.articles[id],cues:selected.map(row=>({...row.cue,start:row.cue.articleStart,end:row.cue.articleEnd})),articleId:id};
    return null;
  }
  function position(){return pendingTime??Math.max(0,number(audio?.currentTime)?audio.currentTime:0);}
  function align(){
    if(!cues.length)return;
    const time=position();let lo=0,hi=cues.length-1;
    while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(cues[mid].start<=time)lo=mid;else hi=mid-1;}index=lo;
    if(phase==='playing'&&audio?.paused&&!audio.ended){phase='paused';intent=false;}
  }
  function state(){
    align();const cue=cues[index],time=position();
    return{queue,index,item:queue[index]||null,phase,playing:phase==='playing',paused:phase==='paused',repeat,ended,message,currentTime:time,elapsed:cue?Math.max(0,Math.min(time-cue.start,cue.end-cue.start)):0,duration:cue?cue.end-cue.start:0,trackDuration:track?.duration||0,rate:audio?.playbackRate||1,positioned:pendingTime===null,revision:manifest?.all.sha256||''};
  }
  function mediaState(){
    if(!ownsSession||!navigator.mediaSession)return;
    const item=queue[index],cue=cues[index],stamp=track?.src+':'+item?.id+':'+queue.length;
    if(item&&metadataStamp!==stamp&&typeof MediaMetadata==='function')try{
      navigator.mediaSession.metadata=new MediaMetadata({title:item.english,artist:'정단어 · '+(cues.length===1274?'뉴스 전체':'이 기사')+' · '+(index+1)+'/'+queue.length,album:articleTitles?.get(cue?.articleId)||'뉴스 듣기',artwork:[192,512].map(size=>({src:new URL('icon-'+size+'.png',document.baseURI).href,sizes:size+'x'+size,type:'image/png'}))});
      metadataStamp=stamp;
    }catch{}
    try{navigator.mediaSession.playbackState=phase==='playing'?'playing':phase==='paused'?'paused':'none';}catch{}
    if(track&&typeof navigator.mediaSession.setPositionState==='function')try{navigator.mediaSession.setPositionState({duration:track.duration,playbackRate:audio?.playbackRate||1,position:Math.min(track.duration,position())});}catch{}
  }
  function emit(){const value=state();mediaState();for(const listener of [...listeners])try{listener(value);}catch{}}
  function ownMedia(){
    if(navigator.audioSession&&!ownsSession)try{oldSessionType=navigator.audioSession.type;navigator.audioSession.type='playback';}catch{}
    ownsSession=true;
    if(!navigator.mediaSession)return;
    const target=audio,token=session;
    const active=action=>event=>{
      if(!ownsSession||audio!==target||session!==token||!queue.length)return;
      reconcile();
      if(!ownsSession||audio!==target||session!==token||!queue.length)return;
      return action(event||{});
    };
    // Expose sentence previous/next, without competing fixed-second skip commands.
    const actions={play:()=>window.MenuAudio?.play(),pause:()=>window.MenuAudio?.pause(),nexttrack:()=>window.MenuAudio?.step(1),previoustrack:()=>window.MenuAudio?.step(-1),seekto:event=>seekTime(event.seekTime),seekbackward:null,seekforward:null};
    for(const [name,action]of Object.entries(actions))try{navigator.mediaSession.setActionHandler(name,action?active(action):null);}catch{}
    mediaState();
  }
  function releaseMedia(){
    if(!ownsSession)return;ownsSession=false;metadataStamp='';
    if(navigator.mediaSession){for(const name of ['play','pause','nexttrack','previoustrack','seekto','seekbackward','seekforward'])try{navigator.mediaSession.setActionHandler(name,null);}catch{}try{navigator.mediaSession.playbackState='none';navigator.mediaSession.metadata=null;}catch{}}
    if(navigator.audioSession&&oldSessionType!==null)try{navigator.audioSession.type=oldSessionType;}catch{}oldSessionType=null;
  }
  function fail(note){++playTicket;intent=false;pendingTime=null;phase='error';message=note;try{audio?.pause();}catch{}emit();}
  function applySeek(){
    if(!audio||pendingTime===null||audio.readyState<1)return;
    try{audio.currentTime=pendingTime;if(number(audio.currentTime)&&Math.abs(audio.currentTime-pendingTime)<.2)pendingTime=null;}catch{}
  }
  function create(){
    const token=++session,a=document.createElement('audio');audio=a;a.preload='auto';a.setAttribute('playsinline','');a.setAttribute('aria-hidden','true');a.hidden=true;document.body.append(a);
    const current=()=>audio===a&&token===session;
    a.addEventListener('loadedmetadata',()=>{if(!current())return;applySeek();emit();});
    a.addEventListener('seeked',()=>{if(!current())return;if(pendingTime!==null&&Math.abs(a.currentTime-pendingTime)<.2)pendingTime=null;emit();});
    a.addEventListener('timeupdate',()=>{if(current())emit();});
    a.addEventListener('playing',()=>{if(!current())return;if(!intent){a.pause();return;}phase='playing';message='';ended=false;applySeek();emit();});
    a.addEventListener('play',()=>{if(current()&&!intent)a.pause();});
    a.addEventListener('pause',()=>{if(!current()||!a.paused||a.ended||phase==='idle'||phase==='stopped'||phase==='error')return;phase='paused';intent=false;emit();});
    a.addEventListener('waiting',()=>{if(current()&&intent){phase='loading';emit();}});
    a.addEventListener('ended',()=>{if(!current())return;intent=false;ended=true;phase=repeat?'paused':'stopped';message=repeat?'음성 재생이 중단됐어요. 재생을 다시 눌러 주세요.':'';emit();});
    a.addEventListener('error',()=>{if(current())fail('뉴스 음성 연결이 끊겼어요. 인터넷 연결 후 다시 재생해 주세요.');});
    return a;
  }
  function discard(){++session;++playTicket;const prior=audio;audio=null;if(prior){try{prior.pause();prior.removeAttribute('src');prior.load();prior.remove();}catch{}}}
  function start(rows,at=0,options={}){
    const selected=scope(rows);if(!selected)return false;
    discard();queue=rows;cues=selected.cues;track=selected.track;index=Math.max(0,Math.min(Number(at)||0,queue.length-1));repeat=Boolean(options.repeat);ended=false;message='';
    const cue=cues[index],saved=options.revision===manifest.all.sha256&&number(options.currentTime)?options.currentTime:null;
    pendingTime=saved!==null?Math.max(0,Math.min(saved,track.duration-.01)):cue.start+Math.max(0,Math.min(Number(options.elapsed)||0,cue.end-cue.start-.01));
    phase=options.paused?'paused':'loading';intent=!options.paused;
    const a=create();a.loop=repeat;a.playbackRate=number(options.rate)?options.rate:1;a.src=new URL(track.src,document.baseURI).href;
    applySeek();
    if(options.paused){a.load();emit();return true;}
    playNative();return true;
  }
  function playNative(){
    if(!audio||!queue.length)return false;
    const a=audio,token=session,ticket=++playTicket;intent=true;phase='loading';message='';ended=false;applySeek();ownMedia();
    // Keep this call synchronous with the user's tap, including initial metadata loading.
    let promise;try{promise=a.play();}catch(error){fail('뉴스 음성을 재생할 수 없어요. 재생을 다시 눌러 주세요.');return false;}
    Promise.resolve(promise).then(()=>{if(audio!==a||session!==token||ticket!==playTicket)return;if(!intent){a.pause();return;}if(!a.paused){phase='playing';message='';emit();}}).catch(error=>{if(audio!==a||session!==token||ticket!==playTicket)return;fail(error?.name==='NotAllowedError'?'재생 버튼을 한 번 더 눌러 뉴스 음성을 시작해 주세요.':'뉴스 음성 연결이 끊겼어요. 인터넷 연결 후 다시 재생해 주세요.');});
    emit();return true;
  }
  function pause(){if(!audio)return false;++playTicket;intent=false;phase='paused';try{audio.pause();}catch{}emit();return true;}
  function resume(){if(!audio)return false;return playNative();}
  function seekTime(time,play=false){if(!audio||!number(time))return false;pendingTime=Math.max(0,Math.min(time,Math.max(0,track.duration-.01)));applySeek();if(play)return playNative();emit();return true;}
  function step(delta){align();const direction=Math.sign(Number(delta)||0);if(!direction||!queue.length||!repeat&&(index+direction<0||index+direction>=queue.length))return false;index=(index+direction+queue.length)%queue.length;return seekTime(cues[index].start,true);}
  function setRepeat(value){repeat=Boolean(value);if(audio)audio.loop=repeat;emit();}
  function reconcile(){if(audio){if(audio.error){fail('뉴스 음성 연결을 확인해 주세요. 재생을 다시 눌러 주세요.');return;}if(phase==='playing'&&audio.paused){phase='paused';intent=false;}else if(intent&&!audio.paused)phase='playing';emit();}}
  function stop(){discard();releaseMedia();queue=[];cues=[];track=null;index=0;phase='idle';intent=false;pendingTime=null;message='';ended=false;emit();}
  window.NewsAudio={load,available,canonicalRow,start,pause,resume,step,setRepeat,seekTime,reconcile,stop,getState:state,contentHash:()=>manifest?.contentSha256||CONTENT,mediaRevision:()=>manifest?.all.sha256||null,subscribe(fn){listeners.add(fn);fn(state());return()=>listeners.delete(fn);}};
})();
