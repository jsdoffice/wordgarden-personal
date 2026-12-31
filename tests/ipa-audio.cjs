/* Run from project root with node tests/ipa-audio.cjs or JavaScriptCore. */
'use strict';
function js(file) {
  const path='dist/'+file+'.js';
  return typeof require==='function'?require('node:fs').readFileSync(path,'utf8'):readFile(path);
}
function check(ok,message){if(!ok)throw Error(message);}
const vocab={};
for(const file of ['daily-data','lab-data','wordbook-data','study-ipa']){
  new Function('window',js(file))(vocab);
}
const bank=new Map(vocab.DAILY_LEXICON.map(([word,pos,ipa])=>[word,ipa]));
check(bank.size===3500,'course size');
for(const [word,ipa] of bank){
  check(ipa&&!/[ɹɾʔ]|ˈ.*ˈ/.test(ipa),word+' '+ipa);
}
for(const [word,ipa] of Object.entries({
  order:'ˈɔrdər',crowded:'ˈkraʊdɪd',record:'rɪˈkɔrd',present:'prɪˈzɛnt',
  water:'ˈwɔtər',button:'ˈbʌtən',deliberate:'dɪˈlɪbərət',estimate:'ˈɛstəmət'
})){
  check(bank.get(word)===ipa,word);
}
check(vocab.WORDBOOK_DATA.order.ipa===bank.get('order'),'shared reference');
check(Object.values(vocab.WORDBOOK_DATA).every(row=>!row.ipa?.includes('ɹ')),'r in dictionary');
check(vocab.WORDGARDEN_LAB.library.vocabulary.every(row=>!row[4]?.includes('ɹ')),'r in lab');

function device(nav){
  const events={},w={addEventListener(name,fn){events[name]=fn;}};
  let plays=0,valid=false;
  class Audio {
    setAttribute(){}
    play(){plays++;this.paused=false;return Promise.resolve();}
    pause(){this.paused=true;}
  }
  const encode=s=>{valid=s.slice(0,4)==='RIFF'&&s.slice(8,12)==='WAVE'&&s.length===1004;return 'test';};
  new Function('window','navigator','Audio','btoa',js('study-playback'))(w,nav,Audio,encode);
  return {w,session:w.StudyPlayback,primed:()=>valid?plays:0,hide:()=>events.pagehide()};
}
const nav={userAgent:'iPhone',audioSession:{type:'auto'}};
const {w,session,primed}=device(nav);
const element={
  querySelector:()=>element,setAttribute(){},append(){},style:{setProperty(){}},
  classList:{contains:()=>false,toggle(){}},dataset:{},getBoundingClientRect:()=>({height:54})
};
const doc={addEventListener(){},querySelector:s=>s==='#pronRecording'?null:element,
  querySelectorAll:()=>[],body:element,documentElement:element};
let route,spoken;
w.SpeechSynthesisUtterance=class {constructor(text){this.text=text;}};
w.speechSynthesis={
  getVoices:()=>[],cancel(){this.speaking=false;},
  speak(u){route=nav.audioSession.type;spoken=u;this.speaking=true;u.onstart();},
  pause(){this.paused=true;},resume(){this.paused=false;}
};
new Function('window','document','SpeechSynthesisUtterance','speechSynthesis','setTimeout','clearTimeout',
  js('menu-audio'))(w,doc,w.SpeechSynthesisUtterance,w.speechSynthesis,()=>1,()=>{});
check(w.MenuAudio.speak('order')&&route==='playback'&&spoken.text==='order','start');
check(nav.audioSession.type==='playback'&&primed()===0,'modern route');
w.MenuAudio.pause();
check(nav.audioSession.type==='auto','pause');
w.MenuAudio.play();
check(nav.audioSession.type==='playback','resume');
w.MenuAudio.stop();
check(nav.audioSession.type==='auto','stop');
w.MenuAudio.speak('order');
spoken.onerror({error:'interrupted'});
check(nav.audioSession.type==='auto','error');
session.begin('sentences');
session.release('workout');
check(nav.audioSession.type==='playback','stale release');
session.beforeCapture();
check(nav.audioSession.type==='auto','capture');
const ipad={platform:'MacIntel',maxTouchPoints:5,audioSession:{type:'ambient'}};
const tablet=device(ipad);
tablet.session.begin('recording');
check(ipad.audioSession.type==='playback','iPad');
tablet.hide();
check(ipad.audioSession.type==='ambient','restore');
for(const props of [{},{get audioSession(){throw Error('unavailable');}}]){
  const legacy=device(Object.create(props,{userAgent:{value:'iPhone'}}));
  check(legacy.primed()===0,'no autoplay');
  legacy.session.begin('menu',true);
  check(legacy.primed()===1,'fallback');
  legacy.session.release('menu');
}
const other={userAgent:'Android',audioSession:{type:'auto'}};
const desktop=device(other);
desktop.session.begin('menu',true);
check(other.audioSession.type==='auto'&&desktop.primed()===0,'non-iOS');
(typeof print==='function'?print:console.log)('OK US IPA, menu speech, iOS media session, mic handoff, fallback');
