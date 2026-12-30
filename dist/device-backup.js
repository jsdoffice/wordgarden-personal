/* Full device backups. Legacy storage identifiers stay private for compatibility. */
(() => {
  'use strict';
  const KEYS=Object.freeze({state:'wordgarden-v1',resume:'jungboka-resume-v1',queue:'jungboka-audio-queue-v1',news:'jungboka-news-v1'});
  const TARGET='https://jvoca.onrender.com';
  const MOVE_READY=true;
  const MAX=9000000,encoder=new TextEncoder();
  const pages=new Set(['home','daily','words','everyday','translation','lab','pronunciation','review','news','stats','settings']);
  const readers=new Set(['words','everyday','translation','lab']);
  const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
  const number=v=>typeof v==='number'&&Number.isFinite(v);
  const must=(v,m='올바른 정단어 백업 파일을 선택해 주세요.')=>{if(!v)throw Error(m);};
  const bytes=v=>encoder.encode(JSON.stringify(v)).length;
  function safeTree(v){
    if(!v||typeof v!=='object')return;
    for(const k of Object.keys(v)){must(!['__proto__','prototype','constructor'].includes(k));safeTree(v[k]);}
  }
  function confusionsValid(rows,focus){
    const text=(value,max,required=false)=>typeof value==='string'&&value.length<=max&&(!required||value.trim().length>0);
    const count=(value,min=0)=>Number.isSafeInteger(value)&&value>=min&&value<=10000000;
    const time=value=>number(value)&&value>=0&&value<=8640000000000000;
    const phrase=value=>text(value,80,true)&&value.trim().split(/\s+/).length<=4&&/\p{Script=Latin}/u.test(value);
    const kinds=new Set(['transform','personal','dictation','collocation','legacy','newsTranslation']);
    must(object(rows)&&Object.keys(rows).length<=200);
    for(const [id,row]of Object.entries(rows)){
      must(/^cf:[a-z0-9]+$/.test(id)&&id.length<=180&&object(row)&&row.id===id&&phrase(row.wrong)&&phrase(row.correct)&&focus.has(row.focus));
      must(count(row.occurrences,1)&&time(row.createdAt)&&time(row.lastWrongAt)&&count(row.reviewAttempts)&&count(row.reviewCorrect)&&row.reviewCorrect<=row.reviewAttempts&&time(row.lastReviewAt)&&time(row.due)&&typeof row.lastReviewWrong==='boolean');
      must(Array.isArray(row.contexts)&&row.contexts.length>0&&row.contexts.length<=3);
      const keys=new Set();let retained=0;
      for(const c of row.contexts){
        must(object(c)&&text(c.key,180,true)&&/^cx:[a-z0-9]+$/.test(c.key)&&!keys.has(c.key));keys.add(c.key);
        if(c.queueSourceId!==undefined)must(text(c.queueSourceId,180,true));
        must(text(c.sourceId,180,true)&&text(c.sourceWordId,180)&&text(c.sourceWord,60)&&kinds.has(c.sourceKind)&&text(c.english,2000,true)&&text(c.korean,2000)&&text(c.question,2000,true)&&text(c.sourceAnswer,2000,true)&&text(c.submittedAnswer,2000,true)&&text(c.explanation,2000)&&Number.isInteger(c.level)&&c.level>=1&&c.level<=5&&time(c.capturedAt)&&count(c.count,1));
        retained+=c.count;must(Array.isArray(c.sourceRefs)&&c.sourceRefs.length<=8);
        for(const ref of c.sourceRefs){
          must(object(ref)&&text(ref.url,2048,true)&&text(ref.publisher,120)&&text(ref.name,240)&&text(ref.usage,240));
          let url;try{url=new URL(ref.url);}catch{must(false);}must(url.protocol==='https:'&&!url.username&&!url.password);
        }
      }
      must(retained<=row.occurrences);
    }
  }
  function stateValid(d){
    must(object(d)&&Array.isArray(d.custom)&&object(d.progress)&&object(d.history)&&[5,10,15,20].includes(d.goal)&&typeof d.sound==='boolean');
    must(bytes(d)<=5000000);safeTree(d);
    if(d.wordAnswerMode!==undefined)must(['typing','choice','mixed'].includes(d.wordAnswerMode));
    if(d.sentenceAnswerMode!==undefined)must(['cards','typing'].includes(d.sentenceAnswerMode));
    if(d.sentenceLevel!==undefined)must(Number.isInteger(d.sentenceLevel)&&d.sentenceLevel>=0&&d.sentenceLevel<=5);
    if(d.daily!==undefined){
      must(object(d.daily));
      for(const [date,lesson]of Object.entries(d.daily)){
        must(/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date))&&DailyEngine.valid(lesson),'데일리 학습 기록을 확인해 주세요.');
      }
    }
    if(d.workouts!==undefined){
      const w=d.workouts,focus=new Set(['tense','number','articles','prepositions','collocation','vocabulary','listening','reading','other']);
      must(object(w)&&w.version===1&&object(w.progress)&&Array.isArray(w.attempts)&&w.attempts.length<=500&&object(w.newsLessons)&&object(w.settings));
      must(['gap','full'].includes(w.settings.dictationMode)&&Number.isInteger(w.settings.level)&&w.settings.level>=0&&w.settings.level<=5);
      for(const [id,p]of Object.entries(w.progress))must(id.length>0&&id.length<=240&&object(p)&&Number.isInteger(p.attempts)&&p.attempts>=1&&Number.isInteger(p.correct)&&p.correct>=0&&p.correct<=p.attempts&&typeof p.lastWrong==='boolean'&&number(p.lastAttempt)&&p.lastAttempt>=0&&number(p.due)&&p.due>=0&&Number.isInteger(p.streak)&&p.streak>=0&&focus.has(p.focus)&&typeof p.kind==='string'&&p.kind.length<=40);
      for(const a of w.attempts)must(object(a)&&typeof a.id==='string'&&a.id.length>0&&a.id.length<=240&&focus.has(a.focus)&&typeof a.kind==='string'&&a.kind.length<=40&&typeof a.correct==='boolean'&&number(a.at)&&a.at>=0);
      for(const a of w.attempts)if(a.confusionId!==undefined||a.confusionContextKey!==undefined)must(typeof a.confusionId==='string'&&a.confusionId.length<=180&&/^cf:[a-z0-9]+$/.test(a.confusionId)&&typeof a.confusionContextKey==='string'&&a.confusionContextKey.length<=180&&/^cx:[a-z0-9]+$/.test(a.confusionContextKey));
      for(const [id,n]of Object.entries(w.newsLessons))must(id.length>0&&id.length<=180&&object(n)&&number(n.completedAt)&&n.completedAt>=0&&Number.isInteger(n.correct)&&Number.isInteger(n.graded)&&Number.isInteger(n.steps)&&n.correct>=0&&n.correct<=n.graded&&n.graded<=n.steps&&n.steps<=100);
      if(w.confusions!==undefined)confusionsValid(w.confusions,focus);
    }
    for(const w of d.custom)must(object(w)&&typeof w.id==='string'&&w.id.startsWith('c')&&['word','meaning','sentence','translation','category'].every(k=>typeof w[k]==='string')&&w.word.trim()&&w.word.length<=60);
    for(const p of Object.values(d.progress))must(object(p)&&Number.isInteger(p.level)&&p.level>=0&&p.level<=7&&[p.due,p.attempts,p.correct].every(number)&&p.correct<=p.attempts&&p.correct>=0);
    for(const [key,v]of Object.entries(d.history)){
      must(/^\d{4}-\d{2}-\d{2}$/.test(key)&&object(v)&&[v.total,v.correct].every(Number.isInteger)&&v.total>=0&&v.correct>=0&&v.correct<=v.total);
      for(const k of ['translationTotal','translationCorrect','typingTotal','typingCorrect','everydayTotal','everydayCorrect','everydayTypingTotal','everydayTypingCorrect'])if(v[k]!==undefined)must(Number.isInteger(v[k])&&v[k]>=0&&v[k]<=v.total);
      must((v.translationCorrect||0)<=(v.translationTotal||0)&&(v.typingCorrect||0)<=(v.typingTotal||0)&&(v.typingTotal||0)<=(v.translationTotal||0));
      if(v.workoutTotal!==undefined||v.workoutCorrect!==undefined){
        const wt=v.workoutTotal,wc=v.workoutCorrect,nonTranslation=v.total-(v.translationTotal||0),nonTranslationCorrect=v.correct-(v.translationCorrect||0);
        must(Number.isInteger(wt)&&Number.isInteger(wc)&&wt>=0&&wc>=0&&wc<=wt&&wt<=nonTranslation&&wc<=nonTranslationCorrect&&wt-wc<=nonTranslation-nonTranslationCorrect);
      }
      const et=v.everydayTotal||0,ec=v.everydayCorrect||0,ett=v.everydayTypingTotal||0,etc=v.everydayTypingCorrect||0,tr=v.translationTotal||0,tc=v.translationCorrect||0,tt=v.typingTotal||0,ttc=v.typingCorrect||0;
      const parts=[[et-ett,ec-etc],[ett,etc],[tr-et-tt+ett,tc-ec-ttc+etc],[tt-ett,ttc-etc],[v.total-tr,v.correct-tc]];
      must(et<=tr&&ec<=tc&&ett<=tt&&etc<=ttc&&parts.every(([total,correct])=>total>=0&&correct>=0&&correct<=total));
    }
  }
  function refValid(r){
    if(!Array.isArray(r))return false;
    if(r[0]==='n')return r.length===3&&typeof r[1]==='string'&&/^news:[a-z0-9-]+:s[0-9]+$/.test(r[1])&&r[1].length<=180&&typeof r[2]==='string'&&r[2].length>0&&r[2].length<=4000;
    if(r[0]==='r')return r.length===2&&typeof r[1]==='string'&&/^(?:tr\d{4}|everyday-\d{4})$/.test(r[1]);
    if(r[0]==='w'||r[0]==='l')return r.length===3&&typeof r[1]==='string'&&r[1].length>0&&r[1].length<=180&&Number.isInteger(r[2])&&r[2]>=-1&&r[2]<=100;
    return r[0]==='t'&&r.length===5&&typeof r[1]==='string'&&r[1].trim().length>0&&r[1].length<=4000&&typeof r[2]==='string'&&/^[a-z]{2,3}(?:-[a-z0-9]{2,8}){0,2}$/i.test(r[2])&&number(r[3])&&r[3]>=.5&&r[3]<=2&&typeof r[4]==='string'&&r[4].length<=180;
  }
  function deviceValid(d){
    must(object(d)&&Object.keys(d).every(k=>['resume','queue','news'].includes(k)));safeTree(d);
    const {resume:r,queue:q,news:n}=d;
    for(const v of [r,q,n])must(v===null||object(v));
    if(r){
      must(bytes(r)<100000&&r.version===1&&pages.has(r.page)&&object(r.readers)&&Object.keys(r.readers).every(k=>readers.has(k)));
      for(const v of Object.values(r.readers))must(object(v)&&JSON.stringify(v).length<12000);
      must(r.audio===null||object(r.audio));
      if(r.audio){const a=r.audio;
        must(typeof a.queueId==='string'&&a.queueId.length>0&&a.queueId.length<=180&&Number.isInteger(a.index)&&a.index>=0&&['loading','playing','paused','stopped','error'].includes(a.phase)&&a.panelOpen===true&&pages.has(a.sourcePage)&&typeof a.title==='string'&&a.title.length<=160&&typeof a.repeatAll==='boolean'&&typeof a.pendingAdvance==='boolean'&&[a.elapsed,a.duration,a.currentTime].every(v=>number(v)&&v>=0&&v<=86400)&&number(a.rate)&&a.rate>=.5&&a.rate<=2);
        if(a.newsRevision!==undefined)must(typeof a.newsRevision==='string'&&/^[a-f0-9]{64}$/.test(a.newsRevision));
      }
    }
    if(q)must(bytes(q)<3000000&&q.version===1&&typeof q.id==='string'&&q.id.length>0&&q.id.length<=180&&Array.isArray(q.rows)&&q.rows.length>0&&q.rows.length<=60000&&q.rows.every(refValid));
    if(r?.audio)must(q&&r.audio.queueId===q.id&&r.audio.index<q.rows.length);
    else must(q===null);
    if(n){must(bytes(n)<12000&&(n.articleId===null||typeof n.articleId==='string'&&n.articleId.length<=180)&&(n.sentenceId===null||typeof n.sentenceId==='string'&&/^s[0-9]+$/.test(n.sentenceId))&&[n.englishTop,n.koreanTop,n.listTop].every(v=>number(v)&&v>=0&&v<=10000000)&&typeof n.followAudio==='boolean');}
  }
  function parse(value){
    if(typeof value==='string'){must(encoder.encode(value).length<=MAX);value=JSON.parse(value);}
    must(object(value)&&bytes(value)<=MAX);safeTree(value);
    const legacy=value.version===1&&['wordgarden','jvoca'].includes(value.format);
    must(legacy||value.version===2&&value.format==='jvoca');stateValid(value.data);
    const input=legacy?{}:value.device;must(object(input));
    const device={resume:input.resume??null,queue:input.queue??null,news:input.news??null};
    must(Object.keys(input).every(k=>['resume','queue','news'].includes(k)));deviceValid(device);
    return JSON.parse(JSON.stringify({format:'jvoca',version:2,data:value.data,device}));
  }
  function read(key){const value=localStorage.getItem(key);return value===null?null:JSON.parse(value);}
  function exportData(state){
    if(window.MenuAudio?.getState?.().active&&window.MenuAudio?.checkpoint&&window.MenuAudio.checkpoint()===false)throw Error('재생 위치를 준비하고 있어요. 잠시 후 다시 백업해 주세요.');
    const data=state??read(KEYS.state)??{progress:{},history:{},custom:[],goal:10,sound:true};
    const resume=read(KEYS.resume),queue=resume?.audio?read(KEYS.queue):null,news=read(KEYS.news);
    return parse({format:'jvoca',version:2,data,device:{resume,queue,news}});
  }
  function restore(snapshot){
    const valid=parse(snapshot),prior=Object.fromEntries(Object.values(KEYS).map(key=>[key,localStorage.getItem(key)]));
    const values={[KEYS.state]:JSON.stringify(valid.data),...Object.fromEntries(['resume','queue','news'].map(name=>[KEYS[name],valid.device[name]===null?null:JSON.stringify(valid.device[name])]))};
    try{for(const [key,value]of Object.entries(values)){if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,value);}return true;}
    catch(error){
      try{for(const key of Object.values(KEYS))localStorage.removeItem(key);for(const [key,value]of Object.entries(prior))if(value!==null)localStorage.setItem(key,value);}
      catch{throw Error('가져오기를 완료하지 못했어요. 원래 백업 파일을 보관하고 다시 시도해 주세요.');}
      throw Error('가져오기를 적용하지 못해 기존 기록을 유지했어요. 저장 공간을 확인해 주세요.');
    }
  }
  function hasRecords(){return Object.values(KEYS).some(key=>localStorage.getItem(key)!==null);}
  function download(state){
    const payload=exportData(state),blob=new Blob([JSON.stringify(payload)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
    const now=new Date(),date=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');a.href=url;a.download='jvoca-'+date+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return payload;
  }
  function offerMove(page){
    if(!MOVE_READY||location.origin===TARGET||page!=='settings')return;
    const main=document.querySelector('#main');if(!main||main.querySelector('[data-site-move]'))return;
    const section=document.createElement('section');section.className='card';section.dataset.siteMove='';
    const text=document.createElement('p');text.textContent='정단어의 새 주소로 학습 기록과 마지막 재생 위치를 옮길 수 있어요.';
    const link=document.createElement('a');link.href='move.html';link.className='secondary';link.textContent='새 주소로 기록 옮기기';section.append(text,link);main.querySelector('.settings')?.prepend(section);
  }
  window.DeviceBackup=Object.freeze({exportData,parse,restore,hasRecords,download,offerMove,maxBytes:MAX,keys:KEYS,targetOrigin:TARGET,moveReady:MOVE_READY});
})();
