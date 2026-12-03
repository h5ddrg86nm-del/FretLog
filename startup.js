$('originalBackup').onclick=()=>{
  const raw=localStorage.getItem('fretlog-v9-entry-backup');
  if(raw)download('fretlog-before-v9.json',raw,'application/json');
  else alert('This device had no library when V9 first opened.');
};
$('today').onclick=()=>{go('practice');$('challenge').scrollIntoView();};
$('sort').onchange=render;
$('libraryClipboard').onclick=()=>$('clipboardImport').click();
for(const input of document.querySelectorAll('input[placeholder],textarea[placeholder]')){
  if(!input.labels?.length)input.setAttribute('aria-label',input.placeholder);
}
startApp();
if('serviceWorker' in navigator && window.isSecureContext){
  navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{$('syncBadge').textContent='Offline installation unavailable';});
}
