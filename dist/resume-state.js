/* Device-local reading and playback checkpoints, independent of learning progress. */
(() => {
  'use strict';
  const KEY='jungboka-resume-v1',QUEUE_KEY='jungboka-audio-queue-v1';
  const pages=new Set(['home','daily','words','everyday','translation','lab','pronunciation','review','news','stats','settings']);
  const readers=new Set(['words','everyday','translation','lab']);
  const object=value=>value&&typeof value==='object'&&!Array.isArray(value);
  const copy=value=>JSON.parse(JSON.stringify(value));
  let data={version:1,page:'home',readers:{},audio:null},encoded='',queueReference=null,queueEncoded='',queueId='',sequence=0,warned=false;
  try {
    const raw=localStorage.getItem(KEY);
    if(raw&&raw.length<100000){const saved=JSON.parse(raw);if(object(saved)&&saved.version===1){
      if(pages.has(saved.page))data.page=saved.page;
      if(object(saved.readers))for(const page of readers)if(object(saved.readers[page])&&JSON.stringify(saved.readers[page]).length<12000)data.readers[page]=saved.readers[page];
      if(object(saved.audio))data.audio=saved.audio;
    }}
    encoded=JSON.stringify(data);
  } catch {}
  function unavailable(){if(!warned){warned=true;if(typeof toast==='function')toast('기기 저장 공간을 확인해 주세요. 마지막 위치를 저장하지 못했어요.');}return false;}
  function write(){try{const next=JSON.stringify(data);if(next!==encoded){localStorage.setItem(KEY,next);encoded=next;}return true;}catch{return unavailable();}}
  function validRef(row){
    if(!Array.isArray(row))return false;
    if(row[0]==='n')return row.length===3&&typeof row[1]==='string'&&/^news:[a-z0-9-]+:s[0-9]+$/.test(row[1])&&row[1].length<=180&&typeof row[2]==='string'&&row[2].length>0&&row[2].length<=4000;
    if(row[0]==='r')return row.length===2&&typeof row[1]==='string'&&/^(?:tr\d{4}|everyday-\d{4})$/.test(row[1]);
    if(row[0]==='w'||row[0]==='l')return row.length===3&&typeof row[1]==='string'&&row[1].length>0&&row[1].length<=180&&Number.isInteger(row[2])&&row[2]>=-1&&row[2]<=100;
    return row[0]==='t'&&row.length===5&&typeof row[1]==='string'&&row[1].trim().length>0&&row[1].length<=4000&&typeof row[2]==='string'&&/^[a-z]{2,3}(?:-[a-z0-9]{2,8}){0,2}$/i.test(row[2])&&Number.isFinite(row[3])&&row[3]>=.5&&row[3]<=2&&typeof row[4]==='string'&&row[4].length<=180;
  }
  function readAudio(){try{
    const saved=data.audio;if(!object(saved)||typeof saved.queueId!=='string'||!Number.isInteger(saved.index)||saved.index<0||!['loading','playing','paused','stopped','error'].includes(saved.phase)||saved.panelOpen!==true||!pages.has(saved.sourcePage)||typeof saved.title!=='string'||saved.title.length>160||typeof saved.repeatAll!=='boolean'||typeof saved.pendingAdvance!=='boolean'||![saved.elapsed,saved.duration,saved.currentTime].every(v=>Number.isFinite(v)&&v>=0)||saved.elapsed>86400||saved.duration>86400||!Number.isFinite(saved.rate)||saved.rate<.5||saved.rate>2)return null;
    if(saved.newsRevision!==undefined&&!/^[a-f0-9]{64}$/.test(saved.newsRevision))return null;
    const raw=localStorage.getItem(QUEUE_KEY);if(!raw||raw.length>3000000)return null;
    const queue=JSON.parse(raw);if(!object(queue)||queue.version!==1||queue.id!==saved.queueId||!Array.isArray(queue.rows)||!queue.rows.length||queue.rows.length>60000||saved.index>=queue.rows.length||!queue.rows.every(validRef))return null;
    queueEncoded=JSON.stringify(queue.rows);queueId=queue.id;
    return {...copy(saved),queue:queue.rows};
  }catch{return null;}}
  function saveAudio(value){try{
    if(!object(value)||!Array.isArray(value.queue)||!value.queue.length)return false;
    if(queueReference!==value.queue){
      const next=JSON.stringify(value.queue);if(next!==queueEncoded){
        if(next.length>3000000||value.queue.length>60000||!value.queue.every(validRef))return unavailable();
        const id=Date.now().toString(36)+'-'+(++sequence).toString(36);
        localStorage.setItem(QUEUE_KEY,JSON.stringify({version:1,id,rows:value.queue}));queueEncoded=next;queueId=id;
      }
      queueReference=value.queue;
    }
    const {queue,...checkpoint}=value;data.audio={...checkpoint,queueId};return write();
  }catch{return unavailable();}}
  function clearAudio(){queueReference=null;queueEncoded='';queueId='';data.audio=null;const ok=write();try{localStorage.removeItem(QUEUE_KEY);}catch{return unavailable();}return ok;}
  window.AppResume={
    readPage:()=>data.page,
    savePage(page){if(!pages.has(page))return false;data.page=page;return write();},
    readReader(page){return readers.has(page)&&object(data.readers[page])?copy(data.readers[page]):null;},
    saveReader(page,value){try{if(!readers.has(page)||!object(value)||JSON.stringify(value).length>12000)return false;data.readers[page]=copy(value);return write();}catch{return unavailable();}},
    readAudio,saveAudio,clearAudio,
    clear(){data={version:1,page:'home',readers:{},audio:null};return clearAudio();}
  };
})();
