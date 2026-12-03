const Studio = (() => {
  const C=Coach, root=$('challenge'), planner=$('planner');
  let active=null, itinerary=null, lastSong=null, chosenMode='Full song recall';
  try {const saved=JSON.parse(sessionStorage.getItem('fretlog-v9-plan'));if(saved && Array.isArray(saved.items)&&Array.isArray(saved.done))itinerary=saved;} catch {}
  function storePlan(){try{if(itinerary)sessionStorage.setItem('fretlog-v9-plan',JSON.stringify(itinerary));else sessionStorage.removeItem('fretlog-v9-plan');}catch{}}
  const settings=s=>s.coach??={};
  const coaching={
    'Full song recall':'Start from memory. Use a hint only for the part you need.',
    'Guitar only':'Play the accompaniment through once. Listen for clean changes and steady time.',
    'Lyrics recall':'Speak or sing the words without playing. Try the first words before revealing a verse.',
    'Performance':'Sing and play through a complete take. Recover from small slips without restarting.',
    'Weak section':'Repeat the selected passage slowly, then try it once from memory.',
    'Guided practice':'Follow the sheet at a comfortable tempo. This run adds practice time.',
    'Random challenge':'Try the opening from memory, then continue as far as you can.',
    'Recording preparation':'Play a single uninterrupted take. Check the trouble spots before recording.'
  };
  const pct=x=>x===null?'Unassessed':x+'%';
  const minutes=ms=>ms<60000?Math.round(ms/1000)+' sec':Math.round(ms/60000)+' min';
  function select(label,options,value) {
    const control=el('select'); control.setAttribute('aria-label',label);
    for(const item of options){const [v,name]=Array.isArray(item)?item:[item,item];control.add(new Option(name,v));}
    if(value!=null && [...control.options].some(o=>o.value===String(value))) control.value=value;
    return control;
  }
  function field(name,control){const l=el('label',name); l.append(control);return l;}
  function fold(name){const d=el('details');d.append(el('summary',name));return d;}
  function check(label,on,change){const c=el('input');c.type='checkbox';c.checked=on;c.onchange=()=>change(c.checked);const l=el('label');l.className='check';l.append(c,document.createTextNode(label));return l;}
  function row(...nodes){const r=el('div');r.className='actions';r.append(...nodes);return r;}
  function note(msg){$('coachNotice').textContent=msg;}
  function setup(id=lastSong,mode=chosenMode){
    if(active)return;
    root.replaceChildren();
    if(!songs.length){root.append(el('p','Add your first song to start practicing.'),btn('Add a song',()=>$('quickGlobal').click()));return;}
    const song=select('Practice song',songs.map(s=>[String(s.id),s.title+' · '+s.artist]),id);
    const modeSel=select('Practice mode',Object.keys(C.modes),mode);
    const section=select('Practice section',[]);
    function fill(){const s=songs.find(s=>String(s.id)===song.value);section.replaceChildren(new Option('Whole song',''));
      const parts=C.sections(s);
      if(modeSel.value==='Section transition'){
        section.replaceChildren();
        parts.slice(0,-1).forEach((p,i)=>section.add(new Option(p.name+' → '+parts[i+1].name,p.name)));
      }else parts.forEach(p=>section.add(new Option(p.name,p.name)));
      if(modeSel.value==='Weak section' && section.options.length>1)section.value=C.focus(s).section||section.options[1].value;
    }
    modeSel.onchange=song.onchange=fill;fill();
    root.append(field('Song',song),field('Mode',modeSel),field('Section',section),row(btn('Start practice',()=>{
      let s=songs.find(s=>String(s.id)===song.value);
      if(modeSel.value==='Random challenge')s=randomSong();
      if(modeSel.value==='Section transition' && !section.value){note('Add at least two section headings in the song editor for a transition drill.');return;}
      begin(s,modeSel.value,modeSel.value==='Random challenge'?'':section.value);
    }),btn('Surprise me',()=>begin(randomSong(),'Random challenge',''))));
  }
  function randomSong(){
    let pool=songs.filter(s=>songs.length===1 || s.id!==lastSong);
    if(!pool.length)return songs[0];
    const weights=pool.map(s=>1+Math.max(0,C.urgency(s,Date.now())));
    let pick=Math.random()*weights.reduce((a,b)=>a+b,0);
    return pool.find((s,i)=>(pick-=weights[i])<=0)||pool[0];
  }
  function begin(s,mode,section='',planned=false){
    if(!s)return;
    if(active){go('practice');root.scrollIntoView();return;}
    go('practice');note('');lastSong=s.id;chosenMode=mode;
    active={id:s.id,mode,section:section||'',planned,hints:[],ms:0,tick:document.hidden?null:performance.now()};
    root.replaceChildren(el('small',mode),el('h3',s.title),el('p',s.artist+(section?' · '+section:'')));
    if(coaching[mode])root.append(el('p',coaching[mode]));
    if(mode==='Recording preparation'){
      const list=fold('Take checklist');
      for(const key of ['Guitar confidence','Lyric confidence','Steady timing','Voice & guitar together','Consistent takes'])list.append(check(key,s.coach?.ready?.includes(key),on=>{
        const set=new Set(settings(s).ready||[]);on?set.add(key):set.delete(key);settings(s).ready=[...set];save();
      }));
      root.append(list);
    }
    const timer=el('output');timer.className='clock';const pause=btn('Pause',()=>{account();active.paused=!active.paused;active.tick=active.paused?null:performance.now();pause.textContent=active.paused?'Resume':'Pause';});
    function display(){if(!active)return;const sec=Math.floor(elapsed()/1000);timer.textContent=Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');}
    display();active.timer=setInterval(display,500);root.append(row(timer,pause));
    const parts=C.sections(s);
    if(mode==='Section transition'){
      const next=parts[parts.findIndex(p=>p.name===section)+1];active.toSection=next?.name||'';
      root.append(el('p','Repeat the last phrase of '+section+' into the first phrase of '+active.toSection+'.'));
    }
    const target=select('Hint section',parts.map(p=>p.name),section);
    const rack=el('div');
    function draw(){
      rack.replaceChildren();
      for(const [label,value,penalties,part] of C.hints(s,target.value)){
        const detail=el('details'),summary=el('summary',label);detail.append(summary);
        const body=el('pre',value);
        if(label==='Full sheet'){body.className='sheet';chordSheet(value,body);}
        detail.append(body);
        detail.ontoggle=()=>{if(detail.open && active && rack.contains(detail))active.hints.push({label,section:part||'',penalties});};
        rack.append(detail);
      }
    }
    if(mode==='Guided practice'){const sheet=el('div');sheet.className='sheet';chordSheet(parts.find(p=>p.name===section)?.text||s.sheet||s.lyrics||'No sheet saved.',sheet);root.append(sheet);}
    root.append(el('h4','Hints'));if(parts.length){target.onchange=draw;root.append(field('Hint section',target));}draw();root.append(rack);
    root.append(row(btn('Finish practice',assess),btn('Discard attempt',()=>{if(confirm('Discard this unfinished attempt?')){stop();setup();drawPlan();}})));drawPlan();root.scrollIntoView({block:'start'});
  }
  function elapsed(){return active.ms+(active.tick===null?0:performance.now()-active.tick);}
  function account(){if(active){active.ms=elapsed();active.tick=null;}}
  document.addEventListener('visibilitychange',()=>{if(!active)return;if(document.hidden)account();else if(!active.paused&&!active.assessing)active.tick=performance.now();});
  function stop(){clearInterval(active?.timer);active=null;}
  function assess(){
    account();clearInterval(active.timer);active.assessing=true;
    const a=active,s=songs.find(s=>s.id===a.id);if(!s){stop();setup();return;}
    const applicable=C.applicable(s,C.modes[a.mode]),tested=new Set(applicable),weak=new Set();
    const order=[...applicable].sort((aKey,bKey)=>Number(a.hints.some(h=>h.penalties[bKey]))-Number(a.hints.some(h=>h.penalties[aKey])));
    root.replaceChildren(el('small',a.mode+' · '+minutes(a.ms)),el('h3','How did '+s.title+' go?'));
    const result=select('Performance',[['','Choose a result'],...C.outcomes.map((n,i)=>[String(i),n])]);
    const notes=el('textarea');notes.placeholder='Optional note for next time';
    const difficulty=el('div');difficulty.className='checks';
    const scope=fold('Skills tested');
    for(const k of order){difficulty.append(check(C.skills[k][0],false,on=>on?weak.add(k):weak.delete(k)));scope.append(check(C.skills[k][0],true,on=>on?tested.add(k):tested.delete(k)));}
    for(const reason of ['Specific section','Other'])difficulty.append(check(reason,false,on=>on?weak.add(reason):weak.delete(reason)));
    const part=select('Difficult section',[['','Whole song'],...C.sections(s).map(p=>p.name)],a.section);
    root.append(field('Performance',result),el('h4','What gave you trouble?'),el('small','Leave clear for a smooth run.'),difficulty,field('Section to revisit',part));
    if(applicable.length)root.append(scope);
    root.append(field('Practice notes',notes),btn('Save attempt',()=>{
      if(!result.value){result.focus();return;}
      const time=Date.now(),at={id:uid(),time,ms:Math.round(a.ms),mode:a.mode,section:a.section,difficultSection:part.value,toSection:a.toSection||'',outcome:Number(result.value),weak:[...weak],hints:a.hints,notes:notes.value.trim()};
      at.evidence=C.evidence([...tested],at.weak,at.outcome,at.hints);
      const c=settings(s),interval=C.interval(s,at);
      if(interval!==null){c.interval=interval;c.due=time+interval*C.day;}
      (c.attempts??=[]).push(at);s.last=time;s.count=(s.count||0)+1;(s.history??=[]).push(time);
      if(itinerary&&a.planned){itinerary.done.push({title:s.title,...at});itinerary.items.shift();
        const remaining=itinerary.minutes-Math.ceil(itinerary.done.reduce((n,x)=>n+x.ms,0)/60000);
        if(remaining<=0)itinerary.items=[];else if(itinerary.items.length){
          if(at.outcome>=2 && (at.difficultSection||at.section) && !itinerary.retried){itinerary.items.unshift({id:s.id,mode:'Weak section',section:at.difficultSection||at.section,minutes:2});itinerary.retried=true;}
          itinerary.items=itinerary.items.slice(0,remaining);itinerary.items.forEach((x,i)=>x.minutes=Math.floor(remaining/itinerary.items.length)+(i<remaining%itinerary.items.length?1:0));
        }}
      stop();save();render();setup(s.id,a.mode);if(a.section)root.append(btn('Repeat '+a.section,()=>begin(s,a.mode,a.section)));drawPlan();note('Saved '+s.title+' · '+minutes(at.ms)+'. Next exercise: '+C.focus(s).mode+'.');
    }));
  }
  function drawPlan(){
    if(itinerary)itinerary.items=itinerary.items.filter(x=>songs.some(s=>s.id===x.id));storePlan();planner.replaceChildren(el('h2','Today’s session'));
    if(!itinerary){
      const time=el('input');time.type='number';time.min=1;time.max=240;time.value=15;
      const presets=select('Available time',['5','10','15','20','30','45','60','Custom'],'15');time.hidden=true;
      presets.onchange=()=>time.hidden=presets.value!=='Custom';time.setAttribute('aria-label','Custom minutes');
      const priority=select('Session priority',['Balanced','Learning','Recording']);
      planner.append(row(field('Minutes',presets),field('Focus',priority)),time,btn('Build session',()=>{
        const n=Number(presets.value==='Custom'?time.value:presets.value);
        if(!songs.length){note('Add a song before building a session.');return;}
        if(!Number.isInteger(n)||n<1||n>240){time.reportValidity();return;}
        itinerary={items:C.plan(songs,n,priority.value),minutes:n,done:[]};drawPlan();
      }));return;
    }
    planner.append(el('p',itinerary.minutes+' min planned · '+itinerary.done.length+' completed'));
    if(active?.planned){planner.append(el('p','Current exercise in progress.'));return;}
    itinerary.items.forEach((x,i)=>{
      const s=songs.find(s=>s.id===x.id);if(!s)return;
      const line=el('article');line.append(el('strong',s.title),el('p',x.mode+(x.section?' · '+x.section:'')+' · '+x.minutes+' min'));
      const controls=row();
      if(!i)controls.append(btn('Play exercise',()=>{begin(s,x.mode,x.section,true);drawPlan();}));
      if(i)controls.append(btn('Move up',()=>{[itinerary.items[i-1],itinerary.items[i]]=[x,itinerary.items[i-1]];drawPlan();}));
      controls.append(btn('Skip',()=>{itinerary.items.splice(i,1);drawPlan();}),btn('+2 min',()=>{x.minutes+=2;itinerary.minutes+=2;drawPlan();}));
      const other=songs.filter(s=>!itinerary.items.some(x=>x.id===s.id));
      if(other.length)controls.append(btn('Replace',()=>{const s=other[0];itinerary.items[i]={id:s.id,...C.focus(s),minutes:x.minutes};drawPlan();}));
      line.append(controls);planner.append(line);
    });
    if(itinerary.done.length){planner.append(el('h3','Session recap'));for(const a of itinerary.done)planner.append(el('p',a.title+' · '+minutes(a.ms)+' · '+C.outcomes[a.outcome]+(a.weak.length?' · Revisit '+a.weak.map(k=>C.skills[k]?.[0]||k).join(', '):'')));}
    planner.append(btn('End session',()=>{itinerary=null;drawPlan();}));
  }
  function profile(s,card){
    const detail=fold('Practice profile & history'),c=s.coach||{},hist=C.attempts(s);
    const next=C.focus(s);
    card.append(el('p','Guitar '+pct(C.overall(s,C.guitar))+' · Performance '+pct(C.overall(s))+' · '+C.applicable(s,C.all).filter(k=>C.score(s,k)!==null).length+'/'+C.applicable(s,C.all).length+' skills assessed'),btn('Practice this song',()=>begin(s,next.mode,next.section)));
    const stat=select('Learning status',['Want to learn','Currently learning','Playable with assistance','Playable from memory','Performance ready','Maintaining'],c.status||({'Learning':'Currently learning','Learned':'Maintaining'}[s.stage]||s.stage));
    stat.onchange=()=>{settings(s).status=stat.value;save();};
    detail.append(field('Performance status',stat),el('p','Next exercise: '+next.mode+(next.section?' · '+next.section:'')),el('p','Review: '+(c.due||s.nextReview?new Date(c.due||s.nextReview).toLocaleDateString():'First recall due')));
    const recent=hist.slice(-5).flatMap(a=>a.weak);
    if(recent.length)detail.append(el('p','Recent difficulties: '+[...new Set(recent)].map(k=>C.skills[k]?.[0]||k).join(', ')));
    const config=fold('Skill settings & weights');
    for(const k of C.all){
      const ex=c.excluded?.includes(k);
      detail.append(el('p',C.skills[k][0]+' · '+(ex?'Not applicable':pct(C.score(s,k)))));
      const w=el('input');w.type='number';w.min='1';w.max='100';w.value=c.weights?.[k]??C.skills[k][1];
      w.onchange=()=>{if(!w.checkValidity()||!w.value)return;(settings(s).weights??={})[k]=Number(w.value);save();render();};
      config.append(check(C.skills[k][0],!ex,on=>{const set=new Set(settings(s).excluded||[]);on?set.delete(k):set.add(k);settings(s).excluded=[...set];save();render();}),field('Weight for '+C.skills[k][0],w));
    }
    detail.append(el('small','Averages include assessed whole-song skills only. Section drills have their own scores below.'),config);
    const recording=fold('Recording checklist');
    for(const key of ['Guitar confidence','Lyric confidence','Steady timing','Voice & guitar together','Consistent takes'])recording.append(check(key,c.ready?.includes(key),on=>{const set=new Set(settings(s).ready||[]);on?set.add(key):set.delete(key);settings(s).ready=[...set];save();}));
    detail.append(recording);
    const pattern=el('textarea');pattern.value=c.pattern||'';pattern.onchange=()=>{settings(s).pattern=pattern.value;save();};detail.append(field('Picking pattern for hints',pattern));
    const sections=fold('Sections');for(const p of C.sections(s)){const h=hist.filter(a=>a.section===p.name);sections.append(btn(p.name+' · '+pct(C.overall(s,C.all,h)),()=>begin(s,'Weak section',p.name)));}
    sections.append(el('p','In Edit song, add {Chorus} on its own line to split a section, edit its name to rename it, or remove the heading to merge sections. Earlier attempts retain their original labels.'));detail.append(sections);
    const log=fold('Attempt history ('+hist.length+')');
    for(const a of [...hist].reverse()){const d=fold(new Date(a.time).toLocaleDateString()+' · '+a.mode+' · '+C.outcomes[a.outcome]);
      d.append(el('p',minutes(a.ms)+(a.section?' · '+a.section:'')+(a.toSection?' → '+a.toSection:'')+(a.difficultSection?' · Revisit '+a.difficultSection:'')),el('p','Hints: '+(a.hints.map(h=>h.label+(h.section?' ('+h.section+')':'')).join(', ')||'None')),el('p','Difficulties: '+(a.weak.map(k=>C.skills[k]?.[0]||k).join(', ')||'None marked')),el('p',a.notes));log.append(d);}
    detail.append(log);
    const assessedTimes=new Set(hist.map(a=>a.time));
    const prior=(s.history||[]).filter(t=>typeof t==='number'&&!assessedTimes.has(t));
    if(prior.length){const legacy=fold('Other logged practice ('+prior.length+')');for(const time of [...prior].reverse())legacy.append(el('p',new Date(time).toLocaleString()));detail.append(legacy);}
    card.append(detail);
  }
  function dashboard(){
    const dash=$('progressDash'),period=select('History period',['This week','Last 30 days','All time'],dash.dataset.period||'This week');
    const pick=select('History song',[['','All songs'],...songs.map(s=>[String(s.id),s.title])],dash.dataset.song);
    period.onchange=()=>{dash.dataset.period=period.value;dashboard();};pick.onchange=()=>{dash.dataset.song=pick.value;dashboard();};
    const since=period.value==='All time'?0:Date.now()-(period.value==='This week'?7:30)*C.day;
    const chosen=songs.filter(s=>!pick.value||String(s.id)===pick.value);
    const records=chosen.flatMap(s=>C.attempts(s).filter(a=>a.time>=since).map(a=>({s,a})));
    dash.replaceChildren(el('h2','Practice journal'),row(period,pick));
    if(!records.length){dash.append(el('p','No V9 attempts in this period. Your earlier practice counts are in the song library.'));return;}
    const duration=records.reduce((n,r)=>n+r.a.ms,0),days=new Set(records.map(r=>new Date(r.a.time).toDateString()));
    dash.append(el('p',minutes(duration)+' practiced · '+records.length+' attempts · '+new Set(records.map(r=>r.s.id)).size+' songs · '+days.size+' active days'));
    const counts={};for(const {a} of records)for(const k of a.weak)counts[k]=(counts[k]||0)+1;
    const top=Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([k,n])=>(C.skills[k]?.[0]||k)+' ×'+n);
    if(top.length)dash.append(el('p','Frequent difficulties: '+top.join(', ')));
    const trends=fold('Skill trends');for(const k of C.all){
      const values=records.sort((x,y)=>x.a.time-y.a.time).map(r=>r.a.evidence[k]).filter(Number.isFinite);
      if(values.length){
        const label=C.skills[k][0]+' · '+values[0]+'% → '+values.at(-1)+'% · '+values.length+' observations';
        const chart=el('div');chart.className='trend';chart.setAttribute('aria-hidden','true');
        for(const value of values.slice(-20)){const bar=el('i');bar.style.height=Math.max(3,value)+'%';bar.title=value+'%';chart.append(bar);}
        trends.append(el('p',label),chart);
      }
    }dash.append(trends);
    const ranked=chosen.map(s=>{
      const h=C.attempts(s),period=h.filter(a=>a.time>=since);
      const first=h.findIndex(a=>a.time>=since);
      const before=first<0?null:C.overall(s,C.all,h.slice(0,first+1).filter(a=>!a.section)),after=C.overall(s);
      const complete=C.applicable(s,C.all).length>0 && C.applicable(s,C.all).every(k=>C.score(s,k)!==null);
      return {s,delta:period.length>1 && before!=null && after!=null?after-before:null,mastered:complete && after>=90,stops:period.filter(a=>a.outcome>=2).length};
    });
    const summary=fold('Song progress');
    summary.append(el('p',ranked.filter(x=>x.mastered).length+' songs at 90% or above with every applicable skill assessed.'));
    for(const item of ranked.filter(x=>x.delta!==null).sort((a,b)=>b.delta-a.delta).slice(0,5))summary.append(el('p',item.s.title+' · '+(item.delta>=0?'+':'')+item.delta+' mastery points'));
    for(const item of ranked.filter(x=>x.stops).sort((a,b)=>b.stops-a.stops).slice(0,3))summary.append(el('p',item.s.title+' · '+item.stops+' interrupted or partial attempts'));
    dash.append(summary);
  }
  function home(){
    const goal=$('dailyGoal'),label=$('goalText');
    let target=Number(localStorage.getItem('fretlog-v9-daily-minutes'))||15;
    goal.value=target;
    goal.onchange=()=>{if(!goal.value || !goal.reportValidity())return;localStorage.setItem('fretlog-v9-daily-minutes',goal.value);home();};
    const today=new Date().toDateString();
    const ms=songs.flatMap(C.attempts).filter(a=>new Date(a.time).toDateString()===today).reduce((n,a)=>n+a.ms,0);
    label.textContent=minutes(ms)+' played today · '+target+' min goal';
    const queue=$('queue');queue.replaceChildren();
    const ordered=[...songs].sort((a,b)=>C.urgency(b,Date.now())-C.urgency(a,Date.now()));
    if(!ordered.length)queue.append(el('p','Add your first song to build a review queue.'));
    for(const s of ordered.slice(0,5)){const due=s.coach?.due||s.nextReview;const reason=due?(due<=Date.now()?'Review due':'Review '+new Date(due).toLocaleDateString()):'First recall';queue.append(btn(s.title+' · '+reason,()=>{const f=C.focus(s);begin(s,f.mode,f.section);}));}
    const recent=[...songs].filter(s=>s.last).sort((a,b)=>b.last-a.last)[0];const resume=$('resume');resume.hidden=!recent;if(recent){resume.textContent='Resume '+recent.title;resume.onclick=()=>begin(recent,'Full song recall');}
    dashboard();setup();drawPlan();
  }
  return {setup,profile,home,begin,busy:()=>!!active};
})();
