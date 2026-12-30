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
  bank.set(word,{word,pos,ipa,ko,en,kr,id:ids.get(word)});
}
assert.equal(E.dateKey(Date.parse('2026-12-31T14:59:59.999Z')),'2026-12-31');
assert.equal(E.dateKey(Date.parse('2026-12-31T15:00:00Z')),'2027-01-01');
const key='2026-12-30',all=new Set(),logs={};
const days=Math.floor(bank.size/20);
assert.equal(bank.size,3500);
assert.equal(w.DAILY_ACADEMIC.size,1100);
assert.equal(bank.size-w.DAILY_ACADEMIC.size,2400);
for(const word of w.DAILY_ACADEMIC)assert(bank.has(word));
for(const [word] of w.DAILY_ARCHIVE)assert(!bank.has(word)&&ids.has(word));
for(const word of ['order','appointment','receipt','pay','station','store','bus','lunch','doctor']){
  assert(bank.has(word)&&!w.DAILY_ACADEMIC.has(word));
}
for(const word of ['evidence','methodology','hypothesis','analyze','research']){
  assert(w.DAILY_ACADEMIC.has(word));
}
for(let i=0;i<days+3;i++){
  const k=E.shift(key,i),s=E.select(bank,logs,all,k,w.DAILY_ACADEMIC);logs[k]=s;
  assert(E.valid(s));assert.equal(new Set(s.words).size,20);
  if(i<days){
    assert([6,7].includes(s.words.filter(word=>w.DAILY_ACADEMIC.has(word)).length));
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
let set=logs[key];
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
console.log('OK',bank.size,'words',days,'unique days, options, KST, 3 cycles, repeated errors, history and stamp.');
