// Pure practice calculations, shared with the regression tests.
const Coach = (() => {
  const day = 86400000;
  const skills = {
    chords: ['Chord recall', 20], transitions: ['Chord transitions', 15],
    technique: ['Picking / strumming', 15], rhythm: ['Rhythm & timing', 15],
    structure: ['Song structure', 10], lyrics: ['Lyric recall', 12],
    singing: ['Singing while playing', 11], setup: ['Capo / tuning', 2]
  };
  const all = Object.keys(skills);
  const guitar = all.filter(k => !['lyrics','singing'].includes(k));
  const modes = {
    'Full song recall': all, 'Guitar only': guitar, 'Lyrics recall': ['lyrics'],
    'Performance': all, 'Weak section': all, 'Section transition': ['transitions','structure','rhythm'], 'Guided practice': [],
    'Random challenge': all, 'Recording preparation': all
  };
  const outcomes = ['Smooth', 'Minor mistakes', 'Several stops', 'Partial', 'Unable to finish'];
  const attempts = s => s.coach?.attempts || [];
  const applicable = (s, keys) => keys.filter(k => !s.coach?.excluded?.includes(k));
  function sections(s) {
    const parts = [];
    let part;
    for (const line of (s.sheet || s.lyrics || '').split('\n')) {
      const heading = line.match(/^\s*\{([^}]+)\}\s*$/);
      if (heading) {
        part = {name: heading[1], lines: []}; parts.push(part);
      } else {
        if (!part) { part = {name:'Opening', lines:[]}; parts.push(part); }
        part.lines.push(line);
      }
    }
    const counts = new Map();
    return parts.filter(p => p.lines.join('\n').trim()).map(p => {
      const n = (counts.get(p.name) || 0) + 1; counts.set(p.name,n);
      return {name:p.name + (n > 1 ? ' ('+n+')' : ''), text:p.lines.join('\n')};
    });
  }
  function hints(s, section) {
    const parts = sections(s), text = s.sheet || s.lyrics || '';
    const part = parts.find(p => p.name === section);
    const chords = t => [...t.matchAll(/\[([^\]\n]+)\]/g)].map(m=>m[1]).filter(ch=>/^[A-G](?:[#b♯♭])?(?:(?:maj|min|sus|dim|aug|add|omit|no|m|M|alt|[0-9#+°ø()♯♭-]))*(?:\/[A-G][#b♯♭]?)?$/.test(ch)).join(' ');
    const words = t => t.split('\n').filter(l=>!/^\s*\{.*\}\s*$/.test(l) && !/^\s*[A-Ga-g][|:]/.test(l)).join('\n').replace(/\[[^\]\n]+\]/g,'').trim();
    const seq = chords(text), lyric = words(s.lyrics||text);
    return [
      ['Capo',s.capo,{setup:18}], ['Tuning',s.tuning,{setup:18}],
      ['Starting chord',seq.split(' ')[0],{chords:10}], ['Chord progression',seq,{chords:36}],
      ['Picking pattern',s.coach?.pattern,{technique:22}],
      ['Song structure',/^\s*\{[^}]+\}\s*$/m.test(text) && parts.map(p=>p.name).join(' → '),{structure:24}],
      ['First words',part && words(part.text).split(/\s+/).slice(0,3).join(' '),{lyrics:10},section],
      ['Section lyrics',part && words(part.text),{lyrics:28},section],
      ['Section chords',part && chords(part.text),{chords:24},section],
      ['Full lyrics',lyric,{lyrics:38}], ['Full sheet',text,{...(seq?{chords:40}:{}),...(words(text)?{lyrics:38}:{}),...(/^\s*\{[^}]+\}\s*$/m.test(text)?{structure:24}:{})}]
    ].filter(h=>typeof h[1]==='number'||typeof h[1]==='string'&&h[1].trim());
  }
  function evidence(tested, difficulties, outcome, reveals) {
    const values = {};
    for (const k of tested) {
      const scoped = difficulties.includes(k) || !difficulties.some(d=>tested.includes(d));
      if (!scoped && outcome >= 2) continue;
      const base = scoped ? [100,86,68,46,25][outcome] : 94;
      const penalty = Math.max(0,...reveals.map(h=>h.penalties[k] || 0));
      values[k] = Math.max(0,base - penalty - (difficulties.includes(k)?6:0));
    }
    return values;
  }
  function score(s,k,history=attempts(s).filter(a=>!a.section)) {
    let value = null;
    for (const a of history) {
      const n = a.evidence?.[k];
      if (Number.isFinite(n)) value = value === null ? n : value + .25*(n-value);
    }
    return value === null ? null : Math.round(value);
  }
  function overall(s, keys=all, history=attempts(s).filter(a=>!a.section)) {
    let sum=0, weight=0;
    for (const k of applicable(s,keys)) {
      const value=score(s,k,history), w=s.coach?.weights?.[k] ?? skills[k][1];
      if(value!==null){sum+=value*w; weight+=w;}
    }
    return weight ? Math.round(sum/weight) : null;
  }
  function interval(s,a) {
    const old=s.coach?.interval || 1;
    if (!Object.keys(a.evidence).length) return null;
    if(a.outcome>=2 || a.weak.length) return Math.max(1,Math.floor(old/2));
    if(a.hints.length || a.section || applicable(s,all).some(k=>!Object.hasOwn(a.evidence,k)) || !['Full song recall','Random challenge','Performance','Recording preparation'].includes(a.mode)) return Math.min(old,3);
    return Math.min(90,Math.ceil(old*(a.outcome===0?2.5:1.6)));
  }
  function focus(s) {
    const latest=attempts(s).slice(-5).reverse();
    const sectionsNow=sections(s);
    const counts=new Map();
    for(const a of latest){
      const name=a.difficultSection||a.section;
      if(name && (a.outcome>=2 || a.weak.length) && sectionsNow.some(p=>p.name===name))counts.set(name,(counts.get(name)||0)+1);
    }
    if(counts.size)return {mode:'Weak section', section:[...counts].sort((a,b)=>b[1]-a[1])[0][0]};
    const weak=applicable(s,all).filter(k=>score(s,k)!==null).sort((a,b)=>score(s,a)-score(s,b))[0];
    if(weak && score(s,weak)<80)return {mode:weak==='lyrics'?'Lyrics recall':weak==='singing'?'Performance':'Guitar only'};
    return {mode:s.coach?.status==='Performance ready'?'Recording preparation':(attempts(s).length || s.count>0 || s.stage==='Learned')?'Full song recall':s.sheet?'Guided practice':'Full song recall'};
  }
  function urgency(s,now) {
    const due=s.coach?.due || s.nextReview || s.last || now-3*day;
    return Math.min(30,(now-due)/day)+(100-(overall(s)??55))/15;
  }
  function plan(songs,minutes,priority,now=Date.now()) {
    const ranked=[...songs].sort((a,b)=>rank(b)-rank(a));
    function rank(s){return urgency(s,now)+(priority==='Recording' && s.coach?.status==='Performance ready'?35:0)+(priority==='Learning' && !attempts(s).length?35:0);}
    const n=Math.min(ranked.length,Math.max(1,Math.floor(minutes/5)));
    return ranked.slice(0,n).map((s,i)=>({id:s.id,...focus(s),minutes:Math.floor(minutes/n)+(i<minutes%n?1:0)}));
  }
  return {day,skills,all,guitar,modes,outcomes,attempts,applicable,sections,hints,evidence,score,overall,interval,focus,urgency,plan};
})();
if(typeof module!=='undefined') module.exports=Coach;
