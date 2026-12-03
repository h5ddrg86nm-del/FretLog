// A draw has no memory. Only Shuffle consumes a bag; only Recommended uses weights.
const Selection = (() => {
  function pick(pool, random=Math.random){
    return pool.length ? pool[Math.floor(random()*pool.length)] : null;
  }
  function shuffle(pool, bag, random=Math.random){
    if(!pool.length)return null;
    const ids=pool.map(s=>s.id), eligible=new Set(ids);
    bag.used=(bag.used||[]).filter(id=>eligible.has(id));
    let remaining=pool.filter(s=>!bag.used.includes(s.id));
    if(!remaining.length){bag.used=[];remaining=pool;}
    const song=pick(remaining,random);bag.used.push(song.id);return song;
  }
  function recommend(pool,last,urgency,random=Math.random){
    const candidates=pool.length>1?pool.filter(s=>s.id!==last):pool;
    const weights=candidates.map(s=>1+Math.max(0,urgency(s)));
    let n=random()*weights.reduce((a,b)=>a+b,0);
    return candidates.find((s,i)=>(n-=weights[i])<0)||candidates.at(-1)||null;
  }
  function group(s){
    const status=s.coach?.status;
    return status?['Playable from memory','Performance ready','Maintaining'].includes(status):s.stage==='Learned';
  }
  function pool(songs,source,today){
    if(source.startsWith('list:'))return songs.filter(s=>s.coach?.sets?.some(x=>x.name===source.slice(5)))
      .sort((a,b)=>rank(a)-rank(b));
    function rank(s){return s.coach.sets.find(x=>x.name===source.slice(5)).rank;}
    if(source==='Queue')return songs.filter(s=>Number.isFinite(s.coach?.queueRank)).sort((a,b)=>a.coach.queueRank-b.coach.queueRank);
    if(source==='Recently played')return songs.filter(s=>s.last).sort((a,b)=>b.last-a.last).slice(0,12);
    if(source==='Originals')return songs.filter(s=>s.original);
    if(source==='Favorites')return songs.filter(s=>s.coach?.favorite);
    const regular=songs.filter(s=>!s.original);
    if(source==='Mastered')return regular.filter(group);
    if(source==='Learning')return regular.filter(s=>!group(s));
    if(source==='Recommended')return regular.filter(s=>s.coach?.skipDate!==today);
    return regular;
  }
  return {pick,shuffle,recommend,pool};
})();
if(typeof module!=='undefined')module.exports=Selection;
