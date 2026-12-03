// Schedule a short look-ahead window with the Web Audio clock.
(() => {
  const box=document.createElement('details');box.innerHTML='<summary>Metronome & tap tempo</summary>';
  const bpm=el('input');bpm.type='number';bpm.min=35;bpm.max=240;bpm.value=90;
  const meter=el('select');for(const n of [2,3,4,6])meter.add(new Option(n+' beats',n));meter.value='4';
  const field=(name,control)=>{const l=el('label',name);l.append(control);return l;};
  let ctx=null,next=0,beat=0,timer=null,taps=[];
  const status=el('p');status.setAttribute('role','status');
  function halt(){clearInterval(timer);timer=null;if(ctx){ctx.close().catch(()=>{});ctx=null;}play.textContent='Start metronome';status.textContent='';}
  function pump(){
    if(!ctx)return;
    if(next<ctx.currentTime)next=ctx.currentTime+.02;
    while(next<ctx.currentTime+.12){
      const osc=ctx.createOscillator(),gain=ctx.createGain();osc.frequency.value=beat===0?1080:760;
      gain.gain.setValueAtTime(.001,next);gain.gain.exponentialRampToValueAtTime(.13,next+.003);gain.gain.exponentialRampToValueAtTime(.001,next+.05);
      osc.connect(gain);gain.connect(ctx.destination);osc.start(next);osc.stop(next+.055);beat=(beat+1)%Number(meter.value);
      next+=60/Math.max(35,Math.min(240,Number(bpm.value)||90));
    }
  }
  const play=btn('Start metronome',async()=>{
    if(ctx){halt();return;}if(!bpm.reportValidity())return;
    try{const Audio=window.AudioContext||window.webkitAudioContext;const audio=new Audio();ctx=audio;await audio.resume();if(ctx!==audio)return;next=ctx.currentTime+.04;beat=0;pump();timer=setInterval(pump,30);play.textContent='Stop metronome';}
    catch{halt();status.textContent='Audio unavailable in this browser.';}
  });
  const tap=btn('Tap tempo',()=>{const now=performance.now();if(now-(taps.at(-1)||0)>2000)taps=[];taps.push(now);taps=taps.slice(-6);if(taps.length>1)bpm.value=Math.max(35,Math.min(240,Math.round(60000*(taps.length-1)/(now-taps[0]))));});
  box.append(field('Tempo (BPM)',bpm),field('Beats per bar',meter),play,tap,status);
  $('page-practice').insertBefore(box,$('page-practice').lastElementChild);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)halt();});
  document.addEventListener('click',()=>{if($('page-practice').hidden && ctx)halt();});
})();
