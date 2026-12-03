// A device uploads only against the exact cloud revision it has acknowledged.
// Automatic incoming updates run only on Home with no open editor or practice attempt.
(() => {
  let auth, bound, base, busy=false, timer, epoch=0, again=false;
  const local=()=>localStorage.getItem('fretlog-v1')||'[]';
  const show=text=>{
    const last=auth && base?.last && !text.startsWith('Synced')?' · Last sync '+new Date(base.last).toLocaleString():'';
    $('syncmsg').textContent=text+last;$('syncBadge').textContent=text+last;
  };
  const stamp=()=>new Date().toISOString();
  function config(){
    const url=$('endpoint').value.trim().replace(/\/$/,''),key=$('apikey').value.trim();
    if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)||!key)throw Error('Enter the project URL and public key.');
    if(/^sb_secret_/.test(key))throw Error('Use a publishable key.');
    if(key.includes('.')){let role;try{role=JSON.parse(atob(key.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).role;}catch{}if(role!=='anon')throw Error('Use the public anon or publishable key.');}
    return {url,key};
  }
  function touchBase(row){base={revision:row.updated_at,last:stamp(),local:JSON.stringify(row.songs)};localStorage.setItem(bound.storage,JSON.stringify(base));}
  async function req(path,method,body,token,ctx=bound){
    const headers={apikey:ctx.key,'Content-Type':'application/json'};
    if(token)headers.Authorization='Bearer '+token;
    if(method==='PATCH'||path.startsWith('/rest/')&&method==='POST')headers.Prefer='return=representation';
    const r=await fetch(ctx.url+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
    if(r.status===401 && token){auth=null;authLock(false);clearTimeout(timer);}
    if(!r.ok)throw Error(r.status===401?'Sign in again. Your changes are saved on this device.':'Cloud request failed ('+r.status+'). Local changes are retained.');
    const t=await r.text();return t?JSON.parse(t):null;
  }
  function authLock(on){for(const id of ['endpoint','apikey','login'])$(id).disabled=on;}
  async function sync(intent='auto'){
    if(!auth)return;
    if(busy){again=true;return;}busy=true;const gen=epoch;
    try{
      if(!navigator.onLine)throw Error('Offline · changes queued on this device');
      const path='/rest/v1/libraries?user_id=eq.'+encodeURIComponent(auth.user.id);
      const rows=await req(path+'&select=songs,updated_at','GET',undefined,auth.access_token);
      if(gen!==epoch)return;
      let remote=rows[0],snapshot=local();const localAtStart=snapshot;
      if(remote)validLibrary(remote.songs);
      if(!remote && intent!=='push'){show('No cloud library. Choose Upload to start sync.');return;}
      const clean=base && sameLibrary(JSON.parse(snapshot),JSON.parse(base.local));
      const safeToReceive=!Studio.busy() && !$('page-home').hidden && !document.querySelector('.songview') && !document.hidden;
      const autoReceive=intent==='auto' && remote && clean && safeToReceive && !sameLibrary(remote.songs,JSON.parse(snapshot));
      if(intent==='pull' || autoReceive){
        if(!remote)return;
        if(Studio.busy() || document.querySelector('.songview'))throw Error('Finish practice and close the editor before downloading.');
        if(!sameLibrary(JSON.parse(snapshot),remote.songs)){
          if(!autoReceive && !confirm('Save a recovery copy on this device and replace song metadata with the cloud version?'))return;
          localStorage.setItem('fretlog-v9-before-download',snapshot);
          songs=remote.songs;save();render();
        }
        touchBase(remote);show('Synced · '+new Date(base.last).toLocaleString());return;
      }
      if(remote && sameLibrary(JSON.parse(snapshot),remote.songs)){
        // The server may reorder JSONB object keys.
        touchBase({...remote,songs:JSON.parse(snapshot)});show('Synced · '+new Date(base.last).toLocaleString());return;
      }
      const diverged=remote && (!base || remote.updated_at!==base.revision);
      let merged=false;
      if(diverged && base && remote && safeToReceive && intent==='auto'){
        const combined=mergeSongs(JSON.parse(base.local),JSON.parse(snapshot),remote.songs);
        if(combined){
          localStorage.setItem('fretlog-v9-before-download',snapshot);
          snapshot=JSON.stringify(combined);merged=true;
        }
      }
      if(!merged && (diverged || (!remote && base))){
        if(intent!=='push'){show('Cloud differs · review Upload or Download in Settings. Both copies retained.');return;}
        if(!confirm('Save the current cloud library as a recovery file, then upload this device’s version?'))return;
        if(remote){localStorage.setItem('fretlog-v9-cloud-recovery',JSON.stringify(remote.songs));download('fretlog-cloud-before-upload.json',JSON.stringify(remote.songs,null,2),'application/json');}
      } else if(!remote && !confirm('Create a cloud library from this device?'))return;
      const doc={songs:JSON.parse(snapshot),updated_at:stamp()};
      if(remote && Date.parse(doc.updated_at)<=Date.parse(remote.updated_at))doc.updated_at=new Date(Date.parse(remote.updated_at)+1).toISOString();
      const updated=remote?await req(path+'&updated_at=eq.'+encodeURIComponent(remote.updated_at),'PATCH',doc,auth.access_token):
        await req('/rest/v1/libraries','POST',{...doc,user_id:auth.user.id},auth.access_token);
      if(gen!==epoch)return;
      if(updated.length!==1)throw Error('Another device saved first. Both copies retained. Check sync again.');
      if(merged){
        if(local()!==localAtStart || Studio.busy() || document.querySelector('.songview') || $('page-home').hidden){
          show('Cloud merge saved. Local edits retained. Review both versions in Settings.');return;
        }
        songs=doc.songs;save();render();
      }
      touchBase({...updated[0],songs:doc.songs});show('Synced · '+new Date(base.last).toLocaleString());
      if(local()!==snapshot)again=true;
    }catch(e){show(e.message);}finally{busy=false;if(again){again=false;queue();}}
  }
  function queue(){if(!auth)return;clearTimeout(timer);show('Local changes saved · sync queued');timer=setTimeout(()=>sync(),1800);}
  window.addEventListener('librarysaved',queue);
  window.addEventListener('focus',()=>{if(auth&&!busy)sync();});
  window.addEventListener('online',()=>sync());window.addEventListener('offline',()=>show('Offline · saved on device'));
  let cfg={};try{cfg=JSON.parse(localStorage.getItem('fretlog-config')||'{}')||{};}catch{}$('endpoint').value=cfg.url||'';$('apikey').value=cfg.key||'';
  $('login').onclick=async()=>{
    try{authLock(true);const generation=++epoch;bound=config();const signed=await req('/auth/v1/token?grant_type=password','POST',{email:$('email').value,password:$('password').value},null);
      if(generation!==epoch)return;auth=signed;
      $('password').value='';localStorage.setItem('fretlog-config',JSON.stringify(bound));
      bound.storage='fretlog-v9-sync:'+bound.url+':'+auth.user.id;
      base=JSON.parse(localStorage.getItem(bound.storage)||'null');await sync();
    }catch(e){auth=null;authLock(false);show(e.message);}
  };
  $('push').onclick=()=>auth?sync('push'):show('Sign in first.');$('pull').onclick=()=>auth?sync('pull'):show('Sign in first.');
  $('logout').onclick=()=>{if(busy){show('Wait for the current sync to finish.');return;}epoch++;clearTimeout(timer);auth=null;base=null;authLock(false);show('Signed out · saved on device');};
  $('cloudRecovery').onclick=()=>{const data=localStorage.getItem('fretlog-v9-cloud-recovery');if(data)download('fretlog-cloud-recovery.json',data,'application/json');else show('No displaced cloud copy on this device.');};
  $('recover').onclick=()=>{const data=localStorage.getItem('fretlog-v9-before-download');if(data)download('fretlog-recovery.json',data,'application/json');else show('No prior download recovery copy on this device.');};
})();
// Song IDs are the unit of conflict. Concurrent changes to one song always need review.
function mergeSongs(base,device,cloud){
  if([...base,...device,...cloud].some(s=>s.id==null))return null;
  const map=rows=>new Map(rows.map(s=>[String(s.id),s]));
  const [old,local,remote]=[base,device,cloud].map(map);
  const result=[];
  for(const id of new Set([...local.keys(),...remote.keys(),...old.keys()])){
    const before=old.get(id),a=local.get(id),b=remote.get(id);
    const deviceChanged=!sameLibrary(before,a),cloudChanged=!sameLibrary(before,b);
    if(deviceChanged && cloudChanged && !sameLibrary(a,b))return null;
    const chosen=deviceChanged?a:b;
    if(chosen)result.push(chosen);
  }
  return result;
}
function sameLibrary(a,b){
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&sameLibrary(a[k],b[k]));
}
