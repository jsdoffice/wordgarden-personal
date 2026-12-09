/* Licensed news reading, with sentence-aligned Korean translations. */
(() => {
  'use strict';
  const KEY='jungboka-news-v1';
  let active=false,turn=0,data=null,request=null,saveTimer=null;
  let saved={articleId:null,sentenceId:null,englishTop:0,koreanTop:0,listTop:0};
  const position=value=>Number.isFinite(value)?Math.max(0,Math.min(10000000,value)):0;
  try {
    const value=JSON.parse(localStorage.getItem(KEY)||'null');
    if(value&&typeof value==='object')saved={
      articleId:typeof value.articleId==='string'?value.articleId:null,
      sentenceId:typeof value.sentenceId==='string'?value.sentenceId:null,
      englishTop:position(value.englishTop),koreanTop:position(value.koreanTop),listTop:position(value.listTop)
    };
  } catch {}
  function node(tag,attributes={},children=[]){
    const result=document.createElement(tag);
    for(const [key,value] of Object.entries(attributes)){
      if(key==='text')result.textContent=value;
      else if(key==='class')result.className=value;
      else result.setAttribute(key,String(value));
    }
    for(const child of children)result.append(child);
    return result;
  }
  const button=(text,attributes={})=>node('button',{type:'button',text,...attributes});
  function sourceURL(value){
    try {const url=new URL(value);return url.protocol==='https:'&&url.hostname==='blogs.lse.ac.uk'?url.href:null;}catch{return null;}
  }
  function capture(){
    if(!active)return;
    const english=document.querySelector('#newsEnglish'),korean=document.querySelector('#newsKorean');
    if(english&&korean){saved.englishTop=english.scrollTop;saved.koreanTop=korean.scrollTop;}
    else if(!saved.articleId)saved.listTop=window.scrollY;
  }
  function write(){
    try {localStorage.setItem(KEY,JSON.stringify(saved));}catch{}
  }
  function persist(){clearTimeout(saveTimer);saveTimer=null;capture();write();}
  function scheduleSave(){clearTimeout(saveTimer);saveTimer=setTimeout(persist,160);}
  async function load(){
    if(data)return data;
    if(!request)request=fetch('./news-data.json').then(response=>{
      if(!response.ok)throw Error('news data unavailable');return response.json();
    }).then(value=>{
      if(!value||!Array.isArray(value.articles)||!value.articles.length)throw Error('news data invalid');
      const ids=new Set();
      for(const article of value.articles){
        if(!article||typeof article.id!=='string'||ids.has(article.id)||!['business','politics'].includes(article.category)||typeof article.title!=='string'||!sourceURL(article.url)||!Array.isArray(article.sentences)||!article.sentences.length)throw Error('news article invalid');
        ids.add(article.id);const sentences=new Set();
        for(const sentence of article.sentences){
          if(!sentence||typeof sentence.id!=='string'||sentences.has(sentence.id)||typeof sentence.en!=='string'||!sentence.en.trim()||typeof sentence.ko!=='string'||!sentence.ko.trim())throw Error('news sentence invalid');
          sentences.add(sentence.id);
        }
      }
      data=value;return value;
    }).catch(error=>{request=null;throw error;});
    return request;
  }
  function articleById(id){return data?.articles.find(article=>article.id===id);}
  function main(){return document.querySelector('#main');}
  function list(focusId=null){
    if(!active||!data)return;
    document.body.classList.remove('news-detail');
    const root=node('section',{class:'news-list','aria-labelledby':'newsHeading'},[
      node('div',{class:'news-list-heading'},[node('h1',{id:'newsHeading',text:'뉴스'})])
    ]);
    for(const [category,label] of [['business','비즈니스'],['politics','정치']]){
      const section=node('section',{class:'news-category','aria-labelledby':'newsCategory-'+category},[
        node('h2',{id:'newsCategory-'+category,text:label})
      ]);
      const titles=node('ul',{class:'news-titles'});
      for(const article of data.articles.filter(item=>item.category===category)){
        const entry=button(article.title,{class:'news-title',lang:'en','data-news-article':article.id,'aria-haspopup':'false'});
        entry.onclick=()=>{
          saved.listTop=window.scrollY;saved.articleId=article.id;saved.sentenceId=null;saved.englishTop=0;saved.koreanTop=0;
          detail(article,true);persist();
        };
        titles.append(node('li',{},[entry]));
      }
      section.append(titles);root.append(section);
    }
    main().replaceChildren(root);
    const token=turn;
    requestAnimationFrame(()=>{if(!active||token!==turn||saved.articleId)return;window.scrollTo(0,saved.listTop);if(focusId)Array.from(root.querySelectorAll('[data-news-article]')).find(item=>item.dataset.newsArticle===focusId)?.focus({preventScroll:true});});
  }
  function source(article){
    const details=node('details',{class:'news-source'}),summary=node('summary',{text:'출처','aria-label':'기사 출처와 이용 조건'});
    const body=node('div',{class:'news-source-panel'});
    body.append(node('strong',{text:article.title,lang:'en'}));
    if(article.titleKo)body.append(node('p',{text:article.titleKo}));
    body.append(node('p',{text:[article.author,article.source,String(article.publishedAt||'').slice(0,10)].filter(Boolean).join(' · ')}));
    body.append(node('p',{text:'한국어는 정보카에서 번역했습니다. 원문의 의미와 논지는 저자의 견해입니다.'}));
    const links=node('div',{class:'news-source-links'},[
      node('a',{href:sourceURL(article.url),target:'_blank',rel:'noopener noreferrer',text:'LSE 원문 열기'}),
      node('a',{href:'https://creativecommons.org/licenses/by/4.0/',target:'_blank',rel:'noopener noreferrer',text:'CC BY 4.0'})
    ]);
    body.append(links);details.append(summary,body);return details;
  }
  function groupSentences(article,language){
    const fragment=document.createDocumentFragment();let last=null,group;
    for(const [index,sentence] of article.sentences.entries()){
      const paragraph=Number.isInteger(sentence.paragraph)?sentence.paragraph:index;
      if(last!==paragraph){group=node('div',{class:'news-paragraph'});fragment.append(group);last=paragraph;}
      if(language==='en'){
        const item=button(sentence.en,{class:'news-sentence',lang:'en','data-news-sentence':sentence.id,'aria-pressed':'false','aria-controls':'newsKorean'});
        item.onclick=()=>select(article,sentence.id,true);group.append(item);
      }else group.append(node('p',{class:'news-translation',lang:'ko','data-news-translation':sentence.id,text:sentence.ko}));
    }
    return fragment;
  }
  function grammar(article){
    const section=node('section',{class:'news-grammar','aria-labelledby':'newsGrammarHeading'},[node('h3',{id:'newsGrammarHeading',text:'문법 설명'})]);
    let count=0;
    for(const [index,sentence] of article.sentences.entries())for(const entry of Array.isArray(sentence.grammar)?sentence.grammar:[]){
      if(!entry||typeof entry.phrase!=='string'||!sentence.en.includes(entry.phrase)||typeof entry.explanation!=='string')continue;
      const item=node('article',{class:'news-grammar-item','data-news-grammar':sentence.id},[
        node('p',{class:'news-grammar-phrase',text:entry.phrase,lang:'en'}),
        node('h4',{text:entry.title||'문장 구조'}),
        node('p',{text:entry.explanation})
      ]);
      const locate=button('원문 문장 '+(index+1),{class:'news-grammar-locate'});
      locate.onclick=()=>{
        select(article,sentence.id,false);
        const target=Array.from(main().querySelectorAll('[data-news-sentence]')).find(item=>item.dataset.newsSentence===sentence.id);
        const pane=document.querySelector('#newsEnglish');reveal(pane,target);target?.focus({preventScroll:true});persist();
      };
      item.append(locate);section.append(item);count++;
    }
    if(!count)section.append(node('p',{text:'이 기사의 문법 설명을 준비 중입니다.'}));
    return section;
  }
  function reveal(pane,target){
    if(!pane||!target)return;
    const bounds=pane.getBoundingClientRect(),rect=target.getBoundingClientRect();
    pane.scrollTop=Math.max(0,pane.scrollTop+rect.top-bounds.top-44);
  }
  function select(article,id,move,remember=true){
    if(!active||saved.articleId!==article.id||!article.sentences.some(sentence=>sentence.id===id))return;
    saved.sentenceId=id;
    for(const row of main().querySelectorAll('[data-news-sentence]')){const selected=row.dataset.newsSentence===id;row.setAttribute('aria-pressed',String(selected));row.classList.toggle('is-selected',selected);}
    let target;
    for(const row of main().querySelectorAll('[data-news-translation]')){const selected=row.dataset.newsTranslation===id;row.classList.toggle('is-selected',selected);if(selected)target=row;}
    for(const row of main().querySelectorAll('[data-news-grammar]'))row.classList.toggle('is-selected',row.dataset.newsGrammar===id);
    const status=main().querySelector('#newsSelectionStatus');if(status)status.textContent=(article.sentences.findIndex(sentence=>sentence.id===id)+1)+'번 문장의 번역을 표시합니다.';
    if(move)reveal(document.querySelector('#newsKorean'),target);
    if(remember)persist();
  }
  function back(){
    if(!active||!saved.articleId)return;
    const previous=saved.articleId;saved.articleId=null;saved.sentenceId=null;saved.englishTop=0;saved.koreanTop=0;
    list(previous);write();
  }
  function detail(article,focus=false){
    if(!active)return;
    const englishTop=saved.englishTop,koreanTop=saved.koreanTop,token=turn;
    document.body.classList.add('news-detail');
    const backButton=button('‹ 목록',{class:'news-back','aria-label':'뉴스 목록으로 돌아가기'});backButton.onclick=back;
    const shell=node('article',{class:'news-reader','aria-labelledby':'newsArticleHeading'});
    shell.append(node('div',{class:'news-reader-heading'},[
      backButton,node('h1',{id:'newsArticleHeading',lang:'en',text:article.title,title:article.title}),source(article)
    ]));
    const english=node('section',{id:'newsEnglish',class:'news-pane news-english',tabindex:'0','aria-labelledby':'newsEnglishHeading'},[
      node('h2',{id:'newsEnglishHeading',text:'English'}),groupSentences(article,'en')
    ]);
    const korean=node('section',{id:'newsKorean',class:'news-pane news-korean',tabindex:'0','aria-labelledby':'newsKoreanHeading'},[
      node('h2',{id:'newsKoreanHeading',text:'한국어'}),groupSentences(article,'ko'),grammar(article)
    ]);
    shell.append(node('div',{class:'news-panes'},[english,korean]));
    shell.append(node('span',{id:'newsSelectionStatus',class:'news-sr-only',role:'status','aria-live':'polite'}));
    main().replaceChildren(shell);window.scrollTo(0,0);
    english.addEventListener('scroll',scheduleSave,{passive:true});korean.addEventListener('scroll',scheduleSave,{passive:true});
    if(saved.sentenceId)select(article,saved.sentenceId,false,false);
    requestAnimationFrame(()=>{
      if(!active||token!==turn||saved.articleId!==article.id)return;
      english.scrollTop=englishTop;korean.scrollTop=koreanTop;
      if(focus)backButton.focus({preventScroll:true});
    });
  }
  async function open(){
    active=true;const token=++turn;document.body.classList.add('news-mode');
    main().replaceChildren(node('p',{class:'news-loading',text:'뉴스 불러오는 중…',role:'status'}));
    try {
      await load();if(!active||token!==turn)return;
      const article=articleById(saved.articleId);
      if(article)detail(article);else{saved.articleId=null;saved.sentenceId=null;list();}
    }catch{
      if(!active||token!==turn)return;
      const retry=button('다시 불러오기',{class:'news-back'});retry.onclick=open;
      main().replaceChildren(node('section',{class:'news-error'},[node('h1',{text:'뉴스'}),node('p',{text:'뉴스 자료를 불러오지 못했어요. 연결을 확인한 뒤 다시 시도해 주세요.',role:'status'}),retry]));
    }
  }
  function leave(){
    persist();active=false;++turn;clearTimeout(saveTimer);saveTimer=null;
    document.body.classList.remove('news-mode','news-detail');
  }
  document.addEventListener('keydown',event=>{
    if(!active||event.defaultPrevented||event.key!=='Escape')return;
    const details=main().querySelector('.news-source[open]');
    if(details){details.open=false;details.querySelector('summary')?.focus({preventScroll:true});}
    else if(saved.articleId)back();
  });
  window.addEventListener('pagehide',persist);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)persist();});
  window.News={open,leave};
})();
