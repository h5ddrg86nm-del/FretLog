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
  let source='Regular library',jam=null,soloBags={};
  const dayKey=()=>new Date().toLocaleDateString('en-CA');
  const plays=s=>s.coach?.plays||[];
  const allLogs=s=>[...C.attempts(s),...plays(s)].sort((a,b)=>a.time-b.time);
  const sessionKey='fretlog-v91-jam';
  try{jam=JSON.parse(sessionStorage.getItem(sessionKey));soloBags=JSON.parse(sessionStorage.getItem('fretlog-v91-bags')||'{}');}catch{}
  function stash(){try{sessionStorage.setItem(sessionKey,JSON.stringify(jam));sessionStorage.setItem('fretlog-v91-bags',JSON.stringify(soloBags));}catch{}}
  function names(){return [...new Set(songs.flatMap(s=>(s.coach?.sets||[]).map(x=>x.name)))].sort();}
  function sources(){return ['Regular library','Favorites','Mastered','Learning','Originals','Queue','Recently played','Mastery 90%+','Mastery below 70%','Recommended',...names().map(n=>['list:'+n,'Setlist · '+n])];}
  function eligible(src){
    const pool=Selection.pool(songs,src,dayKey());
    if(src.startsWith('Mastery '))return pool.filter(s=>{const value=C.overall(s);return value!==null && (src==='Mastery 90%+'?value>=90:value<70);});
    if(src==='Recommended')return [...pool].sort((a,b)=>C.urgency(b,Date.now())-C.urgency(a,Date.now())).slice(0,Math.max(1,Math.ceil(pool.length/2)));
    return pool;
  }
  function choose(src,method,bag){
    let pool=eligible(src);
    if(method==='Recommended')pool=pool.filter(s=>s.coach?.skipDate!==dayKey());
    if(method==='Shuffle')return Selection.shuffle(pool,bag);
    if(method==='Recommended')return Selection.recommend(pool,lastSong,s=>C.urgency(s,Date.now()));
    return Selection.pick(pool);
  }
  function launch(method){
    const bag=soloBags[source]??={used:[]};const s=choose(source,method,bag);stash();
    if(s)begin(s,'Full song recall');else note('No eligible songs in this collection. Choose another collection.');
  }
  function setup(id=lastSong,mode=chosenMode){
    if(active)return;
    $('advanced').hidden=false;root.replaceChildren();
    $('advancedSetup').replaceChildren();advancedSetup(id,mode);
    if(!songs.length){root.append(el('p','Your library is empty.'),btn('Add a song',()=>$('quickGlobal').click()));return;}
    if(jam){
      root.append(el('h3','Jam paused'),btn('Resume jam',nextJam),btn('End jam',endJam));return;
    }
    const manual=fold('Pick a Song'),pick=select('Choose a song',songs.map(s=>[s.id,s.title+' · '+s.artist]),id);
    manual.append(pick,btn('Play song',()=>begin(songs.find(s=>String(s.id)===pick.value),'Full song recall')));
    const list=select('Song collection',sources(),source);source=list.value;
    const scope=el('small');function showSource(){source=list.value;scope.textContent=(source.startsWith('list:')?source.slice(5):source)+' · '+eligible(source).length+' songs';}
    list.onchange=showSource;showSource();
    const filter=fold('Change collection');filter.append(list);
    root.append(scope,row(btn('Surprise Me',()=>launch('Random')),btn('Shuffle Library',()=>launch('Shuffle'))),manual,
      btn('Recommended Practice',()=>launch('Recommended')),filter);
    const jamBox=fold('Jam Session');
    const method=select('Jam selection',['Shuffle','Random','Recommended']);
    const collection=select('Jam collection',sources(),source);
    const limit=select('Session length',['Unlimited','Minutes','Song count']),n=el('input');n.type='number';n.min=1;n.max=999;n.value=5;n.hidden=true;n.setAttribute('aria-label','Session target');
    limit.onchange=()=>n.hidden=limit.value==='Unlimited';
    jamBox.append(field('Play from',collection),field('Song order',method),field('Session length',limit),n,btn('Start jam',()=>{
      if(limit.value!=='Unlimited'&&(!n.reportValidity()||!Number.isInteger(+n.value)||+n.value<1))return;
      jam={id:uid(),source:collection.value,method:method.value,limit:limit.value,n:+n.value,bag:{used:[]},skippedMs:0};
      if(!eligible(jam.source).length){jam=null;note('Add songs to this collection first.');return;}stash();nextJam();
    }));
    root.append(jamBox);
    const lists=fold('Setlists & queue');collectionEditor(lists);root.append(lists);
    const recent=eligible('Recently played').slice(0,5);
    if(recent.length){const d=fold('Recently played');for(const s of recent)d.append(btn(s.title,()=>begin(s,'Full song recall')));root.append(d);}
  }
  function collectionEditor(panel){
    const list=select('Edit collection',['Queue',...names().map(n=>['list:'+n,n])]);
    const name=el('input');name.placeholder='New setlist name';
    const picker=select('Song to add',songs.map(s=>[s.id,s.title+' · '+s.artist]));
    const entries=el('div');
    function assign(s,key,rank){
      const c=settings(s);
      if(key==='Queue'){if(rank===null)delete c.queueRank;else c.queueRank=rank;return;}
      const n=key.slice(5);c.sets=(c.sets||[]).filter(x=>x.name!==n);if(rank!==null)c.sets.push({name:n,rank});
    }
    function add(key){const s=songs.find(s=>String(s.id)===picker.value);if(!s)return;
      const pool=eligible(key);if(!pool.includes(s)){pool.push(s);pool.forEach((song,i)=>assign(song,key,i));save();}
      setup();const box=[...root.querySelectorAll('details')].find(d=>d.firstChild.textContent==='Setlists & queue');box.open=true;
      const control=box.querySelector('[aria-label="Edit collection"]');control.value=key;control.onchange();
    }
    function draw(){entries.replaceChildren();const key=list.value,items=eligible(key);
      if(!items.length)entries.append(el('p','Choose a song to start this collection.'));
      items.forEach((s,i)=>{const line=row(el('span',s.title));
        for(const [label,step] of [['Move up',-1],['Move down',1]])if(items[i+step])line.append(btn(label,()=>{
          [items[i],items[i+step]]=[items[i+step],items[i]];items.forEach((song,j)=>assign(song,key,j));save();draw();
        }));
        line.append(btn('Remove',()=>{assign(s,key,null);save();setup();}));entries.append(line);
      });
      if(items.length)entries.append(btn('Play in order',()=>{
        jam={id:uid(),source:key,method:'In order',order:items.map(s=>s.id),index:0,bag:{used:[]},limit:'One pass',skippedMs:0};
        stash();nextJam();
      }));
    }
    list.onchange=draw;draw();panel.append(list,entries,picker,btn('Add to collection',()=>add(list.value)),name,btn('Create setlist with song',()=>{
      const n=name.value.trim();if(n)add('list:'+n);
    }));
  }
  function jamLogs(){return songs.flatMap(s=>allLogs(s).filter(a=>a.jamId===jam.id).map(a=>({s,a}))).sort((x,y)=>x.a.time-y.a.time);}
  function nextJam(){
    const logs=jamLogs(),ms=logs.reduce((n,x)=>n+x.a.ms,0)+jam.skippedMs;
    if(jam.limit==='Song count'&&logs.length>=jam.n || jam.limit==='Minutes'&&ms>=jam.n*60000){endJam();return;}
    let s;
    if(jam.method==='In order'){while(!s && jam.index<jam.order.length){const id=jam.order[jam.index++];s=songs.find(s=>s.id===id);}}
    else s=choose(jam.source,jam.method,jam.bag);
    if(!s){endJam();return;}stash();begin(s,'Full song recall','',false,true);
  }
  function endJam(){
    if(!jam)return;
    if(active){jam.skippedMs+=elapsed();stop();}
    const logs=jamLogs(),total=logs.reduce((n,x)=>n+x.a.ms,0)+jam.skippedMs;
    jam=null;stash();setup();const summary=el('section');summary.append(el('h3','Jam complete'),el('p',minutes(total)+' playing · '+new Set(logs.map(x=>x.s.id)).size+' songs · '+logs.length+' saved plays'));
    for(const {s,a} of logs)summary.append(el('p',s.title+' · '+outcomeLabel(a)+(a.weak.length?' · '+a.weak.map(k=>C.skills[k]?.[0]||k).join(', '):'')+(a.gains?.length?' · '+a.gains.join(', '):'')));
    root.prepend(summary);drawPlan();
  }
  function advancedSetup(id=lastSong,mode=chosenMode){
    if(active)return;
    const root=$('advancedSetup');root.replaceChildren();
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
      if(modeSel.value==='Random challenge')s=Selection.pick(eligible('Regular library'));
      if(modeSel.value==='Section transition' && !section.value){note('Add at least two section headings in the song editor for a transition drill.');return;}
      begin(s,modeSel.value,modeSel.value==='Random challenge'?'':section.value);
    })));
  }
  function begin(s,mode,section='',planned=false,inJam=false){
    if(!s)return;
    if(jam&&!active&&!inJam){go('practice');setup();note('Resume or end the paused jam first.');return;}
    if(active){go('practice');root.scrollIntoView();return;}
    go('practice');note('');lastSong=s.id;chosenMode=mode;
    $('advanced').hidden=true;
    active={id:s.id,attemptId:uid(),mode,section:section||'',planned,hints:[],ms:0,tick:document.hidden?null:performance.now()};
    root.replaceChildren(el('small',mode),el('h3',s.title),el('p',s.artist+(section?' · '+section:'')));
    if(coaching[mode] && mode!=='Full song recall')root.append(el('p',coaching[mode]));
    if(mode==='Recording preparation'){
      const list=fold('Take checklist');
      for(const key of ['Guitar confidence','Lyric confidence','Steady timing','Voice & guitar together','Consistent takes'])list.append(check(key,s.coach?.ready?.includes(key),on=>{
        const set=new Set(settings(s).ready||[]);on?set.add(key):set.delete(key);settings(s).ready=[...set];save();
      }));
      root.append(list);
    }
    const priorJamMs=jam?jamLogs().reduce((n,x)=>n+x.a.ms,0)+jam.skippedMs:0;
    const timer=el('output');timer.className='clock';const pause=btn('Pause',()=>{account();active.paused=!active.paused;active.tick=active.paused?null:performance.now();pause.textContent=active.paused?'Resume':'Pause';});
    function display(){if(!active)return;const sec=Math.floor(elapsed()/1000);timer.textContent=Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');
      if(jam?.limit==='Minutes' && priorJamMs+elapsed()>=jam.n*60000)timer.textContent+=' · Time reached. Finish this song to wrap up.';
    }
    display();active.timer=setInterval(display,500);root.append(row(timer,pause));
    const parts=C.sections(s);
    if(mode==='Section transition'){
      const next=parts[parts.findIndex(p=>p.name===section)+1];active.toSection=next?.name||'';
      root.append(el('p','Repeat the last phrase of '+section+' into the first phrase of '+active.toSection+'.'));
    }
    const target=select('Hint section',parts.map(p=>p.name),section);
    const rack=fold('Show hints'),global=el('div'),context=el('div');
    function drawHints(container,scoped){
      container.replaceChildren();
      for(const [label,value,penalties,part] of C.hints(s,target.value)){
        if(Boolean(part)!==scoped)continue;
        const names={'Chord progression':'Chords only','Full lyrics':'Lyrics only','Full sheet':'Full chord sheet','First words':'First few words'};
        const detail=fold(names[label]||label),body=el('pre',value);
        if(['Full sheet','Chord progression','Section chords'].includes(label)){
          body.className='sheet';const text=part?parts.find(p=>p.name===part)?.text:s.sheet||s.lyrics;
          chordSheet(text||'',body);
          if(label!=='Full sheet'){
            body.classList.add('chords-only');
            for(const lyric of body.querySelectorAll('.lyric'))lyric.setAttribute('aria-hidden','true');
          }
        }
        detail.append(body);
        let wasOpen=false;
        function record(){
          if(detail.open&&!wasOpen&&active&&container.contains(detail))active.hints.push({label:names[label]||label,section:part||'',penalties});
          wasOpen=detail.open;
        }
        detail.firstElementChild.onclick=e=>{e.preventDefault();detail.open=!detail.open;record();};
        detail.ontoggle=record;
        container.append(detail);
      }
    }
    drawHints(global,false);rack.append(global);
    if(parts.length){drawHints(context,true);target.onchange=()=>drawHints(context,true);rack.append(field('Section hints',target),context);}
    if(mode==='Guided practice'){const sheet=el('div');sheet.className='sheet';chordSheet(parts.find(p=>p.name===section)?.text||s.sheet||s.lyrics||'No sheet saved.',sheet);root.append(sheet);}
    if(global.children.length||context.children.length)root.append(rack);
    root.append(row(btn('Finish playing',assess),btn('Log casual play',()=>commit({casual:true}))));
    if(jam){
      root.append(row(btn('Skip song',()=>{jam.skippedMs+=elapsed();stop();nextJam();}),btn('Replay song',()=>{jam.skippedMs+=elapsed();stop();begin(s,mode,section,false,true);}),btn('End jam',endJam)));
    }else root.append(btn('Discard attempt',()=>{if(confirm('Discard this unfinished attempt?')){stop();setup();drawPlan();}}));
    drawPlan();root.scrollIntoView({block:'start'});
  }
  function elapsed(){return active.ms+(active.tick===null?0:performance.now()-active.tick);}
  function account(){if(active){active.ms=elapsed();active.tick=null;}}
  document.addEventListener('visibilitychange',()=>{if(!active)return;if(document.hidden)account();else if(!active.paused&&!active.assessing)active.tick=performance.now();});
  function stop(){clearInterval(active?.timer);active=null;}
  const quickRatings=['Nailed it','Pretty good','Struggled a little','Played part','Couldn’t finish'];
  const outcomeLabel=a=>a.kind==='casual'?'Casual play':a.rating||C.outcomes[a.outcome];
  function assess(){
    account();clearInterval(active.timer);active.assessing=true;
    const a=active,s=songs.find(s=>s.id===a.id);
    if(!s){stop();setup();return;}
    const applicable=C.applicable(s,C.modes[a.mode]),tested=new Set(),weak=new Set();
    const order=[...applicable].sort((x,y)=>Number(a.hints.some(h=>h.penalties[y]))-Number(a.hints.some(h=>h.penalties[x])));
    const reasons={lyrics:'Remembering lyrics',chords:'Remembering chords',technique:'Fingerpicking or strumming',transitions:'Chord transitions',rhythm:'Rhythm and timing',singing:'Singing while playing',structure:'Remembering song structure',setup:'Capo or tuning'};
    root.replaceChildren(el('h3','How did '+s.title+' go?'));
    const ratings=row();ratings.classList.add('rating-grid');const more=fold('Add details'),reasonsBox=el('div');
    const part=select('Difficult section',[['','Whole song'],...C.sections(s).map(p=>p.name)],a.section);
    const notes=el('textarea');notes.placeholder='Optional note';const scope=fold('Skills I tested');
    for(const k of order){
      reasonsBox.append(check(reasons[k]+(a.hints.some(h=>h.penalties[k])?' · hint used':''),false,on=>on?weak.add(k):weak.delete(k)));
      scope.append(check(C.skills[k][0],false,on=>on?tested.add(k):tested.delete(k)));
    }
    for(const k of ['A particular section','Just rusty','Other'])reasonsBox.append(check(k,false,on=>on?weak.add(k):weak.delete(k)));
    more.append(el('h4','What gave you trouble?'),reasonsBox,field('Section',part),scope,notes);
    let outcome=null;const detailed=select('Detailed result',[['','Choose detailed result'],...C.outcomes.map((name,i)=>[i,name])]);more.append(field('Detailed result',detailed));
    detailed.onchange=()=>{outcome=detailed.value===''?null:Number(detailed.value);finish.hidden=outcome===null;};
    const finish=btn(jam?'Save & next song':'Save performance',submit);finish.hidden=true;
    function submit(){if(outcome!==null)commit({outcome,weak:[...weak],tested:[...new Set([...tested,...weak].filter(k=>applicable.includes(k)))],notes:notes.value.trim(),difficultSection:part.value});}
    for(const [label,index] of [['Nailed it',0],['Pretty good',1],['Struggled a little',2],['Couldn’t finish',4]]){
      const b=btn(label,()=>{
        outcome=index;
        if(index<=1 && !more.open){submit();return;}
        for(const e of ratings.children)e.setAttribute('aria-pressed',String(e===b));
        more.open=true;finish.hidden=false;
      });ratings.append(b);
    }
    root.append(ratings,more,finish);if(jam)root.append(btn('End jam',endJam));
  }
  function commit({casual=false,outcome,weak=[],tested=[],notes='',difficultSection=''}){
    if(!active)return;account();const a=active,s=songs.find(s=>s.id===a.id);if(!s){stop();setup();return;}
    const time=Date.now(),at={id:a.attemptId,time,ms:Math.round(a.ms),mode:a.mode,kind:casual?'casual':a.mode==='Guided practice'?'guided':'assessed',
      section:a.section,difficultSection,toSection:a.toSection||'',weak,hints:a.hints,notes,evidence:{},...(jam?{jamId:jam.id}:{})};
    const previous=JSON.parse(JSON.stringify(s));
    const c=settings(s);
    if(!casual){
      at.outcome=outcome;at.rating=quickRatings[outcome];
      at.evidence=C.evidence(tested,weak,outcome,a.hints);
      const before=Object.fromEntries(tested.map(k=>[k,C.score(s,k)]));
      const interval=C.interval(s,at);if(interval!==null){c.interval=interval;c.due=time+interval*C.day;}
      (c.attempts??=[]).push(at);
      at.gains=tested.filter(k=>before[k]!==null&&C.score(s,k)>before[k]).map(k=>C.skills[k][0]+' +'+(C.score(s,k)-before[k]));
    }else (c.plays??=[]).push(at);
    s.last=time;s.count=(s.count||0)+1;(s.history??=[]).push(time);
    try{save();}catch{
      for(const k of Object.keys(s))delete s[k];Object.assign(s,previous);
      note('This play could not be saved. Your session is paused.');active.paused=true;return;
    }
      if(itinerary&&a.planned){itinerary.done.push({title:s.title,...at});itinerary.items.shift();
        const remaining=itinerary.minutes-Math.ceil(itinerary.done.reduce((n,x)=>n+x.ms,0)/60000);
        if(remaining<=0)itinerary.items=[];else if(itinerary.items.length){
          if(at.outcome>=2 && (at.difficultSection||at.section) && !itinerary.retried){itinerary.items.unshift({id:s.id,mode:'Weak section',section:at.difficultSection||at.section,minutes:2});itinerary.retried=true;}
          itinerary.items=itinerary.items.slice(0,remaining);itinerary.items.forEach((x,i)=>x.minutes=Math.floor(remaining/itinerary.items.length)+(i<remaining%itinerary.items.length?1:0));
        }}
    stop();render();
    if(jam){nextJam();return;}
    setup(s.id,a.mode);drawPlan();note('Saved '+s.title+' · '+minutes(at.ms)+'.');
    root.prepend(row(btn('Play again',()=>begin(s,a.mode,a.section)),btn('Finish',()=>{note('');go('home');})));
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
        itinerary={items:C.plan(songs.filter(s=>s.coach?.skipDate!==dayKey()),n,priority.value),minutes:n,done:[]};drawPlan();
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
    if(itinerary.done.length){planner.append(el('h3','Session recap'));for(const a of itinerary.done)planner.append(el('p',a.title+' · '+minutes(a.ms)+' · '+outcomeLabel(a)+(a.weak.length?' · Revisit '+a.weak.map(k=>C.skills[k]?.[0]||k).join(', '):'')));}
    planner.append(btn('End session',()=>{itinerary=null;drawPlan();}));
  }
  function profile(s,card){
    const detail=fold('Practice profile & history'),c=s.coach||{},hist=C.attempts(s);
    const next=C.focus(s);
    const values=el('div');values.className='skill-summaries';
    for(const [name,keys] of [['Guitar Ability',['technique','transitions','rhythm']],['Memory',['lyrics','chords','structure','setup']],['Performance',['rhythm','singing']]]){
      const assessed=C.applicable(s,keys).filter(k=>C.score(s,k)!==null);
      let value=C.overall(s,keys),coverage=assessed.length+'/'+C.applicable(s,keys).length+' skills';
      if(name==='Performance'){
        if(c.excluded?.includes('singing'))coverage+=' · instrumental';
        else if(!assessed.includes('singing'))coverage+=' · vocals unassessed';
        const takes=hist.filter(a=>!a.section&&(['Performance','Recording preparation'].includes(a.mode)||Object.hasOwn(a.evidence,'singing')));
        if(takes.length){
          const fluency=takes.reduce((v,a)=>v===null?[100,86,68,46,25][a.outcome]:.75*v+.25*[100,86,68,46,25][a.outcome],null);
          value=value===null?Math.round(fluency):Math.round((value*assessed.length+fluency)/(assessed.length+1));coverage+=' + rated take';
        }
      }
      const cell=el('div');cell.append(el('small',name),el('strong',pct(value)),el('small',coverage));
      values.append(cell);
    }
    card.append(values,row(btn('Play',()=>begin(s,'Full song recall')),btn(c.favorite?'★ Favorite':'☆ Favorite',()=>{settings(s).favorite=!s.coach.favorite;save();render();})));
    const actions=fold('Practice shortcuts');
    const queueButton=btn(Number.isFinite(c.queueRank)?'In practice queue':'Add to queue',()=>{
      const pool=eligible('Queue');if(!pool.includes(s)){settings(s).queueRank=(pool.at(-1)?.coach.queueRank??-1)+1;save();}
      queueButton.textContent='In practice queue';
    });
    const skipButton=btn(c.skipDate===dayKey()?'Include in recommendations today':'Skip recommendations today',()=>{
      const state=settings(s);if(state.skipDate===dayKey())delete state.skipDate;else state.skipDate=dayKey();
      save();render();
    });
    actions.append(queueButton,skipButton);detail.append(actions);
    const records=fold('Personal records'),assessed=hist.filter(a=>a.mode!=='Guided practice' && !a.section);
    const independent=a=>a.hints.length===0 && ['Full song recall','Random challenge','Performance','Recording preparation'].includes(a.mode);
    const recall=assessed.filter(a=>['Full song recall','Random challenge','Performance','Recording preparation'].includes(a.mode));
    let streak=0,best=0;for(const a of recall){streak=independent(a)&&a.outcome<=1?streak+1:0;best=Math.max(best,streak);}
    if(recall.length)records.append(el('p','Best rated run · '+C.outcomes[Math.min(...recall.map(a=>a.outcome))]),el('p',recall.filter(independent).length+' runs without hints · best independent success streak '+best));
    else records.append(el('p','Log a whole-song recall or performance to start your records.'));
    const dates=new Set((s.history||[]).filter(t=>t>Date.now()-7*C.day).map(t=>new Date(t).toDateString()));
    records.append(el('p',dates.size+' active days in the past week'));
    for(const k of C.all){const tested=hist.filter(a=>Object.hasOwn(a.evidence,k));if(tested.length>1 && tested.some(a=>a.weak.includes(k))){const change=tested.at(-1).evidence[k]-tested[0].evidence[k];if(change>0)records.append(el('p',C.skills[k][0]+' · recent observation improved by '+change+' points since first test'));}}
    detail.append(records,el('small','Performance combines assessed timing, singing coordination and rated performance takes. Check coverage before treating it as a full vocal performance score.'));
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
    for(const a of [...hist].reverse()){const d=fold(new Date(a.time).toLocaleDateString()+' · '+a.mode+' · '+outcomeLabel(a));
      d.append(el('p',minutes(a.ms)+(a.section?' · '+a.section:'')+(a.toSection?' → '+a.toSection:'')+(a.difficultSection?' · Revisit '+a.difficultSection:'')),el('p','Hints: '+(a.hints.map(h=>h.label+(h.section?' ('+h.section+')':'')).join(', ')||'None')),el('p','Difficulties: '+(a.weak.map(k=>C.skills[k]?.[0]||k).join(', ')||'None marked')),el('p',a.notes));log.append(d);}
    detail.append(log);
    for(const a of [...plays(s)].reverse())log.append(el('p',new Date(a.time).toLocaleString()+' · Casual play · '+(a.untimed?'Untimed':minutes(a.ms))));
    const assessedTimes=new Set(allLogs(s).map(a=>a.time));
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
    const records=chosen.flatMap(s=>allLogs(s).filter(a=>a.time>=since).map(a=>({s,a})));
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
    const ms=songs.flatMap(allLogs).filter(a=>new Date(a.time).toDateString()===today).reduce((n,a)=>n+a.ms,0);
    label.textContent=minutes(ms)+' played today · '+target+' min goal';
    const queue=$('queue');queue.replaceChildren();
    const ordered=songs.filter(s=>s.coach?.skipDate!==dayKey()).sort((a,b)=>C.urgency(b,Date.now())-C.urgency(a,Date.now()));
    if(!ordered.length)queue.append(el('p','Add your first song to build a review queue.'));
    for(const s of ordered.slice(0,5)){const due=s.coach?.due||s.nextReview;const reason=due?(due<=Date.now()?'Review due':'Review '+new Date(due).toLocaleDateString()):'First recall';queue.append(btn(s.title+' · '+reason,()=>{const f=C.focus(s);begin(s,f.mode,f.section);}));}
    const recent=[...songs].filter(s=>s.last).sort((a,b)=>b.last-a.last)[0];const resume=$('resume');resume.hidden=!recent;if(recent){resume.textContent='Resume '+recent.title;resume.onclick=()=>begin(recent,'Full song recall');}
    dashboard();setup();drawPlan();
  }
  function logCasual(s){
    const time=Date.now(),c=settings(s);
    if(c.plays?.at(-1)?.untimed && time-c.plays.at(-1).time<1000)return;
    (c.plays??=[]).push({id:uid(),time,ms:0,untimed:true,kind:'casual',mode:'Casual play',weak:[],hints:[],evidence:{}});
    s.last=time;s.count=(s.count||0)+1;(s.history??=[]).push(time);save();render();
  }
  return {setup,profile,home,begin,logCasual,busy:()=>!!active};
})();
