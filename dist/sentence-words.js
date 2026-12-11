/* Select visible English in any reader without rewriting its text or gesture handlers. */
(() => {
  'use strict';
  const SENTENCE = [
    '.lw-gap','.lw-answer-english','.lw-source-english','.lw-news-example','.sentence-english','.tr-correct','.tr-detail-english','.se-english',
    '.news-sentence','.wb-examples p[lang="en"]','.lab-example',
    '.lab-pattern-examples p[lang="en"]','.lab-more-examples li>p:first-child',
    '.lab-correct>p','.lab-compare-example','.lab-quiz-question',
    '.pron-target-en','.pron-result-context>p[lang="en"]',
    '.word-prompt .question','#feedback>.feedback>p[lang="en"]',
    '#feedback>.feedback>strong[lang="en"]','#menuAudioCurrent'
  ].join(',');
  const EXCLUDED = 'input,textarea,select,a,summary,[contenteditable]:not([contenteditable="false"]),[hidden],[inert],[aria-hidden="true"],[data-word-save-disabled],.lab-wrong,.is-wrong,.sentence-diff,.tr-your-answer,.sw-word-picker';
  const WORD = /^\p{Script=Latin}[\p{Script=Latin}\p{M}]*(?:['’‘-]\p{Script=Latin}[\p{Script=Latin}\p{M}]*)*$/u;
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
  const usableTranslation=value=>{const result=clean(value);return ['해석을 불러오고 있어요…','해석을 불러오고 있어요...','한국어 해석이 등록되지 않은 표현입니다.'].includes(result)?'':result;};
  function translationFor(source){
    const news=source.closest('[data-news-sentence]');
    if(news){const id=news.dataset.newsSentence;return usableTranslation(text([...document.querySelectorAll('[data-news-translation]')].find(row=>row.dataset.newsTranslation===id)));}
    // Explanation buttons already carry the exact English/Korean pair, including list
    // grammar examples whose translation is separated from the sentence by audio actions.
    const context=source.closest('.sentence-card,.se-sentence,.wb-examples li,.lab-card,.pron-target-motion-card,.pron-result-context,.word-prompt,#tr-feedback,#feedback');
    if(context)for(const button of context.querySelectorAll('[data-se-payload]')){
      try{const pair=JSON.parse(button.dataset.sePayload);if(clean(pair.english)===text(source)&&usableTranslation(pair.korean))return usableTranslation(pair.korean);}catch{}
    }
    const pair=source.closest('.sentence-copy,.se-sentence,.wb-examples li,.lab-inline-example,.lab-example-pair,.lab-pattern-examples li,.lab-more-examples li,.pron-target-motion-card,.pron-result-context,.word-prompt');
    if(pair)return usableTranslation(text(pair.querySelector('.sentence-korean,.se-korean,p[lang="ko"],.lab-translation,.pron-target-ko,.pron-result-context>p:not([lang="en"]),.translation')));
    const next=source.nextElementSibling;
    if(next?.matches('.sentence-korean,.lab-translation,.tr-feedback-korean,[lang="ko"]') || source.matches('#feedback>.feedback>p[lang="en"],.tr-detail-english')&&next?.matches('p')&&/[가-힣]/.test(next.textContent))return usableTranslation(text(next));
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
  function open(range,source,origin='tap'){
    const word=rangeText(range);
    if(!WORD.test(word)||word.length>60||!source||!visible(source))return false;
    clearPending();
    const host=source.closest('dialog[open]')||document.body;
    const sourceText=text(source),incomplete=/_+/.test(sourceText)||Boolean(source.querySelector('.blank'));
    ensurePopup(host);active={range:range.cloneRange(),source,word,sourceText,sentence:incomplete?'':sourceText,translation:incomplete?'':translationFor(source),origin};
    popup.querySelector('.sw-picked-word').textContent=word;
    const add=popup.querySelector('.sw-word-add');add.disabled=false;add.textContent='+';add.setAttribute('aria-label',word+' 나만의 단어장에 추가');add.title='나만의 단어장에 추가';
    popup.querySelector('.sw-word-status').textContent='';popup.classList.remove('is-saved','has-error');popup.hidden=false;
    try{if(popup.hasAttribute('popover')&&!popup.matches(':popover-open'))popup.showPopover();}catch{}
    highlight(active.range);position();
    mutationObserver?.disconnect();
    if(window.MutationObserver){mutationObserver=new MutationObserver(()=>{
      if(!active)return;
      if(!active.source.isConnected||!visible(active.source)||rangeText(active.range)!==active.word||text(active.source)!==active.sourceText)close();
    });mutationObserver.observe(document.querySelector('#main')||document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','open','inert','aria-hidden','data-word-save-disabled']});
      if(source.closest('dialog'))mutationObserver.observe(source.closest('dialog'),{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','open','inert','aria-hidden','data-word-save-disabled']});}
    return true;
  }
  async function save(){
    const selected=active;if(!selected||!popup||popup.hidden)return;
    const add=popup.querySelector('.sw-word-add');if(add.disabled)return;
    // Selectionchange and MutationObserver are asynchronous. Validate synchronously
    // at the save action so a fast + press never stores a previous word or card.
    if(!selected.source.isConnected||!visible(selected.source)||text(selected.source)!==selected.sourceText||rangeText(selected.range)!==selected.word||sourceFor(selected.range.startContainer)!==selected.source||sourceFor(selected.range.endContainer)!==selected.source){close();return;}
    if(selected.origin==='native'){
      const selection=window.getSelection(),range=selection&&!selection.isCollapsed&&selection.rangeCount?selection.getRangeAt(0):null;
      if(!range||!sameRange(selected.range,range)||sourceFor(range.startContainer)!==selected.source||sourceFor(range.endContainer)!==selected.source||rangeText(range)!==selected.word){nativeSelection();return;}
    }
    add.disabled=true;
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
  const sameRange=(first,second)=>Boolean(first&&second&&first.startContainer===second.startContainer&&first.startOffset===second.startOffset&&first.endContainer===second.endContainer&&first.endOffset===second.endOffset);
  function nativeSelection(expectedSource=null){
    selectionTimer=null;
    if(document.hidden)return false;
    const selection=window.getSelection();
    if(!selection||selection.isCollapsed||!selection.rangeCount){if(active?.origin==='native')close();return false;}
    const range=selection.getRangeAt(0),source=sourceFor(range.startContainer);
    if(!source||sourceFor(range.endContainer)!==source||!WORD.test(rangeText(range))||expectedSource&&source!==expectedSource){if(active)close();return false;}
    // A repeated browser selection event must not re-enable a saved + button.
    if(active?.origin==='native'&&active.source===source&&sameRange(active.range,range)){schedulePosition();return true;}
    // A long press can start a pending card gesture. End it before native selection handles move.
    window.MobileUI?.cancelMotion?.();return open(range,source,'native');
  }
  function wordAt(source,x,y){
    let caret;
    if(document.caretPositionFromPoint){const point=document.caretPositionFromPoint(x,y);if(point)caret={node:point.offsetNode,offset:point.offset};}
    else if(document.caretRangeFromPoint){const range=document.caretRangeFromPoint(x,y);if(range)caret={node:range.startContainer,offset:range.startOffset};}
    if(!caret||caret.node?.nodeType!==3||!source.contains(caret.node))return null;
    const value=caret.node.textContent,pattern=/\p{Script=Latin}[\p{Script=Latin}\p{M}]*(?:['’‘-]\p{Script=Latin}[\p{Script=Latin}\p{M}]*)*/gu;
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
  document.addEventListener('pointercancel',event=>{
    gesture=null;if(popup?.contains(event.target))return;
    const source=sourceFor(event.target);close();
    // Safari may cancel the pointer as it takes over native text selection, before
    // or after selectionchange. Re-read the still-selected word in either order.
    if(source)selectionTimer=setTimeout(()=>nativeSelection(source),0);
  },true);
  document.addEventListener('click',event=>{
    if(popup?.contains(event.target))return;
    if(event.defaultPrevented||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||event.detail===0)return;
    if(gesture?.moved||window.MobileUI?.isCardMoving?.())return;
    const source=sourceFor(event.target);if(!source)return;
    const selection=window.getSelection(),range=wordAt(source,event.clientX,event.clientY);gesture=null;
    if(range){
      const native=selection&&!selection.isCollapsed&&selection.rangeCount?selection.getRangeAt(0):null;
      if(native&&sameRange(native,range)){nativeSelection(source);return;}
      // An old native selection can survive a tap elsewhere on mobile. The
      // tapped glyph is authoritative; clear old handles before showing its +.
      if(native)selection.removeAllRanges();open(range,source);return;
    }
    // Retain a genuine selected word spanning nested highlight text nodes.
    if(selection&&!selection.isCollapsed&&selection.rangeCount){
      const native=selection.getRangeAt(0);
      if(sourceFor(native.startContainer)===source&&[...native.getClientRects()].some(rect=>event.clientX>=rect.left&&event.clientX<=rect.right&&event.clientY>=rect.top&&event.clientY<=rect.bottom))nativeSelection(source);
    }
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
