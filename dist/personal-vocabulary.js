/* Personal words stay in the existing device state and backups. No network lookup. */
window.PersonalVocabulary = (() => {
  'use strict';
  const normalize=value=>String(value||'').normalize('NFC').trim().replace(/[’‘]/g,"'").replace(/\s+/g,' ').toLowerCase();
  const clean=(value,max)=>String(value||'').trim().slice(0,max);
  let lookup=null,dialog=null,editingId='',opener=null;
  function dictionary(word){
    if(!lookup){lookup=new Map();for(const entry of base){const k=normalize(entry.word);if(!lookup.has(k))lookup.set(k,entry);}}
    const known=lookup.get(normalize(word)),data=window.WORDBOOK_DATA?.[normalize(word)];
    return {meaning:data?.meaning||known?.meaning||'',ipaInput:data?.ipa||known?.ipa||'',posInput:(data?.pos||[]).join(' · ')};
  }
  function persist(custom){
    const next={...state,custom};
    try{localStorage.setItem(key,JSON.stringify(next));}catch{return false;}
    state=next;
    window.dispatchEvent(new CustomEvent('personal-vocabulary-change'));
    return true;
  }
  function context(input){
    const sentence=clean(input.sentence,4000),translation=clean(input.translation,4000);
    return sentence?{sentence,translation}:null;
  }
  function add(input={}){
    const word=clean(input.word,61).normalize('NFC').replace(/[’‘]/g,"'");
    if(!/^\p{Script=Latin}[\p{Script=Latin}\p{M}]*(?:['-]\p{Script=Latin}[\p{Script=Latin}\p{M}]*)*(?: \p{Script=Latin}[\p{Script=Latin}\p{M}]*(?:['-]\p{Script=Latin}[\p{Script=Latin}\p{M}]*)*)*$/u.test(word)||word.length>60)return{ok:false,error:'영어 단어나 짧은 표현을 선택해 주세요.'};
    const existing=state.custom.find(entry=>normalize(entry.word)===normalize(word)),example=context(input);
    const entry=existing?{...existing}:{id:'c'+crypto.randomUUID(),word,meaning:'뜻 미등록',sentence:word,translation:'',category:'내 단어',exampleTranslation:'',...dictionary(word)};
    if(!entry.meaning){entry.meaning='뜻 미등록';entry.meaningMissing=true;}
    else if(!existing&&entry.meaning==='뜻 미등록')entry.meaningMissing=true;
    entry.savedFromSentence=true;
    const contexts=[...(Array.isArray(entry.sentenceExamples)?entry.sentenceExamples:[]),...(example?[example]:[])];
    const unique=new Map();for(const row of contexts)if(row&&typeof row.sentence==='string'){const k=normalize(row.sentence);unique.delete(k);unique.set(k,row);}entry.sentenceExamples=[...unique.values()].slice(-3);
    if(example&&(!existing||!entry.sentence||normalize(entry.sentence)===normalize(entry.word))){entry.sentence=example.sentence;entry.translation=example.translation;entry.exampleTranslation=example.translation;}
    const custom=existing?state.custom.map(row=>row.id===entry.id?entry:row):[...state.custom,entry];
    if(!persist(custom))return{ok:false,error:'단어를 저장하지 못했어요. 기기의 저장 공간을 확인해 주세요.'};
    return{ok:true,duplicate:Boolean(existing),word:entry.word};
  }
  function ensureEditor(){
    if(dialog)return;
    dialog=document.createElement('dialog');dialog.className='pv-edit-dialog';dialog.setAttribute('aria-labelledby','pvEditTitle');
    dialog.innerHTML='<form id="pvEditForm"><h2 id="pvEditTitle">내 단어 수정</h2><p class="pv-edit-word" lang="en"></p><label>한국어 뜻<input name="meaning" required maxlength="100" autocomplete="off"></label><label>품사 (선택)<input name="posInput" maxlength="80" placeholder="예: 명사 · 동사"></label><label>발음기호 (선택)<input name="ipaInput" maxlength="180"></label><label>원문 예문<textarea name="sentence" maxlength="4000" rows="3"></textarea></label><label>예문 한국어 번역<textarea name="exampleTranslation" maxlength="4000" rows="3"></textarea></label><p class="pv-edit-error" role="status"></p><div class="actions"><button type="button" class="secondary" data-pv-cancel>취소</button><button type="submit" class="primary">저장</button></div></form>';
    document.body.append(dialog);
    dialog.querySelector('[data-pv-cancel]').onclick=()=>dialog.close();
    dialog.addEventListener('close',()=>{editingId='';if(opener?.isConnected)opener.focus({preventScroll:true});});
    dialog.querySelector('form').onsubmit=event=>{
      event.preventDefault();const entry=state.custom.find(row=>row.id===editingId);if(!entry)return dialog.close();
      const form=new FormData(event.target),meaning=clean(form.get('meaning'),100);if(!meaning)return;
      const updated={...entry,meaning,meaningMissing:false,posInput:clean(form.get('posInput'),80),ipaInput:clean(form.get('ipaInput'),180).replace(/^\/|\/$/g,''),sentence:clean(form.get('sentence'),4000)||entry.word,exampleTranslation:clean(form.get('exampleTranslation'),4000)};
      updated.translation=updated.exampleTranslation;
      // Replace the edited primary context; retain the other saved examples.
      updated.sentenceExamples=[{sentence:updated.sentence,translation:updated.exampleTranslation},...(entry.sentenceExamples||[]).filter(row=>normalize(row.sentence)!==normalize(entry.sentence))].slice(0,3);
      if(!persist(state.custom.map(row=>row.id===entry.id?updated:row))){dialog.querySelector('.pv-edit-error').textContent='저장하지 못했어요. 기기의 저장 공간을 확인해 주세요.';return;}
      dialog.close();window.Wordbook?.render?.();toast('단어를 수정했어요.');
    };
  }
  function edit(id,trigger){
    const entry=state.custom.find(row=>row.id===id);if(!entry)return;
    ensureEditor();editingId=id;opener=trigger||document.activeElement;
    dialog.querySelector('.pv-edit-word').textContent=entry.word;
    for(const field of ['meaning','posInput','ipaInput','sentence','exampleTranslation'])dialog.querySelector(`[name="${field}"]`).value=field==='meaning'&&entry.meaningMissing?'':entry[field]||'';
    dialog.querySelector('.pv-edit-error').textContent='';dialog.showModal();
  }
  return Object.freeze({add,edit,normalize});
})();
