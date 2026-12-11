/* Licensed news reading, with sentence-aligned Korean translations. */
(() => {
  'use strict';
  const KEY='jungboka-news-v1';
  let active=false,turn=0,data=null,request=null,saveTimer=null,surface=0,audioStamp='',lastCueId=null,lastAudio=null;
  let audioRows=[],audioById=new Map(),audioReady=false,audioPreparing=null;
  let saved={articleId:null,sentenceId:null,englishTop:0,koreanTop:0,listTop:0,followAudio:true};
  const position=value=>Number.isFinite(value)?Math.max(0,Math.min(10000000,value)):0;
  try {
    const value=JSON.parse(localStorage.getItem(KEY)||'null');
    if(value&&typeof value==='object')saved={
      articleId:typeof value.articleId==='string'?value.articleId:null,
      sentenceId:typeof value.sentenceId==='string'?value.sentenceId:null,
      englishTop:position(value.englishTop),koreanTop:position(value.koreanTop),listTop:position(value.listTop),followAudio:value.followAudio!==false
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
  function prepareAudio(){
    if(window.NewsAudio?.available?.()){audioReady=true;return Promise.resolve(true);}
    if(!audioPreparing)audioPreparing=Promise.resolve().then(()=>window.NewsAudio?.load?.()).then(value=>{
      audioReady=Boolean(value&&window.NewsAudio?.available?.());return audioReady;
    }).catch(()=>{audioReady=false;return false;}).finally(()=>{audioPreparing=null;});
    return audioPreparing;
  }
  function audioNotice(message){
    if(typeof window.toast==='function')window.toast(message);
    const status=main().querySelector('#newsSelectionStatus');if(status)status.textContent=message;
  }
  async function load(){
    if(data)return data;
    if(!request)request=Promise.all([fetch('./news-data.json').then(response=>{
      if(!response.ok)throw Error('news data unavailable');return response.json();
    }),prepareAudio()]).then(([value])=>{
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
      data=value;
      audioRows=[];audioById=new Map();
      for(const article of value.articles)for(const sentence of article.sentences){
        const id='news:'+article.id+':'+sentence.id;
        const row={id,english:sentence.en,tts:false,lang:'en-US',rate:1,audioOwnerPage:'news',audioOwnerId:id};
        audioRows.push(row);audioById.set(id,{article,sentence,row});
      }
      return value;
    }).catch(error=>{request=null;throw error;});
    return request;
  }
  function articleById(id){return data?.articles.find(article=>article.id===id);}
  function main(){return document.querySelector('#main');}
  function audioState(){return window.MenuAudio?.getState?.()||lastAudio;}
  function audioCue(value){
    if(!value||!['loading','playing','paused'].includes(value.phase)||value.panelOpen===false)return null;
    if(value.sourcePage!=='news'&&value.item?.audioOwnerPage!=='news')return null;
    const cue=audioById.get(value.item?.id);
    return cue&&cue.row.english===String(value.item?.english||'').trim()?cue:null;
  }
  function audioAllButton(){
    const entry=button('전체 반복듣기',{class:'news-audio-button','data-news-audio-all':'','aria-label':'뉴스 20편 전체 반복듣기'});
    entry.onclick=()=>startAudio(true);return entry;
  }
  function revealAudio(pane,target){
    if(!pane||!target)return;
    const bounds=pane.getBoundingClientRect(),rect=target.getBoundingClientRect();
    if(rect.top<bounds.top+43||rect.top>=bounds.bottom-16||rect.bottom>bounds.bottom-8)reveal(pane,target);
  }
  function syncAudio(value,force=false){
    lastAudio=value;
    if(!active||!data)return;
    const cue=audioCue(value),stamp=[surface,cue?.row.id||'',value?.phase||''].join('|');
    if(!force&&stamp===audioStamp)return;
    audioStamp=stamp;
    for(const title of main().querySelectorAll('[data-news-article]')){
      const playing=Boolean(cue&&title.dataset.newsArticle===cue.article.id);
      title.classList.toggle('is-playing',playing);title.setAttribute('aria-current',String(playing));
    }
    if(cue&&saved.articleId&&saved.followAudio&&saved.articleId!==cue.article.id){
      capture();saved.articleId=cue.article.id;saved.sentenceId=cue.sentence.id;saved.englishTop=0;saved.koreanTop=0;
      detail(cue.article);write();return;
    }
    let englishTarget,koreanTarget;
    for(const row of main().querySelectorAll('[data-news-sentence]')){
      const playing=Boolean(cue&&saved.articleId===cue.article.id&&row.dataset.newsSentence===cue.sentence.id);
      row.classList.toggle('is-playing',playing);row.setAttribute('aria-current',String(playing));if(playing)englishTarget=row;
    }
    for(const row of main().querySelectorAll('[data-news-translation]')){
      const playing=Boolean(cue&&saved.articleId===cue.article.id&&row.dataset.newsTranslation===cue.sentence.id);
      row.classList.toggle('is-playing',playing);row.setAttribute('aria-current',String(playing));if(playing)koreanTarget=row;
    }
    const status=main().querySelector('#newsPlaybackState');
    if(status)status.textContent=englishTarget?(value.phase==='paused'?'일시정지':value.phase==='loading'?'음성 준비 중':'재생 중'):'';
    if(englishTarget&&(lastCueId!==cue.row.id||force)&&saved.followAudio){
      select(cue.article,cue.sentence.id,false,false);
      revealAudio(document.querySelector('#newsEnglish'),englishTarget);revealAudio(document.querySelector('#newsKorean'),koreanTarget);
      persist();
    }
    lastCueId=cue?.row.id||null;
  }
  function startAudio(all){
    if(!data||!window.MenuAudio?.start)return false;
    if(!audioReady||!window.NewsAudio?.available?.()){
      audioNotice('뉴스 음원을 준비하고 있어요. 준비 후 듣기를 다시 눌러 주세요.');
      prepareAudio().then(ready=>audioNotice(ready?'음원이 준비됐어요. 듣기를 눌러 주세요.':'뉴스 음원을 불러오지 못했어요. 인터넷 연결 후 다시 눌러 주세요.'));
      return false;
    }
    const article=articleById(saved.articleId),rows=all?audioRows:audioRows.filter(row=>audioById.get(row.id).article.id===article?.id);
    if(!rows.length)return false;
    const at=all?0:Math.max(0,rows.findIndex(row=>audioById.get(row.id).sentence.id===saved.sentenceId));
    const cue=audioById.get(rows[at].id);
    saved.followAudio=true;
    if(saved.articleId!==cue.article.id||!main().querySelector('#newsEnglish')){
      saved.articleId=cue.article.id;saved.sentenceId=cue.sentence.id;saved.englishTop=0;saved.koreanTop=0;detail(cue.article);
    }
    const started=window.MenuAudio.start(rows,at,{repeatAll:all,title:all?'뉴스 전체':'뉴스 · 이 기사'});
    syncAudio(audioState(),true);persist();return started;
  }
  function list(focusId=null){
    if(!active||!data)return;
    ++surface;
    document.body.classList.remove('news-detail');
    const root=node('section',{class:'news-list','aria-labelledby':'newsHeading'},[
      node('div',{class:'news-list-heading'},[node('h1',{id:'newsHeading',text:'뉴스'}),audioAllButton()])
    ]);
    for(const [category,label] of [['business','비즈니스'],['politics','정치']]){
      const section=node('section',{class:'news-category','aria-labelledby':'newsCategory-'+category},[
        node('h2',{id:'newsCategory-'+category,text:label})
      ]);
      const titles=node('ul',{class:'news-titles'});
      for(const article of data.articles.filter(item=>item.category===category)){
        const entry=button(article.title,{class:'news-title',lang:'en','data-news-article':article.id,'aria-haspopup':'false'});
        entry.onclick=()=>{
          const cue=audioCue(audioState());saved.followAudio=!cue||cue.article.id===article.id;
          saved.listTop=window.scrollY;saved.articleId=article.id;saved.sentenceId=null;saved.englishTop=0;saved.koreanTop=0;
          detail(article,true);persist();
        };
        titles.append(node('li',{},[entry]));
      }
      section.append(titles);root.append(section);
    }
    main().replaceChildren(root);
    syncAudio(audioState(),true);
    const token=turn;
    requestAnimationFrame(()=>{if(!active||token!==turn||saved.articleId)return;window.scrollTo(0,saved.listTop);if(focusId)Array.from(root.querySelectorAll('[data-news-article]')).find(item=>item.dataset.newsArticle===focusId)?.focus({preventScroll:true});});
  }
  function source(article){
    const details=node('details',{class:'news-source'}),summary=node('summary',{text:'출처','aria-label':'기사 출처와 이용 조건'});
    const body=node('div',{class:'news-source-panel'});
    body.append(node('strong',{text:article.title,lang:'en'}));
    if(article.titleKo)body.append(node('p',{text:article.titleKo}));
    body.append(node('p',{text:[article.author,article.source,String(article.publishedAt||'').slice(0,10)].filter(Boolean).join(' · ')}));
    body.append(node('p',{text:'한국어는 정단어에서 번역했습니다. 원문의 의미와 논지는 저자의 견해입니다.'}));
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
    const previous=saved.articleId;saved.articleId=null;saved.sentenceId=null;saved.englishTop=0;saved.koreanTop=0;saved.followAudio=false;
    list(previous);write();
  }
  function detail(article,focus=false){
    if(!active)return;
    ++surface;
    const englishTop=saved.englishTop,koreanTop=saved.koreanTop,token=turn;
    document.body.classList.add('news-detail');
    const backButton=button('‹ 목록',{class:'news-back','aria-label':'뉴스 목록으로 돌아가기'});backButton.onclick=back;
    const shell=node('article',{class:'news-reader','aria-labelledby':'newsArticleHeading'});
    shell.append(node('div',{class:'news-reader-heading'},[
      backButton,node('h1',{id:'newsArticleHeading',lang:'en',text:article.title,title:article.title}),source(article)
    ]));
    const listen=button('이 기사 듣기',{class:'news-audio-button','data-news-audio-article':'','aria-label':'현재 기사 영어로 듣기'});
    listen.onclick=()=>startAudio(false);
    const study=button('미니 수업',{class:'news-audio-button','aria-label':'이 기사로 미니 수업 시작'});study.onclick=()=>window.NewsStudy?.start(article);
    shell.append(node('div',{class:'news-audio-actions','aria-label':'뉴스 학습과 듣기'},[study,listen,audioAllButton()]));
    const english=node('section',{id:'newsEnglish',class:'news-pane news-english',tabindex:'0','aria-labelledby':'newsEnglishHeading'},[
      node('h2',{id:'newsEnglishHeading'},[node('span',{text:'English'}),node('span',{id:'newsPlaybackState',text:'',role:'status'})]),groupSentences(article,'en')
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
      syncAudio(audioState(),true);
    });
  }
  async function open(){
    active=true;const token=++turn;document.body.classList.add('news-mode');
    main().replaceChildren(node('p',{class:'news-loading',text:'뉴스 불러오는 중…',role:'status'}));
    try {
      await load();if(!active||token!==turn)return;
      const cue=audioCue(audioState());
      if(cue&&saved.followAudio&&saved.articleId!==cue.article.id){saved.articleId=cue.article.id;saved.sentenceId=cue.sentence.id;saved.englishTop=0;saved.koreanTop=0;}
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
  window.News={open,leave,audioItems:()=>audioRows.slice()};
  window.MenuAudio?.subscribe?.(value=>syncAudio(value));
})();
