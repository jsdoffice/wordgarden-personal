/* Pure daily lesson rules. All dates represent the Seoul calendar. */
globalThis.DailyEngine = (() => {
  'use strict';
  const DAY=86400000, SIZE=20;
  const dateKey=(time=Date.now())=>new Date(time+9*3600000).toISOString().slice(0,10);
  const shift=(key,days)=>new Date(Date.parse(key+'T00:00:00Z')+days*DAY).toISOString().slice(0,10);
  const indices=()=>Array.from({length:SIZE},(_,i)=>i);
  function shuffle(list,key){
    let h=1;
    for(const c of key) h=(Math.imul(h,31)+c.charCodeAt(0))>>>0;
    const out=list.slice();
    for(let i=out.length-1;i>0;i--){
      h=(Math.imul(h,1664525)+1013904223)>>>0;
      const j=Math.floor((h/4294967296)*(i+1));
      [out[i],out[j]]=[out[j],out[i]];
    }
    return out;
  }
  // A date stores one current routine and a flat list of its completed predecessors.
  // Old backups have only the current routine.
  const routines=s=>s?[...(s.previous||[]),s]:[];
  const completed=s=>(s?.previous?.length||0)+Number(s?.stage===3);
  const hasStamp=s=>completed(s)>0;
  // Derive the number from saved completions, including pre-upgrade backups.
  // A preview, an unfinished lesson and a skipped date never consume a number.
  function routineNumber(logs,key,index=logs[key]?.previous?.length||0){
    let number=index+1;
    for(const day of Object.keys(logs))if(day<key)number+=completed(logs[day]);
    return number;
  }
  // Look past idle dates and untouched previews, never past a completed set.
  // Keep earlier completions on their own date. Only the open set travels.
  function resume(logs,key){
    if(logs[key]?.tries||completed(logs[key]))return null;
    let latest='';
    for(const day of Object.keys(logs)){
      if(day<key&&day>latest&&(logs[day]?.tries||completed(logs[day])))latest=day;
    }
    const saved=logs[latest];
    if(!saved?.tries||saved.stage===3||!valid(saved))return null;
    const {previous,...pending}=saved;
    return {...pending,startedOn:pending.startedOn||latest,carriedTries:pending.tries};
  }
  function yesterdayWords(logs,key){
    const words=new Set();
    for(const routine of routines(logs[shift(key,-1)])){
      if(routine.tries)for(const word of routine.words)words.add(word);
    }
    return words;
  }
  const limits=[5,5,4,6];
  function select(bank,logs,studied,key){
    const recent=new Map(),excluded=yesterdayWords(logs,key);
    let sequence=0;
    for(const day of Object.keys(logs).sort()){
      if(day>key)break;
      for(const routine of routines(logs[day])){
        if(!routine.tries)continue;
        sequence++;
        for(const word of routine.words)recent.set(word,sequence);
      }
    }
    const fresh=[],known=[],review=[];
    for(const word of bank.keys()){
      // This also applies after the first 3,500 words, during review.
      if(excluded.has(word))continue;
      (recent.has(word)?review:studied.has(word)?known:fresh).push(word);
    }
    review.sort((a,b)=>recent.get(a)-recent.get(b));
    const words=[],glosses=new Set(),sentences=new Set(),remaining=limits.slice();
    // Keep level quotas even with earlier study history. Only revisit a level's
    // oldest words once no unassigned words in that level remain.
    for(const pool of [fresh,known,review]){
      if(words.length===SIZE)break;
      for(const strict of [true,false]){
        if(words.length===SIZE)break;
        for(const word of pool){
          const row=bank.get(word),i=row.level-1;
          if(!remaining[i]||words.includes(word))continue;
          const gloss=row.ko.split(/[,;·(]/)[0].trim();
          if(strict&&(glosses.has(gloss)||sentences.has(row.en)))continue;
          remaining[i]--;glosses.add(gloss);sentences.add(row.en);words.push(word);
          if(words.length===SIZE)break;
        }
      }
    }
    if(words.length!==SIZE)return null;
    const repeats=words.filter(w=>recent.has(w)||studied.has(w)).length;
    return {words,stage:0,round:0,order:indices(),pos:0,miss:[],errors:[[],[],[]],tries:0,repeats,curriculum:83};
  }
  function nextRoutine(bank,logs,studied,key){
    const current=logs[key];
    if(!valid(current)||current.stage!==3)return null;
    const {previous=[],...finished}=current;
    const next=select(bank,logs,studied,key);
    return next&&{...next,previous:[...previous,finished]};
  }
  function valid(s){
    return Boolean(validSet(s)&&(s.previous===undefined||Array.isArray(s.previous)&&
      s.previous.every(p=>validSet(p)&&p.stage===3&&p.previous===undefined)));
  }
  function validSet(s){
    const ints=a=>Array.isArray(a)&&a.length<=SIZE&&new Set(a).size===a.length&&a.every(x=>Number.isInteger(x)&&x>=0&&x<SIZE);
    return s&&Array.isArray(s.words)&&s.words.length===SIZE&&new Set(s.words).size===SIZE&&s.words.every(w=>typeof w==='string'&&/^[a-z]{2,30}$/.test(w))&&
      (s.startedOn===undefined||typeof s.startedOn==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s.startedOn)&&Number.isFinite(Date.parse(s.startedOn)))&&
      (s.carriedTries===undefined||Number.isSafeInteger(s.carriedTries)&&s.carriedTries>=0&&s.carriedTries<=s.tries)&&
      [0,1,2,3].includes(s.stage)&&[s.pos,s.round,s.tries,s.repeats].every(n=>Number.isSafeInteger(n)&&n>=0)&&s.repeats<=SIZE&&
      ints(s.order)&&ints(s.miss)&&s.miss.every(n=>s.order.slice(0,s.pos).includes(n))&&Array.isArray(s.errors)&&s.errors.length===3&&s.errors.every(ints)&&
      (s.stage===3?s.order.length===0&&s.pos===0&&s.tries>=60:s.pos<s.order.length&&(s.round>0||s.order.length===SIZE));
  }
  function options(s,bank,key){
    const row=bank.get(s.words[s.order[s.pos]]),seed=(s.startedOn||key)+':'+row.word+':'+s.round;
    const wrong=[],seen=new Set([row.ko]);
    const tokens=t=>t.split(/[,;·]/).map(m=>m.trim());
    function add(r){
      if(!r||seen.has(r.ko)||tokens(r.ko).some(v=>tokens(row.ko).includes(v)))return;
      seen.add(r.ko);wrong.push(r.ko);
    }
    for(const w of shuffle(s.words,seed)){
      const r=bank.get(w);
      if(r.pos===row.pos)add(r);
      if(wrong.length===3)break;
    }
    if(wrong.length<3)for(const r of bank.values()){
      if(r.pos===row.pos)add(r);
      if(wrong.length===3)break;
    }
    if(wrong.length<3)for(const w of s.words){
      add(bank.get(w));if(wrong.length===3)break;
    }
    return shuffle([row.ko,...wrong],seed+'-order');
  }
  function check(input,row,stage){
    const value=String(input).normalize('NFKC').trim().toLowerCase();
    return value===(stage?row.word:row.ko);
  }
  function advance(s,ok,key){
    if(s.stage===3)return s;
    const idx=s.order[s.pos],next={...s,pos:s.pos+1,tries:s.tries+1};
    if(!ok){
      next.miss=[...s.miss,idx];
      if(!s.round)next.errors=s.errors.map((a,i)=>i===s.stage?[...a,idx]:a);
    }
    if(next.pos===s.order.length){
      const seed=s.startedOn||key;
      if(next.miss.length){
        next.round++;next.order=shuffle(next.miss,seed+'-retry-'+s.stage+'-'+next.round);
      }else{
        next.stage++;next.round=0;
        next.order=next.stage===3?[]:shuffle(indices(),seed+'-stage-'+next.stage);
      }
      next.pos=0;next.miss=[];
    }
    return next;
  }
  function record(state,s,row,ok,key,now){
    const next=advance(s,ok,key);
    const old=state.progress[row.id]||{level:0,attempts:0,correct:0};
    // A daily lesson has three prompts per word. Advance the interval just once.
    const index=s.order[s.pos],missed=next.errors.some(a=>a.includes(index));
    const level=!ok?0:s.stage===2?Math.min(old.level+1,7):old.level;
    let due=old.due??now+DAY;
    if(!ok)due=now;
    else if(s.stage===2)due=now+(missed?1:[1,1,3,7,14,30,60,90][level])*DAY;
    const p={...old,level,due,attempts:old.attempts+1,correct:old.correct+Number(ok)};
    const history=state.history[key]||{total:0,correct:0};
    const stats={...history,total:history.total+1,correct:history.correct+Number(ok)};
    return {...state,history:{...state.history,[key]:stats},progress:{...state.progress,[row.id]:p},daily:{...state.daily,[key]:next}};
  }
  function streak(logs,key){
    let d=hasStamp(logs[key])?key:shift(key,-1),count=0;
    while(hasStamp(logs[d])){count++;d=shift(d,-1);}
    return count;
  }
  return {dateKey,shift,select,resume,nextRoutine,completed,hasStamp,routineNumber,yesterdayWords,routines,shuffle,valid,options,advance,record,check,streak};
})();
