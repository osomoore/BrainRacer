const ISLAND_PROTOCOL = 'jbq-garden-island-v1';
const makeRng = seed => {
  let x = 2166136261;
  for (const c of String(seed)) x = Math.imul(x ^ c.codePointAt(0), 16777619);
  return () => {
    let n = x += 0x6d2b79f5;
    n = Math.imul(n ^ n >>> 15, n | 1);
    n ^= n + Math.imul(n ^ n >>> 7, n | 61);
    return ((n ^ n >>> 14) >>> 0) / 4294967296;
  };
};
const ISLAND_OFFSETS = [128, 127, -1, -128, -127, 1];
const hexId = (q,r) => (q+64)*128+r+64;
const hexAt = id => ({q:Math.floor(id/128)-64,r:id%128-64});
const islandPoint = id => {
  const {q,r}=hexAt(id);
  return [q+r/2,r*Math.sqrt(3)/2];
};
const islandNeighbors = id => ISLAND_OFFSETS.map(d=>id+d);
const sizeOf = topic => topic.questions.length+1;
const clampIsland = (raw,fallback,min,max) => {
  const n=Number(raw);
  return raw==null || !Number.isFinite(n) ? fallback : Math.min(max,Math.max(min,n));
};

function islandConnected(cells) {
  if (!cells.size) return false;
  const first=cells.values().next().value;
  const queue=[first], seen=new Set(queue);
  for (const id of queue) for (const d of ISLAND_OFFSETS) {
    const next=id+d;
    if (!cells.has(next) || seen.has(next)) continue;
    seen.add(next);
    queue.push(next);
  }
  return seen.size===cells.size;
}

function islandDepth(cells) {
  const depths=new Map(), queue=[];
  for (const id of cells) if (ISLAND_OFFSETS.some(d=>!cells.has(id+d))) {
    depths.set(id,0);
    queue.push(id);
  }
  for (const id of queue) for (const d of ISLAND_OFFSETS) {
    const next=id+d;
    if (!cells.has(next) || depths.has(next)) continue;
    depths.set(next,depths.get(id)+1);
    queue.push(next);
  }
  return depths;
}

function islandOutline(count,settings,random) {
  const angle=(random()-.5)*.75, phase=random()*Math.PI*2;
  const rx=Math.cos(angle), ry=Math.sin(angle);
  const ranked=new Map();
  const priority=id=>{
    if (!ranked.has(id)) {
      const [x,y]=islandPoint(id);
      const u=(x*rx+y*ry)/settings.aspect,v=y*rx-x*ry;
      const t=Math.atan2(v,u);
      const shape=1+settings.coast*(.17*Math.sin(3*t+phase)+.09*Math.sin(5*t-2*phase)+.035*Math.cos(9*t+phase));
      const texture=(((Math.imul(id,0x9e3779b1)>>>8)&255)/255-.5)*.34*settings.coast;
      ranked.set(id,Math.hypot(u,v)/shape+texture);
    }
    return ranked.get(id);
  };
  const land=new Set([hexId(0,0)]);
  const front=new Set(islandNeighbors(hexId(0,0)));
  while (land.size<count) {
    let next,best=Infinity;
    for (const id of front) {
      const score=priority(id);
      if (score<best || score===best && id<next) {next=id;best=score;}
    }
    front.delete(next);
    land.add(next);
    for (const n of islandNeighbors(next)) if (!land.has(n)) front.add(n);
  }
  return land;
}

function islandShuffle(items,random) {
  const list=[...items];
  for (let i=list.length-1;i>0;i--) {
    const j=Math.floor(random()*(i+1));
    [list[i],list[j]]=[list[j],list[i]];
  }
  return list;
}

function placeIslandWater(land,home,waterPlan,random,connect) {
  const shoreDepth=islandDepth(land);
  const water=new Map();
  // Tile -> feature index, and feature index -> type, so lakes can tell inlets apart
  // from each other (and from lakes) instead of just "is there water here".
  const featureOf=new Map(), featureType=[];
  const usedInlets=new Set();
  const hasInlet=connect && waterPlan.some(f=>f.type==='inlet');
  const homeBlock=new Set(home);
  for (const id of home) for (const n of islandNeighbors(id)) homeBlock.add(n);
  // Separate water's own tiles from the ring around them: when features may connect,
  // only the tiles themselves are off-limits, so a new lake can start against an inlet.
  const waterRim=new Set();
  const forbidden={has:id=>homeBlock.has(id)||water.has(id)||(!connect&&waterRim.has(id))};
  const inletInlandEnd=new Map(); // feature index -> inland-end tile id
  const inletNeighbors=id=>[...new Set(islandNeighbors(id).filter(n=>water.has(n))
    .map(n=>featureOf.get(n)).filter(idx=>featureType[idx]==='inlet'))];
  const lakeTouch=id=>islandNeighbors(id).some(n=>water.has(n)&&featureType[featureOf.get(n)]==='lake');
  for (let featureIndex=0;featureIndex<waterPlan.length;featureIndex++) {
    const {type,size}=waterPlan[featureIndex];
    featureType[featureIndex]=type;
    const lake=type==='lake';
    // Connected lakes grow out from an inlet, so they reach the sea without spending
    // extra tiles on a connecting channel. They may only touch inlets, never another
    // lake, and prefer an inlet no other lake has used yet.
    const joining=connect && lake && hasInlet;
    const inletEnds=new Set([...inletInlandEnd.values()]);
    const touchesInletEnd=id=>islandNeighbors(id).some(n=>inletEnds.has(n));
    const valid=[...land].filter(id=>!forbidden.has(id)
      && (joining?shoreDepth.get(id)>=2 && !lakeTouch(id) && touchesInletEnd(id)
        :lake?shoreDepth.get(id)>=3 && !lakeTouch(id):shoreDepth.get(id)===0));
    let candidates;
    if (joining) {
      // Rank 0: touches exactly one unused inlet (spends no spare inlets). Rank 1: touches
      // several inlets, at least one unused. Rank 2: every touched inlet is already used.
      const rank=id=>{
        const touched=inletNeighbors(id);
        if (!touched.some(idx=>!usedInlets.has(idx))) return 2;
        return touched.length>1?1:0;
      };
      const tiers=[[],[],[]];
      for (const id of valid) tiers[rank(id)].push(id);
      candidates=tiers.flatMap(tier=>islandShuffle(tier,random));
    } else {
      candidates=islandShuffle(valid,random);
    }
    let chosen,chosenInlets,allowedInlets=null;
    for (const start of candidates.slice(0,95)) {
      if (joining) allowedInlets=new Set(inletNeighbors(start));
      const patch=new Set([start]);
      const patchGrowthOrder=new Map([[start,0]]);
      const [x0,y0]=islandPoint(start);
      const flowAngle=Math.atan2(y0,x0)+Math.PI+(random()-.5)*.65;
      const flowX=Math.cos(flowAngle),flowY=Math.sin(flowAngle);
      let tip=start;
      while (patch.size<size) {
        const front=new Set((lake?[...patch]:[tip]).flatMap(islandNeighbors).filter(id=>land.has(id)
          && !patch.has(id) && !forbidden.has(id) && (lake?shoreDepth.get(id)>=2:shoreDepth.get(id)<=6)
          && (!lake || (!lakeTouch(id) && (!joining || inletNeighbors(id).every(idx=>allowedInlets.has(idx)))))));
        if (!front.size) break;
        const [x,y]=islandPoint(tip);
        const bend=(random()-.5)*.55;
        const score=id=>{
          const [a,b]=islandPoint(id);
          if (lake) return Math.hypot(a-x0,b-y0)+((id%7)/7)*.4;
          const progress=(a-x)*flowX+(b-y)*flowY;
          const sideways=(a-x)*flowY-(b-y)*flowX;
          return -progress+.3*Math.abs(sideways-bend)-(shoreDepth.get(id)-shoreDepth.get(tip))*.23;
        };
        tip=[...front].sort((a,b)=>score(a)-score(b)||a-b)[0];
        patch.add(tip);
        patchGrowthOrder.set(tip,patch.size-1);
      }
      if (patch.size!==size) continue;
      const remaining=new Set([...land].filter(id=>!patch.has(id)&&!home.has(id)));
      if (islandConnected(remaining)) {
        chosen=patch;chosenInlets=allowedInlets;
        if (type==='inlet') {
          let inlandEnd=null,maxDepth=-Infinity,maxOrder=-Infinity;
          for (const id of patch) {
            const depth=shoreDepth.get(id);
            if (depth>maxDepth || (depth===maxDepth && patchGrowthOrder.get(id)>maxOrder)) {
              maxDepth=depth;
              maxOrder=patchGrowthOrder.get(id);
              inlandEnd=id;
            }
          }
          inletInlandEnd.set(featureIndex,inlandEnd);
        }
        break;
      }
    }
    if (!chosen) return null;
    for (const id of chosen) {
      land.delete(id);
      water.set(id,type);
      featureOf.set(id,featureIndex);
      for (const n of islandNeighbors(id)) waterRim.add(n);
    }
    if (joining) for (const idx of chosenInlets) usedInlets.add(idx);
  }
  return water;
}

function partitionIsland(cells,topics,points,seams,random,budget) {
  if (topics.length===1) return [[topics[0],cells]];
  if (--budget.left<0) return null;
  const phase=random()*Math.PI*2;
  const angles=topics.length>7?14:10;
  let total=0;
  const divisions=topics.slice(0,-1).map((topic,i)=>({i:i+1,total:total+=sizeOf(topic)}))
    .filter(({total})=>Math.min(total,cells.length-total)>=.19*cells.length || topics.length<4)
    .sort((a,b)=>Math.abs(a.total-cells.length/2)-Math.abs(b.total-cells.length/2)).slice(0,7);
  const candidates=[], recorded=new Set();
  for (let a=0;a<angles;a++) {
    const theta=phase+a*Math.PI*2/angles;
    const c=Math.cos(theta),s=Math.sin(theta);
    const ranked=cells.map(id=>{
      const [x,y]=points.get(id);
      const across=-s*x+c*y;
      return [id,c*x+s*y+seams*(.95*Math.sin(across*.72+phase)+.32*Math.sin(across*1.25-phase))];
    }).sort((a,b)=>a[1]-b[1]||a[0]-b[0]).map(([id])=>id);
    for (const {i,total} of divisions) {
      const left=ranked.slice(0,total),fingerprint=left.slice().sort((a,b)=>a-b).join(',');
      if (recorded.has(fingerprint)) continue;
      recorded.add(fingerprint);
      const right=ranked.slice(total), lhs=new Set(left),rhs=new Set(right);
      if (!islandConnected(lhs)||!islandConnected(rhs)) continue;
      const perimeter=group=>{
        let edges=0;
        for(const id of group) for(const d of ISLAND_OFFSETS) if(!group.has(id+d)) edges++;
        return edges/Math.sqrt(group.size);
      };
      const score=perimeter(lhs)+perimeter(rhs)+.38*Math.abs(total/cells.length-.5);
      candidates.push({i,left,right,score});
    }
  }
  candidates.sort((a,b)=>a.score-b.score);
  for (const {i,left,right} of candidates.slice(0,settingsOfBudget(budget))) {
    const first=partitionIsland(left,topics.slice(0,i),points,seams,random,budget);
    if (!first) continue;
    const second=partitionIsland(right,topics.slice(i),points,seams,random,budget);
    if (second) return [...first,...second];
    if (budget.left<0) break;
  }
  return null;
}
function settingsOfBudget(budget) { return budget.left>100?8:4; }

function islandPlots(topics,groups,home,water,random) {
  const records=[];
  const [hx,hy]=islandPoint(home[0]);
  for (const [topic,ids] of groups) {
    const region=new Set(ids), depths=islandDepth(region);
    const [x,y]=ids.map(islandPoint).reduce(([u,v],[a,b])=>[u+a/ids.length,v+b/ids.length],[0,0]);
    const homeDistance=id=>{const [a,b]=islandPoint(id);return Math.hypot(a-hx,b-hy);};
    // Plaza sits as close to the middle of its own region as the shape allows, preferring
    // tiles further in from the border, and never one that would split the region in two.
    const middle=id=>{const [a,b]=islandPoint(id);return Math.hypot(a-x,b-y);};
    const inward=ids.slice().sort((a,b)=>depths.get(b)-depths.get(a)||middle(a)-middle(b)||homeDistance(a)-homeDistance(b)||a-b);
    const plaza=inward.find(id=>islandConnected(new Set(ids.filter(n=>n!==id))));
    if (plaza===undefined) throw new Error('Could not place a plaza without dividing a topic.');
    records.push({...hexAt(plaza),type:'plaza',region:topic.id});
    const centerDistance=id=>{const [a,b]=islandPoint(id);return (x-a)**2+(y-b)**2;};
    const plots=ids.filter(id=>id!==plaza).sort((a,b)=>depths.get(a)-depths.get(b)||centerDistance(b)-centerDistance(a)||a-b);
    const questions=islandShuffle(topic.questions,random).sort((a,b)=>a.points-b.points);
    for (let i=0;i<plots.length;i++) records.push({...hexAt(plots[i]),type:'question',region:topic.id,questionId:questions[i].id,points:questions[i].points});
  }
  home.forEach((id,i)=>records.push({...hexAt(id),type:'home',...(i===0?{homeCenter:true}:{})}));
  for (const [id,type] of water) records.push({...hexAt(id),type});
  return records;
}

function generateIsland(topics,input) {
  const seed=String(input.seed??'garden-1').trim()||'garden-1';
  const settings={
    seed,
    aspect:clampIsland(input.aspect,1.15,.75,1.55),
    coast:clampIsland(input.coast,.5,0,1),
    lakes:Math.round(clampIsland(input.lakes,2,0,3)),
    inlets:Math.round(clampIsland(input.inlets,1,0,3)),
    seams:clampIsland(input.seams,.5,0,1),
    connect:!!input.connect,
  };
  const questions=topics.reduce((n,topic)=>n+topic.questions.length,0);
  const totalLand=questions+topics.length+7;
  for (let attempt=0;attempt<15;attempt++) {
    const random=makeRng(seed+'|'+attempt);
    const lakePlan=[],inletPlan=[];
    for (let i=0;i<settings.lakes;i++) lakePlan.push({type:'lake',size:6+Math.floor(random()*5)});
    for (let i=0;i<settings.inlets;i++) inletPlan.push({type:'inlet',size:5+Math.floor(random()*5)});
    // Inlets go first when connecting, so each lake has sea-fed water to grow from.
    const waterPlan=settings.connect?[...inletPlan,...lakePlan]:[...lakePlan,...inletPlan];
    const outline=islandOutline(totalLand+waterPlan.reduce((n,feature)=>n+feature.size,0),settings,random);
    const homeCenter=hexId(Math.floor(random()*5)-2,Math.floor(random()*5)-2);
    const home=[homeCenter,...islandNeighbors(homeCenter)], protectedHome=new Set(home);
    const water=placeIslandWater(outline,protectedHome,waterPlan,random,settings.connect);
    if (!water) continue;
    const cells=[...outline].filter(id=>!protectedHome.has(id));
    if (!islandConnected(new Set(cells))) continue;
    const siblingGroups=[];
    for (let i=0;i<topics.length;i+=5) siblingGroups.push(topics.slice(i,i+5));
    const order=islandShuffle(siblingGroups,random).flatMap(group=>random()<.5?group.slice().reverse():group);
    const points=new Map(cells.map(id=>[id,islandPoint(id)]));
    const groups=partitionIsland(cells,order,points,settings.seams,random,{left:185});
    if (!groups) continue;
    return {seed,settings,cells:islandPlots(topics,groups,home,water,random),
      stats:{questions,plazas:topics.length,home:7,water:water.size,lakes:settings.lakes,inlets:settings.inlets,land:totalLand}};
  }
  throw new Error('Could not fit this water and shoreline combination. Try another seed or reduce the water.');
}
