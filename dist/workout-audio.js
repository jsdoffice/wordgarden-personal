/* Answer-safe listening practice: recorded sentence segments first, device voice fallback. */
window.WorkoutAudio = (() => {
  'use strict';
  let audio=null,run=0,timer=null,utterance=null,manifests=null,loading=null,textIndex=null;
  const key=text=>String(text||'').normalize('NFC').replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim().toLowerCase();
  const notices=message=>{if(typeof toast==='function')toast(message);};
  function prepare(){
    if(manifests)return Promise.resolve(manifests);
    if(!loading)loading=Promise.all(['translation-audio-v5.json','everyday-audio.json','news-audio.json'].map(file=>fetch(file).then(r=>{if(!r.ok)throw Error('Audio unavailable');return r.json();}))).then(([translation,everyday,news])=>{
      const clips=new Map();
      for(const [id,clip]of Object.entries(translation.clips||{}))clips.set(id,clip);
      for(const [id,clip]of Object.entries(everyday.clips||{}))clips.set(id,clip);
      for(const cue of news.cues||[]){const article=news.articles?.[cue.articleId];if(article)clips.set(cue.id,{src:article.src,start:cue.articleStart,end:cue.articleEnd});}
      manifests=clips;return clips;
    }).catch(()=>null).finally(()=>{loading=null;});
    return loading;
  }
  function stop(){
    window.StudyPlayback?.release('workout');
    ++run;clearInterval(timer);timer=null;
    if(audio){audio.pause();audio.removeAttribute('src');audio.load();audio.onended=audio.onerror=audio.onloadedmetadata=audio.onseeked=null;}
    if(utterance&&'speechSynthesis'in window)speechSynthesis.cancel();utterance=null;
  }
  function device(text,token){
    if(!('speechSynthesis'in window)||!window.SpeechSynthesisUtterance){notices('이 기기에서 음성을 재생할 수 없어요.');return false;}
    speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);utterance=u;u.lang='en-US';u.rate=.85;
    const voices=speechSynthesis.getVoices?.()||[];u.voice=voices.find(v=>v.lang==='en-US')||null;
    u.onend=()=>{if(token===run){utterance=null;window.StudyPlayback?.release('workout');}};
    u.onerror=()=>{if(token===run){u.onend();notices('기기 음성을 재생하지 못했어요. 다시 눌러 주세요.');}};
    window.StudyPlayback?.begin('workout',true);
    try{speechSynthesis.speak(u);return true;}catch{u.onerror();return false;}
  }
  async function play(item){
    stop();window.MenuAudio?.stop?.();window.MenuAudio?.closePanel?.(false);
    const token=run,text=String(item?.english||item?.sentence||'').trim();if(!text)return false;
    let sourceId=String(item.audioSourceId||item.sourceId||item.id||'').replace(/^tt(?=\d{4})/,'tr').replace(/^(?:ec|et)(?=\d{4})/,'everyday-');
    if(!textIndex)textIndex=new Map([...(window.EVERYDAY_BANK||[]),...(window.TRANSLATION_BANK||[])].map(row=>[key(row.english),row]));
    let source=(window.EVERYDAY_BANK||[]).find(row=>row.id===sourceId)||(window.TRANSLATION_BANK||[]).find(row=>row.id===sourceId);
    if(!/^news:/.test(sourceId)&&(!source||key(source.english)!==key(text))){source=textIndex.get(key(text));if(source)sourceId=source.id;}
    // Source ids are used only when the text is still the recorded sentence.
    const verified=/^news:/.test(sourceId)||source&&key(source.english)===key(text);
    const clip=verified?manifests?.get(sourceId):null;
    if(!clip){prepare();return device(text,token);}
    try{
      if(!/^audio\/[a-zA-Z0-9_-]+\.m4a$/.test(clip.src)||!Number.isFinite(clip.start)||!Number.isFinite(clip.end)||clip.end<=clip.start)throw Error('Invalid clip');
      if(!audio){audio=new Audio();audio.preload='auto';}
      const current=audio;current.src=clip.src;current.load();
      let positioning=true,started=false,mediaError=false;
      const position=()=>{if(token!==run)return;try{current.currentTime=clip.start;positioning=false;}catch{}};
      if(current.readyState>=1)position();else current.onloadedmetadata=position;
      current.onended=()=>{if(token===run)stop();};
      current.onerror=()=>{
        if(token!==run)return;
        mediaError=true;
        // Before play settles, let its result report the fallback to the caller.
        // A later streaming error needs an immediate switch to the device voice.
        if(started){stop();device(text,run);}
      };
      timer=setInterval(()=>{if(token!==run)return;if(!positioning&&current.currentTime>=clip.end-.025)stop();},35);
      window.StudyPlayback?.begin('workout');
      await current.play();
      if(token!==run)return false;
      if(mediaError){stop();return device(text,run);}
      started=true;
      if(positioning&&current.readyState>=1)position();return true;
    }catch{if(token!==run)return false;stop();return device(text,run);}
  }
  prepare();window.addEventListener('pagehide',stop);
  return Object.freeze({play,stop,prepare});
})();
