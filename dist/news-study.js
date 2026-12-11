/* Article-grounded mini courses. English and Korean always come from the paired article rows. */
window.NewsStudy = (() => {
  'use strict';
  const STOP = new Set(('a an the and or but nor if so as of to in on for at by with from into onto over under than that this these those it its they their them we our you your he his she her i my me us is are was were be been being have has had do does did will would should could can may might must not no yes all any some many much more most other such each every one two first also only even just very how why what when where which who whom whose there here then out up down about after before between during without through because while although yet still well same both another own said says say people something anything everything nothing someone anyone everyone'.split(' ')));
  const POS = /명사|동사|형용사|부사/;
  const clean = value => String(value || '').normalize('NFC').replace(/[‘’]/g,"'").replace(/\s+/g,' ').trim();
  const key = value => clean(value).toLowerCase();
  const tokens = value => clean(value).match(/\p{Script=Latin}[\p{Script=Latin}\p{M}]*(?:['-]\p{Script=Latin}[\p{Script=Latin}\p{M}]*)*/gu) || [];
  const tokenSet = value => new Set(tokens(value).map(key).filter(word=>word.length>2&&!STOP.has(word)));
  const overlap = (a,b) => {
    if(!a.size || !b.size)return 0;
    let shared=0;for(const word of a)if(b.has(word))shared++;
    return shared / Math.max(1,Math.min(a.size,b.size));
  };
  function hash(value){let h=2166136261;for(const ch of String(value)){h^=ch.codePointAt(0);h=Math.imul(h,16777619);}return h>>>0;}
  function shuffled(values,seed){
    const result=[...values];let n=hash(seed);
    for(let i=result.length-1;i>0;i--){n=(Math.imul(n,1664525)+1013904223)>>>0;const j=n%(i+1);[result[i],result[j]]=[result[j],result[i]];}
    return result;
  }
  function sourceURL(value){try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.href:'';}catch{return '';}}
  function dictionary(word){
    const metadata=window.WORDBOOK_DATA?.[word]||{};
    let fallback={};try{fallback=window.WorkoutContext?.dictionary?.(word)||{};}catch{}
    const entry={...fallback,...metadata,meaning:metadata.meaning||fallback.meaning||''};
    if(typeof entry.meaning!=='string' || !entry.meaning.trim() || entry.meaningMissing || /뜻 미등록|의미 미등록/.test(entry.meaning))return null;
    const pos=Array.isArray(entry.pos)?entry.pos:typeof entry.pos==='string'?[entry.pos]:entry.posInput?[entry.posInput]:[];
    return {meaning:clean(entry.meaning),pos,ipa:clean(entry.ipa||entry.ipaInput||'')};
  }
  function rowsOf(article){
    if(!article || typeof article.id!=='string' || !article.id.trim() || !Array.isArray(article.sentences))return [];
    const seenIds=new Set(),seenEnglish=new Set(),seenKorean=new Set();
    return article.sentences.flatMap((row,index)=>{
      if(!row || typeof row.id!=='string' || typeof row.en!=='string' || typeof row.ko!=='string')return [];
      const en=row.en.trim(),ko=row.ko.trim(),enKey=key(en),koKey=key(ko);
      if(!en || !ko || !/[가-힣]/.test(ko) || seenIds.has(row.id) || seenEnglish.has(enKey) || seenKorean.has(koKey))return [];
      seenIds.add(row.id);seenEnglish.add(enKey);seenKorean.add(koKey);
      const count=tokens(en).length;
      return [{id:row.id,en,ko,index,paragraph:Number.isFinite(row.paragraph)?row.paragraph:index,count,terms:tokenSet(en)}];
    });
  }
  function wordsFor(article,rows){
    const terms=new Map(),title=tokenSet(article.title);
    for(const row of rows)for(const original of tokens(row.en)){
      const word=key(original);
      if(word.length<4 || word.length>40 || STOP.has(word))continue;
      const info=dictionary(word);if(!info || !POS.test(info.pos.join(' ')))continue;
      const candidate=terms.get(word);
      const quality=Math.abs(row.count-16)+(row.en.length>250?30:0);
      if(candidate){candidate.count++;if(quality<candidate.quality){candidate.row=row;candidate.quality=quality;}}
      else terms.set(word,{word,info,count:1,row,quality});
    }
    return [...terms.values()].sort((a,b)=>{
      const score=v=>Math.log2(v.count+1)*4+(title.has(v.word)?4:0)+(/명사/.test(v.info.pos.join(' '))?1:0)-Math.min(v.quality,60)/60;
      return score(b)-score(a)||a.row.index-b.row.index||a.word.localeCompare(b.word,'en');
    }).slice(0,5).map(({word,info,row})=>({word,meaning:info.meaning,pos:info.pos,ipa:info.ipa,sentence:row.en,korean:row.ko,sentenceId:row.id,meaningSource:'앱 사전',meaningNote:'사전의 기본 뜻입니다. 문맥에 따라 뜻이 달라질 수 있습니다.'}));
  }
  function preferredRows(rows){
    const usable=rows.filter(row=>row.count>=7&&row.count<=32&&row.en.length<=260&&row.ko.length<=180&&row.terms.size>=3&&!/https?:\/\//i.test(row.en));
    const candidates=usable.length>=7?usable:rows.filter(row=>row.count>=5&&row.terms.size>=2);
    return candidates.sort((a,b)=>{
      const score=row=>Math.abs(row.count-15)+Math.max(0,row.en.length-170)/25+(/^(?:this|that|these|those|they|it|he|she)\b/i.test(row.en)?3:0);
      return score(a)-score(b)||a.index-b.index;
    });
  }
  function distinctRows(candidates,count,excluded=new Set()){
    const selected=[];
    // Prefer varied paragraphs and content before allowing a second row from one paragraph.
    for(const varied of [true,false])for(const row of candidates){
      if(selected.length>=count)break;
      if(excluded.has(row.id)||selected.some(value=>value.id===row.id))continue;
      if(varied&&selected.some(value=>value.paragraph===row.paragraph||overlap(value.terms,row.terms)>.65))continue;
      selected.push(row);
    }
    return selected;
  }
  function build(article){
    const rows=rowsOf(article);if(rows.length<7)return null;
    const words=wordsFor(article,rows),candidates=preferredRows(rows);
    if(words.length!==5 || candidates.length<5)return null;
    const translationRows=distinctRows(candidates,2);
    const readingRows=distinctRows(candidates,3,new Set(translationRows.map(row=>row.id)));
    if(translationRows.length!==2||readingRows.length!==3)return null;
    const level=row=>row.count<10?2:row.count<18?3:row.count<25?4:5;
    const common=row=>({english:row.en,korean:row.ko,focus:'reading',articleId:article.id,sourceSentenceId:row.id,audioSourceId:`news:${article.id}:${row.id}`,sourceUsage:'verbatim',sourceUrl:sourceURL(article.url),level:level(row)});
    const translations=translationRows.map(row=>({id:`nst-${article.id}-${row.id}`,kind:'newsTranslation',...common(row),explanation:`기사 원문 ${row.id}에 대응하는 문장을 영어로 완성해 보세요.`}));
    const comprehension=readingRows.map(row=>{
      const others=rows.filter(other=>other.id!==row.id).sort((a,b)=>{
        const score=other=>overlap(row.terms,other.terms)*10+(row.paragraph===other.paragraph?1:0)+Math.abs(other.ko.length-row.ko.length)/300;
        return score(a)-score(b)||a.index-b.index;
      }).slice(0,3);
      return {id:`nsm-${article.id}-${row.id}`,kind:'newsMeaning',...common(row),question:'이 문장과 일치하는 해석을 고르세요.',choices:shuffled([row.ko,...others.map(other=>other.ko)],article.id+row.id),answer:row.ko,explanation:`근거 문장 ${row.id}: ${row.en}\n해석: ${row.ko}`};
    });
    return {articleId:article.id,title:String(article.title||'').trim(),titleKo:String(article.titleKo||'').trim(),url:sourceURL(article.url),source:clean(article.source),license:clean(article.license),notice:'기사 속 핵심 단어 5개, 영작 2문장, 원문 해석 3문제를 연습합니다.',words,translations,comprehension};
  }
  function start(article){
    const plan=build(article);
    if(!plan){window.toast?.('이 기사의 수업을 준비하지 못했어요. 기사와 사전 자료를 다시 불러와 주세요.');return null;}
    if(typeof window.LearningWorkouts?.runNews==='function')window.LearningWorkouts.runNews(article,plan);
    else window.toast?.('뉴스 수업을 준비하고 있어요. 잠시 후 다시 눌러 주세요.');
    return plan;
  }
  return Object.freeze({build,start});
})();
