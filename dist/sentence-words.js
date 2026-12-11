/* Select visible English in any reader without rewriting its text or gesture handlers. */
(() => {
  'use strict';
  const SENTENCE = [
    '.sentence-english','.tr-correct','.tr-detail-english','.se-english',
    '.news-sentence','.wb-examples p[lang="en"]','.lab-example',
    '.lab-pattern-examples p[lang="en"]','.lab-more-examples li>p:first-child',
    '.lab-correct>p','.lab-compare-example','.lab-quiz-question',
    '.pron-target-en','.pron-result-context>p[lang="en"]',
    '.word-prompt .question','#feedback>.feedback>p[lang="en"]',
    '#feedback>.feedback>strong[lang="en"]','#menuAudioCurrent'
  ].join(',');
  const EXCLUDED = 'input,textarea,select,a,summary,[contenteditable]:not([contenteditable="false"]),[hidden],[inert],[aria-hidden="true"],.lab-wrong,.is-wrong,.sentence-diff,.tr-your-answer,.sw-word-picker';
  const WORD = /^[A-Za-z]+(?:['’-][A-Za-z]+)*$/;
  let popup=null,active=null,gesture=null,selectionTimer=null,closeTimer=null,mutationObserver=null,positionFrame=null;
  const clean = value => String(value||'').replace(/\s+/g,' ').trim();
  const text = element => clean(element?.textContent);
  const parent = node => node?.nodeType===1 ? node : node?.parentElement;
  const visible = element => {
    if(!element?.isConnected || element.closest(EXCLUDED))return false;
    if(!element.getClientRects().length)return false;
    const style=getComputedStyle(element);return style.visibility!=='hidden'&&style.display!=='none';
  };
  function sourceFor(node){
    const element=parent(node),source=element?.closest(SENTENCE);
    if(!source || !visible(source))return null;
    const control=element.closest('button,[role="button"]');
    // News intentionally uses sentence buttons; their normal bilingual selection still runs.
    if(control && !control.matches('.news-sentence'))return null;
    if(!source.closest('#main,dialog,#menuAudioBar'))return null;
    return source;
  }
  function translationFor(source){
    const news=source.closest('[data-news-sentence]');
    if(news){const id=news.dataset.newsSentence;return text([...document.querySelectorAll('[data-news-translation]')].find(row=>row.dataset.newsTranslation===id));}
    // Explanation buttons already carry the exact English/Korean pair, including list
    // grammar examples whose translation is separated from the sentence by audio actions.
    const context=source.closest('.sentence-card,.se-sentence,.wb-examples li,.lab-card,.pron-target-motion-card,.pron-result-context,.word-prompt,#tr-feedback,#feedback');
    if(context)for(const button of context.querySelectorAll('[data-se-payload]')){
      try{const pair=JSON.parse(button.dataset.sePayload);if(clean(pair.english)===text(source)&&clean(pair.korean))return clean(pair.korean);}catch{}
    }
    const pair=source.closest('.sentence-copy,.se-sentence,.wb-examples li,.lab-inline-example,.lab-example-pair,.lab-pattern-examples li,.lab-more-examples li,.pron-target-motion-card,.pron-result-context,.word-prompt');
    if(pair)return text(pair.querySelector('.sentence-korean,.se-korean,p[lang="ko"],.lab-translation,.pron-target-ko,.pron-result-context>p:not([lang="en"]),.translation'));
    const next=source.nextElementSibling;
    if(next?.matches('.lab-translation,.tr-feedback-korean,[lang="ko"]') || source.matches('#feedback>.feedback>p[lang="en"]')&&next?.matches('p')&&/[가-힣]/.test(next.textContent))return text(next);
    return '';
  }
  function rangeText(range){return clean(range?.toString?.());}
  function highlight(range){
    try{if(window.CSS?.highlights && window.Highlight)CSS.highlights.set('jvoca-word-selection',new Highlight(range));}catch{}
  }
  function clearHighlight(){try{window.CSS?.highlights?.delete('jvoca-word-selection');}catch{}}
  function clearPending(){clearTimeout(selectionTimer);selectionTimer=null;clearTimeout(closeTimer);closeTimer=null;}
  function close(){
    clearPending();active=null;gesture=null;clearHighlight();
    if(popup){try{if(popup.matches(':popover-open'))popup.hidePopover();}catch{}popup.hidden=true;}
    mutationObserver?.disconnect();mutationObserver=null;
  }
  function ensurePopup(host){
    if(!popup){
      popup=document.createElement('div');popup.className='sw-word-picker';popup.id='sentenceWordPicker';popup.hidden=true;
      popup.setAttribute('role','group');popup.setAttribute('aria-label','선택한 단어를 나만의 단어장에 저장');popup.setAttribute('data-no-swipe','');
      const word=document.createElement('strong');word.className='sw-picked-word';word.lang='en';
      const add=document.createElement('button');add.type='button';add.className='sw-word-add';add.setAttribute('aria-keyshortcuts','Alt+Enter');add.textContent='+';add.addEventListener('click',save);
      const dismiss=document.createElement('button');dismiss.type='button';dismiss.className='sw-word-close';dismiss.setAttribute('aria-label','단어 저장 닫기');dismiss.textContent='×';dismiss.addEventListener('click',close);
      const status=document.createElement('span');status.className='sw-word-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
      popup.append(word,add,dismiss,status);
      // Preserve a native selection while the user presses its add button.
      popup.addEventListener('pointerdown',event=>event.preventDefault());
      if(typeof popup.showPopover==='function')popup.setAttribute('popover','manual');
    }
    if(popup.parentElement!==host){try{if(popup.matches(':popover-open'))popup.hidePopover();}catch{}host.append(popup);}
    return popup;
  }
  function position(){
    positionFrame=null;if(!active||!popup||popup.hidden)return;
    if(!active.source.isConnected||rangeText(active.range)!==active.word||!visible(active.source)){close();return;}
    const rects=[...active.range.getClientRects()].filter(rect=>rect.width>0&&rect.height>0),rect=rects[0];
    if(!rect){close();return;}
    const viewport=window.visualViewport,left=viewport?.offsetLeft||0,top=viewport?.offsetTop||0,width=viewport?.width||window.innerWidth,height=viewport?.height||window.innerHeight;
    if(rect.bottom<top||rect.top>top+height){close();return;}
    popup.style.maxWidth=Math.max(0,width-20)+'px';
    const bounds=popup.getBoundingClientRect(),x=Math.max(left+10,Math.min(left+width-bounds.width-10,rect.left+(rect.width-bounds.width)/2));
    let y=rect.top-bounds.height-10;
    if(y<top+10)y=rect.bottom+10;
    y=Math.max(top+10,Math.min(top+height-bounds.height-10,y));
    popup.style.left=Math.round(x)+'px';popup.style.top=Math.round(y)+'px';
  }
  function schedulePosition(){if(active&&positionFrame===null)positionFrame=requestAnimationFrame(position);}
  function open(range,source){
    const word=rangeText(range);
    if(!WORD.test(word)||word.length>60||!source||!visible(source))return false;
    clearPending();
    const host=source.closest('dialog[open]')||document.body;
    ensurePopup(host);active={range:range.cloneRange(),source,word,sentence:text(source),translation:translationFor(source)};
    popup.querySelector('.sw-picked-word').textContent=word;
    const add=popup.querySelector('.sw-word-add');add.disabled=false;add.textContent='+';add.setAttribute('aria-label',word+' 나만의 단어장에 추가');add.title='나만의 단어장에 추가';
    popup.querySelector('.sw-word-status').textContent='';popup.classList.remove('is-saved','has-error');popup.hidden=false;
    try{if(popup.hasAttribute('popover')&&!popup.matches(':popover-open'))popup.showPopover();}catch{}
    highlight(active.range);position();
    mutationObserver?.disconnect();
    if(window.MutationObserver){mutationObserver=new MutationObserver(()=>{
      if(!active)return;
      if(!active.source.isConnected||!visible(active.source)||rangeText(active.range)!==active.word||text(active.source)!==active.sentence)close();
    });mutationObserver.observe(document.querySelector('#main')||document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','open','inert','aria-hidden']});
      if(source.closest('dialog'))mutationObserver.observe(source.closest('dialog'),{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','open','inert','aria-hidden']});}
    return true;
  }
  async function save(){
    const selected=active;if(!selected||!popup||popup.hidden)return;
    const add=popup.querySelector('.sw-word-add');if(add.disabled)return;add.disabled=true;
    let result;
    try{result=await window.PersonalVocabulary?.add?.({word:selected.word,sentence:selected.sentence,translation:selected.translation});}
    catch{result={ok:false,error:'단어를 저장하지 못했어요. 다시 눌러 주세요.'};}
    if(active!==selected)return;
    const status=popup.querySelector('.sw-word-status');
    if(result?.ok){
      popup.classList.add('is-saved');add.textContent='✓';add.setAttribute('aria-label','저장됨');
      status.textContent=result.duplicate?'이미 저장한 단어예요.':'나만의 단어장에 저장했어요.';
      closeTimer=setTimeout(()=>{if(active===selected)close();},1800);
    }else{
      add.disabled=false;popup.classList.add('has-error');status.textContent=String(result?.error||'단어 저장을 준비하고 있어요. 잠시 후 다시 눌러 주세요.');
    }
    position();
  }
  function nativeSelection(){
    selectionTimer=null;
    if(document.hidden)return;
    const selection=window.getSelection();if(!selection||selection.isCollapsed||!selection.rangeCount)return;
    const range=selection.getRangeAt(0),source=sourceFor(range.startContainer);
    if(!source||sourceFor(range.endContainer)!==source||!WORD.test(rangeText(range)))return;
    // A long press can start a pending card gesture. End it before native selection handles move.
    window.MobileUI?.cancelMotion?.();open(range,source);
  }
  function wordAt(source,x,y){
    let caret;
    if(document.caretPositionFromPoint){const point=document.caretPositionFromPoint(x,y);if(point)caret={node:point.offsetNode,offset:point.offset};}
    else if(document.caretRangeFromPoint){const range=document.caretRangeFromPoint(x,y);if(range)caret={node:range.startContainer,offset:range.startOffset};}
    if(!caret||caret.node?.nodeType!==3||!source.contains(caret.node))return null;
    const value=caret.node.textContent,pattern=/[A-Za-z]+(?:['’-][A-Za-z]+)*/g;
    for(const match of value.matchAll(pattern)){
      const start=match.index,end=start+match[0].length;
      if(caret.offset<start||caret.offset>end)continue;
      const range=document.createRange();range.setStart(caret.node,start);range.setEnd(caret.node,end);
      if([...range.getClientRects()].some(rect=>x>=rect.left-1&&x<=rect.right+1&&y>=rect.top&&y<=rect.bottom))return range;
    }
    return null;
  }
  document.addEventListener('pointerdown',event=>{
    if(event.isPrimary===false||event.button>0)return;
    if(popup?.contains(event.target))return;
    clearTimeout(selectionTimer);selectionTimer=null;
    if(active)close();
    gesture={x:event.clientX,y:event.clientY,id:event.pointerId,moved:false,time:performance.now()};
  },true);
  document.addEventListener('pointermove',event=>{
    if(!gesture||gesture.id!==event.pointerId)return;
    if(Math.hypot(event.clientX-gesture.x,event.clientY-gesture.y)>12){gesture.moved=true;if(active)close();}
  },{capture:true,passive:true});
  document.addEventListener('pointercancel',()=>{gesture=null;close();},true);
  document.addEventListener('click',event=>{
    if(popup?.contains(event.target))return;
    if(event.defaultPrevented||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||event.detail===0)return;
    if(gesture?.moved||window.MobileUI?.isCardMoving?.())return;
    const source=sourceFor(event.target);if(!source)return;
    const selection=window.getSelection();
    if(selection&&!selection.isCollapsed&&WORD.test(clean(selection.toString()))){nativeSelection();gesture=null;return;}
    const range=wordAt(source,event.clientX,event.clientY);gesture=null;
    if(range)open(range,source);
  });
  document.addEventListener('selectionchange',()=>{
    clearTimeout(selectionTimer);
    if(popup?.contains(document.activeElement))return;
    selectionTimer=setTimeout(nativeSelection,100);
  });
  document.addEventListener('keydown',event=>{
    if(!active)return;
    if(event.key==='Escape'){event.preventDefault();close();}
    else if(event.key==='Enter'&&event.altKey){event.preventDefault();save();}
  },true);
  document.addEventListener('scroll',event=>{if(popup?.contains(event.target))return;schedulePosition();},{capture:true,passive:true});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)close();});
  window.addEventListener('resize',schedulePosition);window.visualViewport?.addEventListener('resize',schedulePosition);window.visualViewport?.addEventListener('scroll',schedulePosition);
  window.addEventListener('pagehide',close);
  window.SentenceWords={close};
})();
