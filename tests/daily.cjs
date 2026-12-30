/* Run from the root with node tests/daily.cjs. No dependency or user storage. */
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const context=vm.createContext({window:{}});
for(const name of ['dictionary','translation-data','everyday-data','daily-core','daily-data'])
  vm.runInContext(fs.readFileSync('dist/'+name+'.js','utf8'),context);
const {DailyEngine:E,window:w}=context;
const dictionary=vm.runInContext("DICTIONARY",context);
const refs=new Map([...w.TRANSLATION_BANK,...w.EVERYDAY_BANK].map(r=>[r.id,r]));
const ids=new Map(dictionary.map(r=>[r.word,r.id])),bank=new Map();
for(const [word,pos,ipa,ko,example,meaning] of w.DAILY_LEXICON){
  const en=meaning?example:refs.get(example)?.english,kr=meaning||refs.get(example)?.korean;
  assert(ids.has(word)&&!bank.has(word)&&pos&&ipa&&ko&&kr&&en,word);
  assert.equal(en.split(new RegExp('\\b'+word+'\\b','i')).length,2,word);
  const level=w.DAILY_LEVELS[word];
  assert([1,2,3,4].includes(level));assert.equal(level===4,w.DAILY_ACADEMIC.has(word));
  bank.set(word,{word,pos,ipa,ko,en,kr,id:ids.get(word),level});
}
assert.equal(E.dateKey(Date.parse('2026-12-31T14:59:59.999Z')),'2026-12-31');
assert.equal(E.dateKey(Date.parse('2026-12-31T15:00:00Z')),'2027-01-01');
const key='2026-12-30',all=new Set(),logs={};
const days=Math.floor(bank.size/20);
assert.equal(bank.size,3500);
assert.equal(w.DAILY_ACADEMIC.size,1050);
assert.equal(bank.size-w.DAILY_ACADEMIC.size,2450);
for(const word of w.DAILY_ACADEMIC)assert(bank.has(word));
for(const [word] of w.DAILY_ARCHIVE)assert(!bank.has(word)&&ids.has(word));
for(const word of ['order','appointment','receipt','pay','station','store','bus','lunch','doctor']){
  assert(bank.has(word)&&!w.DAILY_ACADEMIC.has(word));
}
for(const word of ['methodology','hypothesis','correlation','credibility']){
  assert(w.DAILY_ACADEMIC.has(word));
}
for(let i=0;i<days+3;i++){
  const k=E.shift(key,i),s=E.select(bank,logs,all,k);
  logs[k]={...s,stage:3,order:[],tries:60};
  assert.equal(E.routineNumber(logs,k),i+1);
  assert(E.valid(s));assert.equal(new Set(s.words).size,20);
  if(i<days){
    for(const [j,n] of [5,5,4,6].entries())assert.equal(s.words.filter(word=>bank.get(word).level===j+1).length,n);
    assert.equal(new Set(s.words.map(word=>bank.get(word).en)).size,20);
    assert.equal(new Set(s.words.map(word=>bank.get(word).ko.split(/[,;·(]/)[0])).size,20);
  }
  for(const [pos,word]of s.words.entries()){
    if(i<days)assert(!all.has(word),'early repeat: '+word);
    if(i)assert(!logs[E.shift(k,-1)].words.includes(word));
    all.add(word);
    const opts=E.options({...s,pos},bank,k),row=bank.get(word);
    assert.equal(new Set(opts).size,4);assert(opts.includes(row.ko));
    assert(E.check(' '+row.word.toUpperCase()+' ',row,1));
    assert(!E.check(row.word+'x',row,2));assert(E.check(row.ko,row,0));
  }
}
assert.equal(all.size,bank.size);
assert(!E.select(bank,{},new Set(['improve']),key).words.includes('improve'));
let state={custom:[],history:{[key]:{total:3,correct:2}},progress:{'d-improve':{star:true,level:1,correct:0,attempts:0,due:10}},daily:{}};
let set=E.select(bank,{},new Set(),key);
function answer(pass){
 const row=bank.get(set.words[set.order[set.pos]]);
 state=E.record(state,set,row,pass,key,123456);
 set=JSON.parse(JSON.stringify(state.daily[key]));
 assert(E.valid(set));
}
for(let stage=0;stage<3;stage++){
 assert.equal(set.stage,stage);assert.equal(set.order.length,20);
 const errors=[set.order[0],set.order[19]];
 for(let i=0;i<20;i++){assert.equal(set.stage,stage);assert.equal(set.pos,i);answer(i!==0&&i!==19);}
 assert.deepEqual(new Set(set.order),new Set(errors));assert.equal(set.round,1);
 const repeated=set.order[0];answer(false);answer(true);
 assert.equal(set.order.length,1);assert.equal(set.order[0],repeated);assert.equal(set.round,2);
 assert.equal(E.streak(state.daily,key),0);answer(true);
}
assert.equal(set.stage,3);assert.equal(set.tries,69);assert.equal(state.history[key].total,72);
assert.equal(state.history[key].correct,62);assert.equal(Object.keys(state.progress).length,20);
assert(state.progress['d-improve'].star);
assert.equal(E.streak(state.daily,key),1);assert.equal(E.streak(state.daily,E.shift(key,1)),1);
assert.equal(E.streak(state.daily,E.shift(key,2)),0);
assert.equal(E.advance(set,true,key),set);
// A stamp is for the day, not the active routine. Save and reload between sets.
const finished=set,firstWords=new Set(set.words);
const nextDay=E.shift(key,1);
function next(){
 const next=E.nextRoutine(bank,state.daily,new Set(),key);
 assert(next&&E.valid(next));
 set=JSON.parse(JSON.stringify(next));state.daily[key]=set;
}
next();
assert.equal(E.completed(set),1);assert.equal(E.streak(state.daily,key),1);
assert.equal(E.streak(state.daily,nextDay),1);assert.equal(set.tries,0);
assert.equal(E.nextRoutine(bank,state.daily,new Set(),key),null);
assert(!set.words.some(word=>firstWords.has(word)));
assert.equal(set.previous[0].tries,69);
assert(!E.valid({...set,previous:[{...finished,previous:[finished]}]}));
assert(!E.valid({...set,previous:[{...finished,stage:2}]}));
answer(false);assert.equal(E.completed(set),1);assert.equal(E.streak(state.daily,key),1);
while(set.stage!==3)answer(true);
assert.equal(E.completed(set),2);assert.equal(E.streak(state.daily,key),1);
assert.equal(set.tries,61);assert.equal(state.history[key].total,133);
next();
for(let i=0;i<60;i++)answer(true);
assert.equal(E.completed(set),3);assert.equal(E.streak(state.daily,key),1);
const todayWords=E.routines(set).flatMap(x=>x.words);
assert.equal(new Set(todayWords).size,60);assert.equal(state.history[key].total,193);
const tomorrow=E.select(bank,state.daily,new Set(),nextDay);
assert(!tomorrow.words.some(word=>todayWords.includes(word)));
assert.equal(E.completed(tomorrow),0);
assert.equal(E.streak({...state.daily,[nextDay]:finished},nextDay),2);
// Five completed sets, then midnight in Seoul. Merely opening #6 must not
// consume its words or increment either the completion total or the stamp count.
for(let i=4;i<=5;i++){
 next();
 assert.equal(E.routineNumber(state.daily,key),i);
 while(set.stage!==3)answer(true);
 assert.equal(E.completed(set),i);
 assert.equal(E.streak(state.daily,key),1);
}
const doneWords=new Set(E.routines(set).flatMap(s=>s.words));
assert.equal(doneWords.size,100);
const restored=JSON.parse(JSON.stringify(state.daily));
const sixth=E.select(bank,restored,doneWords,nextDay);
assert.equal(E.routineNumber(restored,nextDay),6);
assert.equal(E.routineNumber(restored,E.shift(key,8)),6);
assert.equal(sixth.words.length,20);
assert(!sixth.words.some(w=>doneWords.has(w)));
next();
assert.equal(E.routineNumber(state.daily,key),6);
assert.equal(E.routineNumber(state.daily,nextDay),6);
assert.equal(E.select(bank,state.daily,doneWords,nextDay).words.join(),sixth.words.join());
const rollover={...state.daily,[nextDay]:sixth};
const stamps=()=>Object.values(rollover).filter(E.hasStamp).length;
assert.equal(stamps(),1);
assert.equal(E.completed(rollover[key]),5);
for(let i=6;i<=7;i++){
 if(i>6)rollover[nextDay]=E.nextRoutine(bank,rollover,doneWords,nextDay);
 assert.equal(E.routineNumber(rollover,nextDay),i);
 assert.equal(E.hasStamp(rollover[nextDay]),i>6);
 assert(!rollover[nextDay].words.some(w=>doneWords.has(w)));
 while(rollover[nextDay].stage!==3)rollover[nextDay]=E.advance(rollover[nextDay],true,nextDay);
 assert.equal(stamps(),2);
 assert.equal(E.streak(rollover,nextDay),2);
}
assert.equal(E.routineNumber(rollover,E.shift(key,2)),8);
assert.equal(E.routineNumber(rollover,nextDay,0),6);
assert.equal(E.routineNumber(rollover,nextDay,1),7);
const partial={...restored,[nextDay]:E.advance(sixth,true,nextDay)};
assert(!E.hasStamp(partial[nextDay]));
assert.equal(E.routineNumber(partial,E.shift(key,2)),6);
assert(!E.select(bank,partial,new Set(),E.shift(key,2)).words.some(w=>sixth.words.includes(w)));
// An unfinished set takes precedence over new assignments. Resume the exact
// question, including choices, retry queue and steps that will be shuffled later.
assert.equal(E.resume(restored,nextDay),null);
assert.equal(E.resume(state.daily,nextDay),null);
let openSixth=state.daily[key];
const later=E.shift(key,4);
for(const target of [8,21,31,52]){
 while(openSixth.tries<target)openSixth=E.advance(openSixth,![2,5,14,26,49].includes(openSixth.tries),key);
 const archive=JSON.parse(JSON.stringify({[key]:openSixth}));
 const carried=E.resume(archive,nextDay);
 assert(E.valid(carried));
 assert.equal(carried.startedOn,key);
 assert.equal(carried.carriedTries,target);
 assert.equal(carried.previous,undefined);
 assert.equal(E.completed(archive[key]),5);
 assert.equal(E.completed(carried),0);
 assert.equal(E.routineNumber(archive,nextDay),6);
 assert.equal(E.hasStamp(carried),false);
 for(const field of ['words','order','pos','stage','round','miss','errors','tries']){
   assert.equal(JSON.stringify(carried[field]),JSON.stringify(openSixth[field]),field);
 }
 if(!carried.stage)assert.equal(E.options(carried,bank,nextDay).join(),E.options(openSixth,bank,key).join());
 if(target===21){assert.equal(carried.round,1);assert.equal(carried.pos,1);}
 assert.equal(E.resume({...archive,[nextDay]:sixth},later).tries,target);
 assert.equal(E.resume({...archive,[nextDay]:finished},later),null);
 assert.equal(E.resume({...archive,[nextDay]:rollover[key]},later),null);
 assert(!E.valid({...carried,carriedTries:target+1}));
 assert(!E.valid({...carried,startedOn:'invalid'}));
 let expected=openSixth;
 let session={history:{[key]:{total:target,correct:target-1}},progress:{},daily:archive};
 let current=carried;
 while(current.stage!==3){
   assert.equal(current.words[current.order[current.pos]],expected.words[expected.order[expected.pos]]);
   const row=bank.get(current.words[current.order[current.pos]]);
   expected=E.advance(expected,true,key);
   session=E.record(session,current,row,true,nextDay,123);
   current=session.daily[nextDay];
   assert.equal(E.hasStamp(current),current.stage===3);
   assert.equal(E.resume(session.daily,nextDay),null);
 }
 assert.equal(session.history[key].total,target);
 assert.equal(session.history[nextDay].total,current.tries-target);
 assert.equal(E.completed(session.daily[key]),5);
 assert.equal(E.completed(current),1);
 assert.equal(E.streak(session.daily,nextDay),2);
 assert.equal(E.resume(session.daily,later),null);
 const seventh=E.nextRoutine(bank,session.daily,new Set(),nextDay);
 assert(E.valid(seventh));
 assert.equal(E.routineNumber({...session.daily,[nextDay]:seventh},nextDay),7);
 assert(!seventh.words.some(w=>doneWords.has(w)||sixth.words.includes(w)));
 assert.equal(seventh.startedOn,undefined);
}
// More than one midnight, no earlier completions and a gap between visits.
const last=partial[nextDay],gap=E.resume(partial,later);
assert.equal(gap.startedOn,nextDay);
assert.equal(gap.pos,last.pos);
const continued=E.advance(gap,false,later);
const twice=E.resume({...partial,[later]:continued},E.shift(later,1));
assert.equal(twice.startedOn,nextDay);
assert.equal(twice.pos,2);
assert.equal(twice.miss.length,1);
assert.equal(twice.carriedTries,2);
assert.equal(E.options(twice,bank,later).join(),E.options(continued,bank,nextDay).join());
const past={};
const cycle=new Set();
for(let n=0;n<=175;n++){
 const day=E.shift(key,Math.floor(n/3));
 const routine=past[day]?E.nextRoutine(bank,past,new Set(),day):E.select(bank,past,new Set(),day);
 assert.equal(routine.words.length,20);
 assert.equal(routine.words.filter(w=>bank.get(w).level===4).length,6);
 if(n<175)for(const w of routine.words){assert(!cycle.has(w));cycle.add(w);}
 else {assert.equal(cycle.size,3500);assert.equal(routine.repeats,20);}
 past[day]={...routine,stage:3,tries:60,order:[]};
 assert(E.valid(past[day]));
 assert.equal(E.routineNumber(past,day),n+1);
 assert(!routine.words.some(w=>E.yesterdayWords(past,day).has(w)));
}
const tinyBank=new Map(sixth.words.map(w=>[w,bank.get(w)]));
assert.equal(E.select(tinyBank,partial,new Set(),E.shift(key,2)),null);
console.log('OK',bank.size,'words; 175 routines; 5/5/4/6; resume #6 across dates at every stage and retry; stamps; reload; preview; backup; review.');
