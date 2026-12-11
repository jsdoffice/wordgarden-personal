/* Shared app integration for the six optional practice modes. */
(() => {
  'use strict';
  let dictionaryIndex=null;
  const normalize=value=>String(value||'').normalize('NFC').replace(/[’‘]/g,"'").trim().toLowerCase();
  function dictionary(word){
    if(!dictionaryIndex){dictionaryIndex=new Map();for(const entry of base){const name=normalize(entry.word);if(!dictionaryIndex.has(name))dictionaryIndex.set(name,entry);}}
    const custom=state.custom.find(entry=>normalize(entry.word)===normalize(word)),built=dictionaryIndex.get(normalize(word)),data=window.WORDBOOK_DATA?.[normalize(word)];
    return{word:custom?.word||built?.word||word,meaning:custom&&!custom.meaningMissing?custom.meaning:data?.meaning||built?.meaning||'',pos:custom?.posInput?[custom.posInput]:data?.pos||[],ipa:custom?.ipaInput||data?.ipa||'',examples:custom?window.Wordbook?.examples?.(custom)||[]:data?.examples||[]};
  }
  function commit(next){
    try{localStorage.setItem(key,JSON.stringify(next));}catch{toast('학습 기록을 저장하지 못했어요. 기기의 저장 공간을 확인해 주세요.');return false;}
    state=next;badge();return true;
  }
  function recordDaily(ok,item){
    const previous=today(),entry={...previous,total:previous.total+1,correct:previous.correct+(ok?1:0),workoutTotal:(previous.workoutTotal||0)+1,workoutCorrect:(previous.workoutCorrect||0)+(ok?1:0)};
    return commit({...state,history:{...state.history,[dayKey()]:entry}});
  }
  function commitAttempt(workouts,ok,item){
    const previous=today(),entry={...previous,total:previous.total+1,correct:previous.correct+(ok?1:0),workoutTotal:(previous.workoutTotal||0)+1,workoutCorrect:(previous.workoutCorrect||0)+(ok?1:0)};
    return commit({...state,workouts,history:{...state.history,[dayKey()]:entry}});
  }
  function prepare(){
    window.News?.leave?.();window.Pronunciation?.stop?.();window.SentenceWords?.close?.();window.MobileUI?.cancelMotion?.();
    window.WorkoutAudio?.stop?.();
    session=null;window.MobileUI?.homeMode(false);window.MobileUI?.cardMode(false);window.MobileUI?.lessonMode(false);
  }
  window.WorkoutContext=Object.freeze({getState:()=>state,commit,recordDaily,commitAttempt,prepare,dictionary,show,currentPage:()=>page,goal:()=>state.goal,personalWords:()=>state.custom,sentenceItems:()=>[...(window.EVERYDAY_BANK||[]),...(window.TRANSLATION_BANK||[])].map(item=>({...item,workoutLevel:window.SentencePractice?.levelOf?.(item)||3})),escape:esc,speak,audioPlay:item=>window.WorkoutAudio.play(item),audioStop:()=>window.WorkoutAudio?.stop?.()});
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-workout-open]');if(!trigger)return;
    const type=trigger.dataset.workoutOpen;
    if(type==='personal')window.LearningWorkouts?.openPersonal?.();else if(type==='weakness')window.LearningWorkouts?.openWeakness?.();else window.LearningWorkouts?.openHub?.(page);
  });
})();
