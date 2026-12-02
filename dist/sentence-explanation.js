/* Sentence explanations are compiled locally from the learning corpus; no account or API is required. */
(() => {
  'use strict';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const normalize = value => String(value || '').normalize('NFKC').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/\s+/g,' ').trim();
  const bucket = value => {let h=5381;for(const c of normalize(value))h=((h*33)^c.codePointAt(0))>>>0;return(h%16).toString(16).padStart(2,'0');};
  const url = path => path+'?v='+encodeURIComponent(document.documentElement.dataset.release || '');
  const shards = new Map();
  let definitions, dialog, body, opener, requestId=0, payload;
  const button = (data, label='설명 보기') => data?.english ? `<button type="button" class="se-trigger" data-no-swipe data-se-payload="${esc(JSON.stringify(data))}" aria-haspopup="dialog">${esc(label)}</button>` : '';
  async function load(path){const response=await fetch(url(path));if(!response.ok)throw Error('설명을 불러오지 못했어요.');return response.json();}
  function rules(){if(!definitions)definitions=load('sentence-explanation-rules.json').catch(e=>{definitions=null;throw e;});return definitions;}
  function shard(key){const id=bucket(key);if(shards.has(id)){const p=shards.get(id);shards.delete(id);shards.set(id,p);return p;}const p=load('explanations/'+id+'.json').catch(e=>{shards.delete(id);throw e;});shards.set(id,p);if(shards.size>3)shards.delete(shards.keys().next().value);return p;}
  function ensureDialog(){
    if(dialog)return;
    dialog=document.createElement('dialog');dialog.id='sentenceExplanationDialog';dialog.className='se-dialog';dialog.setAttribute('aria-labelledby','se-title');
    dialog.innerHTML='<div class="se-toolbar"><h2 id="se-title">문장 설명</h2><button type="button" class="se-close" aria-label="문장 설명 닫기">닫기</button></div><div class="se-body" tabindex="-1"></div>';
    document.body.append(dialog);body=dialog.querySelector('.se-body');
    dialog.querySelector('.se-close').addEventListener('click',close);
    dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
    dialog.addEventListener('click',e=>{if(e.target!==dialog)return;const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();});
    dialog.addEventListener('keydown',e=>{e.stopPropagation();});
    dialog.addEventListener('close',()=>{requestId++;document.documentElement.classList.remove('se-open');document.body.classList.remove('se-open');if(opener?.isConnected)opener.focus({preventScroll:true});payload=null;window.AppUpdates?.applyIfReady?.();});
    body.addEventListener('click',e=>{if(e.target.closest('[data-se-retry]')&&payload)populate(payload);});
  }
  function close(){if(dialog?.open)dialog.close();}
  const safeLink = source => {try{const u=new URL(source.url);return /^https?:$/.test(u.protocol)?`<a href="${esc(u.href)}" target="_blank" rel="noopener noreferrer">${esc(source.publisher?source.publisher+' · '+(source.title||'자료'):source.title||u.hostname)}</a>`:'';}catch{return '';}};
  function header(data, entry, pending=false){const ko=data.korean||entry?.korean||'';return `<section class="se-sentence"><p class="se-english" lang="en">${esc(data.english)}</p><p class="se-korean">${ko?esc(ko):pending?'해석을 불러오고 있어요…':'이 문장은 아직 한국어 해석이 등록되지 않았어요.'}</p>${!data.korean&&entry?.translationKind==='automatic'?'<span class="se-auto">자동 번역 · 표현과 문맥을 함께 확인하세요</span>':''}</section>`;}
  function cards(items){
    const merged=new Map();
    for(const value of items){const key=value.rule.id+'|'+(value.item.title||'');if(!merged.has(key))merged.set(key,[]);merged.get(key).push(value);}
    return [...merged.values()].map(values=>{
      const {rule,item}=values[0], evidence=[...new Set(values.flatMap(v=>Array.isArray(v.item.evidence)?v.item.evidence:[v.item.evidence]).filter(Boolean))];
      const details=[...new Set(values.map(v=>v.item.detail).filter(Boolean))];
      return '<article class="se-item"><h4>'+esc(item.title||rule.title)+'</h4>'+(evidence.length?'<p class="se-evidence" lang="en">'+esc(evidence.join(' · '))+'</p>':'')+(details.length>1?'<ul class="se-facts">'+details.map(d=>'<li>'+esc(d)+'</li>').join('')+'</ul>':details.length?'<p>'+esc(details[0])+'</p>':'')+(!details.includes(rule.explanation)?'<p class="se-rule">'+esc(rule.explanation)+'</p>':'')+'</article>';
    }).join('');
  }
  function render(data,entry,common){
    const defs=Array.isArray(common.rules)?Object.fromEntries(common.rules.map(r=>[r.id,r])):common.rules||{};
    const sourceDefs=Array.isArray(common.sources)?Object.fromEntries(common.sources.map(s=>[s.id,s])):common.sources||{};
    const sourceIds=new Set(), groups=new Map();
    for(const item of entry?.items||[]){const rule=defs[item.ruleId];if(!rule)continue;for(const id of [...(rule.sourceIds||[]),...(item.sourceIds||[])])sourceIds.add(id);const category=rule.category||'문법';if(!groups.has(category))groups.set(category,[]);groups.get(category).push({rule,item});}
    const warning=[data.warning,...(entry?.warnings||[])].filter(Boolean);
    let html=header(data,entry);
    if(warning.length)html+=`<div class="se-warning" role="note">${warning.map(w=>`<p>${esc(w)}</p>`).join('')}</div>`;
    if(entry?.structure?.length)html+=`<section class="se-section"><h3>문장 구조</h3><dl class="se-structure">${entry.structure.map(s=>`<div><dt>${esc(s.label)}</dt><dd lang="en">${esc(s.text)}</dd></div>`).join('')}</dl></section>`;
    for(const [category,items] of groups)html+=`<section class="se-section"><h3>${esc(category)}</h3>${cards(items)}</section>`;
    if(!entry)html+='<p class="se-message">이 표현은 아직 문장별 분석이 등록되지 않았어요. 아래 학습 메모를 확인하세요.</p>';
    if(data.note)html+=`<section class="se-section"><h3>학습 메모</h3><p>${esc(data.note)}</p></section>`;
    const references=[...(data.references||[]),...[...sourceIds].map(id=>sourceDefs[id]).filter(Boolean)];
    const seen=new Set(),links=references.filter(s=>s?.url&&!seen.has(s.url)&&seen.add(s.url)).map(safeLink).filter(Boolean);
    if(links.length)html+=`<section class="se-section se-sources"><h3>참고 자료</h3>${links.join('')}</section>`;
    html+='<p class="se-footnote">문장 분석은 학습을 돕기 위한 설명입니다. 문맥에 따라 다른 분석도 가능합니다.</p>';
    body.innerHTML=html;
  }
  async function populate(data){
    const id=++requestId;body.innerHTML=header(data,null,true)+'<p class="se-message" role="status">설명을 불러오고 있어요…</p>';
    try{const [common,bank]=await Promise.all([rules(),shard(data.english)]);if(id!==requestId||!dialog.open)return;render(data,bank[normalize(data.english)],common);}
    catch{if(id===requestId&&dialog.open)body.innerHTML=header(data,null)+'<p class="se-message" role="alert">설명을 불러오지 못했어요. 연결을 확인한 뒤 다시 시도해 주세요.</p><button type="button" class="se-trigger" data-se-retry>다시 불러오기</button>';}
  }
  function open(data,trigger){if(!data?.english)return;ensureDialog();window.MobileUI?.cancelMotion?.();opener=trigger||document.activeElement;payload=data;document.documentElement.classList.add('se-open');document.body.classList.add('se-open');if(!dialog.open)dialog.showModal();body.scrollTop=0;dialog.scrollTop=0;populate(data);dialog.querySelector('.se-close').focus({preventScroll:true});}
  document.addEventListener('click',event=>{const target=event.target.closest?.('[data-se-payload]');if(!target||target.disabled)return;event.preventDefault();event.stopImmediatePropagation();try{open(JSON.parse(target.getAttribute('data-se-payload')),target);}catch{}},true);
  window.SentenceExplanation={button,open,close,normalize,bucket};
})();
