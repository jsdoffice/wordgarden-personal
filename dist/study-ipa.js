/* US dictionary display only. Leave the ASR model, its scoring targets and
   personally entered IPA untouched. Loaded after the bundled dictionaries. */
window.StudyIPA=(()=>{
  'use strict';
  const symbols=value=>String(value||'').replace(/ɹ/g,'r').replace(/ɚ/g,'ər').replace(/ɝ/g,'ɜr').replace(/ᵻ/g,'ɪ');
  const course=new Map(window.DAILY_LEXICON.map(([word,pos,ipa])=>[word,{pos,ipa}]));
  function lookup(word,pos,original){
    const entry=course.get(word.toLowerCase());
    return entry&&(!pos||pos.includes(entry.pos))?entry.ipa:symbols(original);
  }
  // The built-in reference is also used by saved words and news lookups.
  for(const [word,row] of Object.entries(window.WORDBOOK_DATA||{})){
    if(row.ipa)row.ipa=lookup(word,row.pos,row.ipa);
  }
  for(const rows of Object.values(window.WORDGARDEN_LAB?.library||{})){
    if(!Array.isArray(rows))continue;
    for(const row of rows){
      if(!Array.isArray(row)||typeof row[0]!=='string'||typeof row[4]!=='string'||!row[4].startsWith('/'))continue;
      row[4]='/'+lookup(row[0],row[3],row[4].replace(/^\/|\/$/g,''))+'/';
    }
  }
  return Object.freeze({symbols});
})();
