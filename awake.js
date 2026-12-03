// Keep one outstanding request or release at a time, including rapid navigation.
(() => {
  const key='fretlog-v91-awake', toggle=$('awakeEnabled'), scope=$('awakeScope');
  let prefs={enabled:false,scope:'practice'};
  try{Object.assign(prefs,JSON.parse(localStorage.getItem(key)));}catch{}
  toggle.checked=prefs.enabled;scope.value=prefs.scope;
  let lock=null,busy=false,pending=false,status='';
  const reader=()=>!!document.querySelector('.reader');
  function wanted(){
    return toggle.checked && !document.hidden && (scope.value==='app' ||
      (scope.value==='sheet'?reader():!$('page-practice').hidden || (reader() && Studio.busy())));
  }
  function show(msg){
    status=msg;if($('awakeBadge'))$('awakeBadge').hidden=!toggle.checked;
    for(const e of document.querySelectorAll('[data-awake]'))if(e.textContent!==msg)e.textContent=msg;
  }
  async function reconcile(){
    if(busy){pending=true;return;}busy=true;
    try{
      if(!wanted()){
        if(lock){const old=lock;lock=null;await old.release();}
        show(toggle.checked?'Screen awake · standby':'Screen awake · off');
      }else if(!navigator.wakeLock?.request){show('Screen awake · unsupported');}
      else if(lock&&!lock.released){show('Screen awake · active');}
      else{
        show('Requesting screen wake lock…');
        const acquired=await navigator.wakeLock.request('screen');
        if(!wanted()){await acquired.release();pending=true;}
        else{
          lock=acquired;show(acquired.released?'Screen awake · released':'Screen awake · active');
          acquired.addEventListener('release',()=>{if(lock===acquired){lock=null;show('Screen awake · released');}});
        }
      }
    }catch{show('Screen awake · unavailable');}
    finally{busy=false;if(pending){pending=false;reconcile();}}
  }
  function update(){try{localStorage.setItem(key,JSON.stringify({enabled:toggle.checked,scope:scope.value}));}catch{}reconcile();}
  toggle.onchange=scope.onchange=update;
  document.addEventListener('visibilitychange',reconcile);window.addEventListener('pageshow',reconcile);
  document.addEventListener('click',()=>{if(wanted()&&!lock&&!busy)reconcile();});
  const observer=new MutationObserver(()=>reconcile());
  observer.observe($('page-practice'),{attributes:true,attributeFilter:['hidden']});
  observer.observe(document.body,{childList:true});
  window.addEventListener('sheetopened',()=>{show(status);reconcile();});
  reconcile();
})();
