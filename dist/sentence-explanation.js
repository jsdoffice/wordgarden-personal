/* Offline, sentence-specific explanations with exact UTF-16 source ranges. */
(() => {
  'use strict';
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const normalize=value=>String(value||'').normalize('NFKC').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/\s+/g,' ').trim();
  const bucket=value=>{let h=5381;for(const c of normalize(value))h=((h*33)^c.codePointAt(0))>>>0;return(h%16).toString(16).padStart(2,'0');};
  const url=path=>path+'?v='+encodeURIComponent(document.documentElement.dataset.release||'');
  const shards=new Map();let definitions,dialog,body,opener,requestId=0,payload,current,resizeObserver;
  const button=(data,label='설명 보기')=>data?.english?`<button type="button" class="se-trigger" data-no-swipe data-se-payload="${esc(JSON.stringify(data))}" aria-haspopup="dialog">${esc(label)}</button>`:'';
  async function load(path){const response=await fetch(url(path));if(!response.ok)throw Error('설명을 불러오지 못했어요.');return response.json();}
  function rules(){if(!definitions)definitions=load('sentence-explanation-rules.json').catch(e=>{definitions=null;throw e;});return definitions;}
  function shard(key){const id=bucket(key);if(shards.has(id)){const p=shards.get(id);shards.delete(id);shards.set(id,p);return p;}const p=load('explanations/'+id+'.json').catch(e=>{shards.delete(id);throw e;});shards.set(id,p);if(shards.size>3)shards.delete(shards.keys().next().value);return p;}
  function ranges(text,spans){
    const valid=(spans||[]).filter(s=>Number.isInteger(s.start)&&Number.isInteger(s.end)&&s.start>=0&&s.end>s.start&&s.end<=text.length&&!/[\uDC00-\uDFFF]/.test(text[s.start])&&!(s.end<text.length&&/[\uDC00-\uDFFF]/.test(text[s.end]))).sort((a,b)=>a.start-b.start||a.end-b.end);
    const merged=[];for(const s of valid){const last=merged.at(-1);if(last&&(s.start<=last.end||!text.slice(last.end,s.start).trim()))last.end=Math.max(last.end,s.end);else merged.push({start:s.start,end:s.end});}return merged;
  }
  function marked(text,spans){let at=0,html='';for(const s of ranges(text,spans)){html+=esc(text.slice(at,s.start))+'<mark class="se-mark">'+esc(text.slice(s.start,s.end))+'</mark>';at=s.end;}return html+esc(text.slice(at));}
  function quote(text,spans){return ranges(text,spans).map(s=>text.slice(s.start,s.end)).join(' … ');}
  function layout(){if(!current||!dialog?.open)return;const head=body.querySelector('.se-sentence');if(!head)return;const naturalHeight=head.offsetHeight-(head.classList.contains('is-sticky')?(Number.parseFloat(getComputedStyle(head).paddingTop)||0):0);head.classList.toggle('is-sticky',naturalHeight<=Math.min(260,body.clientHeight*.44));body.style.setProperty('--se-sentence-height',head.offsetHeight+'px');}
  function select(index,scroll=false){
    if(!current||!current.items[index])return;current.active=index;const row=current.items[index];body.querySelector('.se-english').innerHTML=marked(current.text,row.spans);
    body.querySelectorAll('[data-se-focus]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.seFocus)===index)));
    body.querySelectorAll('.se-item[data-se-item]').forEach(card=>card.classList.toggle('is-active',Number(card.dataset.seItem)===index));
    const label=body.querySelector('.se-selection');const title=row.item.title||row.rule.title,phrase=quote(current.text,row.spans);label.textContent=normalize(title).toLowerCase()===normalize(phrase).toLowerCase()?title:title+' · '+phrase;layout();
    if(scroll){const head=body.querySelector('.se-sentence'),r=body.querySelector('.se-english').getBoundingClientRect(),b=body.getBoundingClientRect();if(!head.classList.contains('is-sticky')&&(r.top<b.top+8||r.bottom>b.bottom-8))body.scrollTo({top:0,behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});}
  }
  function ensureDialog(){
    if(dialog)return;dialog=document.createElement('dialog');dialog.id='sentenceExplanationDialog';dialog.className='se-dialog';dialog.setAttribute('aria-labelledby','se-title');
    dialog.innerHTML='<div class="se-toolbar"><h2 id="se-title">문장 설명</h2><button type="button" class="se-close" aria-label="문장 설명 닫기">닫기</button></div><div class="se-body" tabindex="-1"></div>';
    document.body.append(dialog);body=dialog.querySelector('.se-body');dialog.querySelector('.se-close').addEventListener('click',close);
    dialog.addEventListener('cancel',e=>{e.preventDefault();close();});dialog.addEventListener('click',e=>{if(e.target!==dialog)return;const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();});dialog.addEventListener('keydown',e=>e.stopPropagation());
    dialog.addEventListener('close',()=>{if(dialog.open)return;requestId++;current=null;document.documentElement.classList.remove('se-open');document.body.classList.remove('se-open');if(opener?.isConnected)opener.focus({preventScroll:true});payload=null;window.AppUpdates?.applyIfReady?.();});
    body.addEventListener('click',e=>{const focus=e.target.closest('[data-se-focus]');if(focus){select(Number(focus.dataset.seFocus),true);return;}if(e.target.closest('[data-se-retry]')&&payload)populate(payload);});
    if(window.ResizeObserver){resizeObserver=new ResizeObserver(layout);resizeObserver.observe(dialog);}
  }
  function close(){if(dialog?.open)dialog.close();}
  const safeLink=source=>{try{const u=new URL(source.url);return /^https?:$/.test(u.protocol)&&!u.username&&!u.password?`<a href="${esc(u.href)}" target="_blank" rel="noopener noreferrer">${esc(source.publisher?source.publisher+' · '+(source.title||'자료'):source.title||u.hostname)}</a>`:'';}catch{return '';}};
  function header(data,entry,pending=false){const ko=entry?.korean||data.korean||'';return `<section class="se-sentence"><p class="se-english" lang="en">${esc(normalize(data.english))}</p><p class="se-korean">${ko?esc(ko):pending?'해석을 불러오고 있어요…':'한국어 해석이 등록되지 않은 표현입니다.'}</p>${entry?.translationNote?`<p class="se-translation-note">해석 참고 · ${esc(entry.translationNote)}</p>`:''}${entry?.translationKind==='automatic'?'<span class="se-auto">자동 번역을 바탕으로 보완한 해석</span>':''}<p class="se-selection" role="status" aria-live="polite"></p></section>`;}
  const priorities={'gr-multiword':0,'gr-idiom':0,'gr-to-infinitive':1,'gr-to-preposition':2,'gr-gerund':2,'gr-object-infinitive':2,'gr-modal-base':3,'gr-do-base':3,'gr-third-person-s':3,'gr-plural-irregular':4,'gr-plural-regular':4,'gr-passive':4,'gr-passive-chains':4,'gr-agreement':6,'gr-countability':9,'gr-preposition':9,'gr-articles':9};
  function render(data,entry,common){
    const text=normalize(data.english),defs=Array.isArray(common.rules)?Object.fromEntries(common.rules.map(r=>[r.id,r])):common.rules||{},sourceDefs=Array.isArray(common.sources)?Object.fromEntries(common.sources.map(s=>[s.id,s])):common.sources||{};
    const items=(entry?.items||[]).map((item,order)=>({item,rule:defs[item.ruleId],spans:ranges(text,item.spans),order})).filter(row=>row.rule&&row.spans.length).sort((a,b)=>(priorities[a.rule.id]??5)-(priorities[b.rule.id]??5)||a.order-b.order);
    current={text,items,active:0};let html=header(data,entry);const warnings=[...new Set([data.warning,...(entry?.warnings||[])].filter(Boolean))];
    if(warnings.length)html+=`<div class="se-warning" role="note">${warnings.map(w=>`<p>${esc(w)}</p>`).join('')}</div>`;
    const sourceIds=new Set();
    if(items.length){html+='<p class="se-guide">표현 버튼을 누르면 문장 안의 해당 부분이 표시돼요.</p><ol class="se-explanations">';
      for(const [index,row]of items.entries()){
        const {item,rule,spans}=row;for(const id of [...(rule.sourceIds||[]),...(item.sourceIds||[])])sourceIds.add(id);
        const detail=item.detail||'',evidence=quote(text,spans);
        html+=`<li class="se-item" data-se-item="${index}"><span class="se-category">${esc(rule.category||'문법')}</span><h3>${esc(item.title||rule.title)}</h3><button type="button" class="se-focus" data-se-focus="${index}" aria-pressed="false" aria-label="${esc(evidence)} · 문장에서 표시"><span lang="en">${esc(evidence)}</span><span class="se-focus-hint" aria-hidden="true">문장에서 보기</span></button>${detail?`<p class="se-context">${esc(detail)}</p>`:''}${rule.explanation&&rule.explanation!==detail?`<details class="se-background"><summary>기본 문법 참고</summary><p>${esc(rule.explanation)}</p></details>`:''}</li>`;
      }html+='</ol>';
    }else if(!entry)html+='<p class="se-message">이 표현은 아직 문장별 분석이 등록되지 않았어요. 아래 학습 메모를 확인하세요.</p>';
    if(entry?.structure?.length)html+=`<details class="se-structure-panel"><summary>문장 구조 보기</summary><dl class="se-structure">${entry.structure.map(s=>`<div><dt>${esc(s.label)}</dt><dd lang="en">${esc(s.text)}</dd></div>`).join('')}</dl></details>`;
    if(data.note)html+=`<section class="se-section"><h3>학습 메모</h3><p>${esc(data.note)}</p></section>`;
    const refs=[...(data.references||[]),...[...sourceIds].map(id=>sourceDefs[id]).filter(Boolean)],seen=new Set(),links=refs.filter(s=>s?.url&&!seen.has(s.url)&&seen.add(s.url)).map(safeLink).filter(Boolean);
    if(links.length)html+=`<section class="se-section se-sources"><h3>참고 자료</h3>${links.join('')}</section>`;
    html+='<p class="se-footnote">문장 분석과 해석은 학습용 자료입니다. 문맥에 따라 다른 분석이나 번역도 가능합니다.</p>';body.innerHTML=html;if(items.length)select(0);layout();
  }
  async function populate(data){const id=++requestId;current=null;body.innerHTML=header(data,null,true)+'<p class="se-message" role="status">설명을 불러오고 있어요…</p>';try{const [common,bank]=await Promise.all([rules(),shard(data.english)]);if(id!==requestId||!dialog.open)return;render(data,bank[normalize(data.english)],common);}catch{if(id===requestId&&dialog.open)body.innerHTML=header(data,null)+'<p class="se-message" role="alert">설명을 불러오지 못했어요. 연결을 확인한 뒤 다시 시도해 주세요.</p><button type="button" class="se-trigger" data-se-retry>다시 불러오기</button>';}}
  function open(data,trigger){if(!data?.english)return;ensureDialog();dialog.toggleAttribute('data-word-save-disabled',/^문법적으로 틀린 예문/.test(data.warning||''));window.MobileUI?.cancelMotion?.();opener=trigger||document.activeElement;payload=data;document.documentElement.classList.add('se-open');document.body.classList.add('se-open');if(!dialog.open)dialog.showModal();body.scrollTop=0;dialog.scrollTop=0;populate(data);dialog.querySelector('.se-close').focus({preventScroll:true});}
  document.addEventListener('click',event=>{const target=event.target.closest?.('[data-se-payload]');if(!target||target.disabled)return;event.preventDefault();event.stopImmediatePropagation();try{open(JSON.parse(target.getAttribute('data-se-payload')),target);}catch{}},true);
  window.SentenceExplanation={button,open,close,normalize,bucket};
})();
