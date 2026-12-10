/* Restore on a page without the learning app's unload/checkpoint writers. */
(() => {
  'use strict';
  const api=window.DeviceBackup,$=id=>document.getElementById(id),old=location.origin!==api.targetOrigin;
  const status=text=>{$('status').textContent=text;};let busy=false;
  $('choose').onclick=()=>$('file').click();
  $('file').onchange=async event=>{
    const file=event.target.files[0];if(!file||busy)return;
    busy=true;
    try{
      if(file.size>api.maxBytes)throw Error('백업 파일이 너무 커요. 올바른 정단어 백업 파일을 선택해 주세요.');
      const payload=JSON.parse(await file.text()),snapshot=api.parse(payload);
      const note=payload.version===1?'\n예전 형식 백업에는 카드·재생 위치가 없어 해당 위치는 초기화됩니다.':'';
      if(!confirm('이 주소의 현재 기록을 백업 파일의 기록으로 바꿀까요?'+note)){status('가져오기를 취소했어요. 기존 기록을 유지합니다.');return;}
      api.restore(snapshot);status('백업을 가져왔어요. 정단어를 열고 있어요.');location.replace('./');
    }catch(error){status(error.message||'올바른 정단어 백업 파일을 선택해 주세요.');}
    finally{busy=false;event.target.value='';}
  };
  $('download').onclick=()=>{try{api.download();status('전체 기록 백업 파일을 내려받았어요. 새 주소에서 이 파일을 가져와 주세요.');}catch(error){status(error.message||'백업을 만들지 못했어요.');}};
  if(old&&location.hash!=='#import'){
    $('heading').textContent='새 주소로 기록 옮기기';
    $('intro').textContent='먼저 전체 기록을 백업하고, 새 정단어 주소에서 백업 파일을 가져와 주세요. 원래 기록은 그대로 남습니다.';
    $('download').className='primary';
    status(api.moveReady?'전체 백업을 내려받은 뒤 새 주소를 열어 주세요.':'새 주소를 준비 중이에요. 지금은 전체 기록을 백업할 수 있습니다.');
  }
  if(old&&api.moveReady){const link=$('newSite');link.href=api.targetOrigin+'/move.html#import';link.target='_blank';link.rel='noopener';link.hidden=false;}
})();
