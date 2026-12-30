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
  function select(bank,logs,studied,key,academic){
    const recent=new Map();
    for(const day of Object.keys(logs).sort()){
      if(day>=key)continue;
      for(const word of logs[day].words)recent.set(word,day);
    }
    // Respect both the learner's ordinary wordbook and all previous daily sets.
    const fresh=[],known=[],review=[];
    for(const word of bank.keys()){
      (recent.has(word)?review:studied.has(word)?known:fresh).push(word);
    }
    const words=[],glosses=new Set(),sentences=new Set();
    // 2,400 everyday and 1,100 academic prompts across 175 study days.
    const day=Math.floor(recent.size/SIZE)%7;
    const examLimit=day===2||day===5?7:6;
    let examCount=0;
    for(const pool of [fresh,known,review]){
      if(words.length===SIZE)break;
      if(pool===review)pool.sort((a,b)=>recent.get(a).localeCompare(recent.get(b)));
      // Prefer different examples and meanings. Finish unseen words before repeats
      // even if a learner's existing wordbook leaves only similar items.
      for(const pass of [0,1,2]){
        if(words.length===SIZE)break;
        for(const word of pool){
          if(words.includes(word))continue;
          const row=bank.get(word),gloss=row.ko.split(/[,;·(]/)[0].trim();
          const exam=academic?.has(word);
          if(!pass&&academic&&(exam?examCount>=examLimit:words.length-examCount>=SIZE-examLimit))continue;
          if(pass<2&&(glosses.has(gloss)||sentences.has(row.en)))continue;
          if(exam)examCount++;
          glosses.add(gloss);sentences.add(row.en);words.push(word);
          if(words.length===SIZE)break;
        }
      }
    }
    if(words.length!==SIZE)throw Error('단어가 부족합니다.');
    const repeats=words.filter(w=>recent.has(w)||studied.has(w)).length;
    return {words,stage:0,round:0,order:indices(),pos:0,miss:[],errors:[[],[],[]],tries:0,repeats};
  }
  function valid(s){
    const ints=a=>Array.isArray(a)&&a.length<=SIZE&&new Set(a).size===a.length&&a.every(x=>Number.isInteger(x)&&x>=0&&x<SIZE);
    return s&&Array.isArray(s.words)&&s.words.length===SIZE&&new Set(s.words).size===SIZE&&s.words.every(w=>typeof w==='string'&&/^[a-z]{2,30}$/.test(w))&&
      [0,1,2,3].includes(s.stage)&&[s.pos,s.round,s.tries,s.repeats].every(n=>Number.isSafeInteger(n)&&n>=0)&&s.repeats<=SIZE&&
      ints(s.order)&&ints(s.miss)&&s.miss.every(n=>s.order.slice(0,s.pos).includes(n))&&Array.isArray(s.errors)&&s.errors.length===3&&s.errors.every(ints)&&
      (s.stage===3?s.order.length===0&&s.pos===0&&s.tries>=60:s.pos<s.order.length&&(s.round>0||s.order.length===SIZE));
  }
  function options(s,bank,key){
    const row=bank.get(s.words[s.order[s.pos]]),seed=key+':'+row.word+':'+s.round;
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
      if(next.miss.length){
        next.round++;next.order=shuffle(next.miss,key+'-retry-'+s.stage+'-'+next.round);
      }else{
        next.stage++;next.round=0;
        next.order=next.stage===3?[]:shuffle(indices(),key+'-stage-'+next.stage);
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
    let d=logs[key]?.stage===3?key:shift(key,-1),count=0;
    while(logs[d]?.stage===3){count++;d=shift(d,-1);}
    return count;
  }
  return {dateKey,shift,select,shuffle,valid,options,advance,record,check,streak};
})();
