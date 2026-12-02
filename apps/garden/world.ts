import { Rng } from '../../src/core/rng';

export interface Hex { q: number; r: number }
export interface GardenQuestion { id: number; points: 10 | 20 | 30; region: string }
type Territory = 0 | 1 | 2 | 3;
type PlantKind = 'flower' | 'shrub' | 'tree';
export interface GardenTile extends Hex {
  kind: 'question' | 'house' | 'entry' | 'decoration';
  territory: Territory;
  region?: string;
  question?: GardenQuestion;
  plant?: { kind: PlantKind; variety: string; color: number };
}
export interface GardenEdge { a: string; b: string; water: boolean; bridge: boolean; stream: boolean }
export interface GardenWorld { tiles: GardenTile[]; edges: GardenEdge[]; origin: Hex; newQuestionIds: number[] }
export interface ScheduleInput {
  date: string;
  kind: 'week' | 'review' | 'meet';
  r10: readonly [number, number];
  r20: readonly [number, number];
  r30: readonly [number, number];
}

const key = ({q,r}: Hex) => `${q},${r}`;
const fromKey = (id: string): Hex => {
  const [q,r] = id.split(',').map(Number);
  return { q, r };
};
const DIRECTIONS: readonly Hex[] = [
  {q:1,r:0}, {q:1,r:-1}, {q:0,r:-1}, {q:-1,r:0}, {q:-1,r:1}, {q:0,r:1},
];
const CENTER: Hex = { q:0, r:0 };
const TERRITORIES: readonly Territory[] = [0,1,2,3];
const neighbors = (h:Hex) => DIRECTIONS.map(d => ({q:h.q+d.q,r:h.r+d.r}));
const neighborsOf = (id:string) => neighbors(fromKey(id)).map(key);
export function hexDistance(a: Hex, b: Hex): number {
  return (Math.abs(a.q-b.q) + Math.abs(a.r-b.r) + Math.abs(a.q+a.r-b.q-b.r)) / 2;
}
const SPECIES: Record<PlantKind,readonly string[]> = {
  flower: ['daisy','tulip','bluebell','cosmos','primrose','poppy','aster','crocus'],
  shrub: ['boxwood','lavender','lilac','azalea','hydrangea','rosemary','camellia','forsythia'],
  tree: ['maple','oak','willow','plum','apple','birch','magnolia','cherry'],
};
const plantType = {10:'flower',20:'shrub',30:'tree'} as const;

/** The four cumulative meets introduce equal successive bands, starting with the highest IDs. */
export function territoryForQuestion(q: GardenQuestion): Territory {
  const top = {10:288,20:480,30:576};
  const perMeet = {10:72,20:48,30:24};
  return Math.min(3,Math.max(0,Math.floor((top[q.points]-q.id)/perMeet[q.points]))) as Territory;
}
function studyWeek(schedule:readonly ScheduleInput[],date:Date) {
  const stamp = [date.getFullYear(),date.getMonth()+1,date.getDate()].map(n=>String(n).padStart(2,'0')).join('-');
  const weeks = schedule.filter(row=>row.kind==='week');
  return weeks.filter(row=>row.date<=stamp).at(-1) ?? weeks[0];
}
function assignedQuestions(rows:readonly GardenQuestion[],week:ScheduleInput) {
  const ranges = {10:week.r10,20:week.r20,30:week.r30};
  return rows.filter(q=>q.id>=ranges[q.points][0] && q.id<=ranges[q.points][1]);
}
export function currentWeekNewQuestions(rows:readonly GardenQuestion[],schedule:readonly ScheduleInput[],date=new Date()) {
  const week = studyWeek(schedule,date);
  return week ? assignedQuestions(rows,week) : [];
}

interface Patch {
  region: string;
  territory: Territory;
  questions: GardenQuestion[];
  studies: {date:string; question:GardenQuestion}[];
  plazas: number;
}
function organizePatches(questions:readonly GardenQuestion[],schedule:readonly ScheduleInput[]) {
  const patchKey = (q:GardenQuestion) => `${territoryForQuestion(q)}:${q.region}`;
  const patches = new Map<string,Patch>();
  for (const q of questions) {
    const id=patchKey(q);
    if (!patches.has(id)) patches.set(id,{region:q.region,territory:territoryForQuestion(q),questions:[],studies:[],plazas:0});
    patches.get(id)!.questions.push(q);
  }
  for (const week of schedule) {
    if (week.kind!=='week') continue;
    const grouped = new Map<Patch,GardenQuestion[]>();
    for (const q of assignedQuestions(questions,week)) {
      const patch=patches.get(patchKey(q))!;
      const group=grouped.get(patch) ?? [];
      group.push(q);
      grouped.set(patch,group);
    }
    const preferred = [...grouped].sort(([,a],[,b])=>b.length-a.length);
    const match = preferred.find(([patch,group])=>group.some(q=>!patch.studies.some(s=>s.question.id===q.id)));
    if (!match) continue;
    const [patch,group]=match;
    const question=group.find(q=>!patch.studies.some(s=>s.question.id===q.id))!;
    patch.studies.push({date:week.date,question});
  }
  const regions = new Map<string,Patch[]>();
  for (const patch of patches.values()) {
    const local=regions.get(patch.region) ?? [];
    local.push(patch);
    regions.set(patch.region,local);
  }
  for (const local of regions.values()) {
    local.sort((a,b)=>b.questions.length-a.questions.length);
    const questions=local.reduce((n,patch)=>n+patch.questions.length,0);
    const plazas=Math.min(3,1+Math.floor(questions/36));
    for (let i=0;i<plazas;i++) local[i % local.length].plazas++;
  }
  return [...patches.values()];
}

function landSlots(counts: readonly number[],rng:Rng) {
  const house = [CENTER,...neighbors(CENTER)];
  const houseKeys = new Set(house.map(key));
  const total = counts.reduce((a,b)=>a+b,0);
  const rotation = rng.int(0,DIRECTIONS.length-1);
  const cells: Hex[] = [];
  for (let radius=2;cells.length<total;radius++) {
    let tile = {q:-radius,r:radius};
    for (const dir of DIRECTIONS) for (let i=0;i<radius;i++) {
      if (!houseKeys.has(key(tile))) cells.push(tile);
      tile={q:tile.q+dir.q,r:tile.r+dir.r};
    }
  }
  const angle = (h:Hex) => Math.atan2(h.r*Math.sqrt(3),2*h.q+h.r);
  const rotated = cells.slice(0,total).map(cell=>{
    let {q,r}=cell;
    for (let i=0;i<rotation;i++) [q,r]=[-r,q+r];
    return {q,r};
  });
  // Four radial slices put equal-size question sets on separate banks around the house.
  rotated.sort((a,b)=>angle(a)-angle(b) || hexDistance(a,CENTER)-hexDistance(b,CENTER));
  let offset=0;
  const slots=counts.map(count=>{
    const group = new Set(rotated.slice(offset,offset+count).map(key));
    offset+=count;
    return group;
  });
  return {house,slots};
}

function growPatch(available:Set<string>,count:number,rng:Rng) {
  const cells = new Set<string>();
  const frontier = new Set<string>();
  for (let i=0;i<count;i++) {
    const choice = rng.pick([...(frontier.size?frontier:available)]);
    available.delete(choice);
    frontier.delete(choice);
    cells.add(choice);
    for (const next of neighborsOf(choice)) if (available.has(next)) frontier.add(next);
  }
  return cells;
}
function patchTiles(patch:Patch,cells:Set<string>,rng:Rng,entryByDate:Map<string,Hex>,varieties:Map<string,string>) {
  const tiles: GardenTile[] = [];
  const center = [...cells].map(fromKey).reduce((sum,h)=>({q:sum.q+h.q/cells.size,r:sum.r+h.r/cells.size}),{q:0,r:0});
  const info = {region:patch.region,territory:patch.territory};
  const placed = new Set<number>();

  function addPlant(h:Hex,question:GardenQuestion) {
    const kind=plantType[question.points];
    const name=`${question.region}:${kind}`;
    let variety=varieties.get(name);
    if (!variety) {
      variety=rng.pick(SPECIES[kind]);
      varieties.set(name,variety);
    }
    tiles.push({...h,...info,kind:'question',question,plant:{kind,variety,color:rng.int(0,7)}});
    placed.add(question.id);
  }

  // Each weekly entrance shares an edge with at least one of its own study hexes.
  const paired = [...cells].sort((a,b)=>hexDistance(fromKey(a),center)-hexDistance(fromKey(b),center));
  for (const study of patch.studies) {
    const entry = paired.find(id=>cells.has(id) && neighborsOf(id).some(n=>cells.has(n)));
    if (!entry) break;
    const studyCell = neighborsOf(entry).find(id=>cells.has(id))!;
    const h=fromKey(entry);
    cells.delete(entry);
    cells.delete(studyCell);
    tiles.push({...h,...info,kind:'entry'});
    entryByDate.set(study.date,h);
    addPlant(fromKey(studyCell),study.question);
  }
  for (let i=0;i<patch.plazas;i++) {
    const plaza = [...cells].sort((a,b)=>{
      const spread = (cell:string) => tiles.filter(t=>t.kind==='decoration').reduce((d,t)=>d+1/Math.max(1,hexDistance(fromKey(cell),t)),0);
      return hexDistance(fromKey(a),center)-hexDistance(fromKey(b),center) + 4*(spread(a)-spread(b));
    })[0];
    cells.delete(plaza);
    tiles.push({...fromKey(plaza),...info,kind:'decoration'});
  }
  const queue = rng.shuffle([...cells]);
  for (const question of patch.questions) if (!placed.has(question.id)) addPlant(fromKey(queue.pop()!),question);
  // A disconnected tail can leave an unused slot when a synthetic schedule has overlapping weeks.
  for (const id of queue) tiles.push({...fromKey(id),...info,kind:'entry'});
  return tiles;
}

function mapEdges(tiles: readonly GardenTile[],rng:Rng) {
  const byKey = new Map(tiles.map(t=>[key(t),t]));
  const edges: GardenEdge[] = [];
  const borders = new Map<string,GardenEdge[]>();
  const parent = new Map(tiles.map(t=>[key(t),key(t)]));
  const root = (id:string):string => {
    const p=parent.get(id)!;
    if (p===id) return id;
    const found=root(p);
    parent.set(id,found);
    return found;
  };
  const connect = (a:string,b:string) => {
    const left=root(a),right=root(b);
    if (left===right) return false;
    parent.set(right,left);
    return true;
  };

  for (const tile of tiles) for (const b of neighbors(tile).map(key)) {
    const a=key(tile), other=byKey.get(b);
    if (!other || a>=b) continue;
    const water = tile.kind!=='house' && other.kind!=='house' && tile.territory!==other.territory;
    const edge = {a,b,water,bridge:false,stream:false};
    edges.push(edge);
    if (water) {
      const id=[tile.territory,other.territory].sort().join(':');
      const list=borders.get(id) ?? [];
      list.push(edge);
      borders.set(id,list);
    } else connect(a,b);
  }
  for (const bank of borders.values()) {
    const group=rng.shuffle(bank);
    const bridge=group.find(e=>byKey.get(e.a)?.kind==='question' && byKey.get(e.b)?.kind==='question') ?? group[0];
    bridge.bridge=true;
    connect(bridge.a,bridge.b);
    for (const edge of group) if (connect(edge.a,edge.b)) edge.bridge=true;
  }
  addStreams(edges,byKey,rng);
  return edges;
}

function addStreams(edges:GardenEdge[],tiles:ReadonlyMap<string,GardenTile>,rng:Rng) {
  const corners = (id:string) => {
    const {q,r}=fromKey(id);
    return [[0,-2],[1,-1],[1,1],[0,2],[-1,1],[-1,-1]].map(([x,y])=>`${2*q+r+x},${3*r+y}`);
  };
  const banks = edges.filter(e=>!e.water && [e.a,e.b].every(id=>tiles.get(id)?.kind==='question')).map(edge=>{
    const right=new Set(corners(edge.b));
    return {edge,vertices:corners(edge.a).filter(v=>right.has(v))};
  });
  for (const territory of TERRITORIES) {
    const local=banks.filter(({edge})=>tiles.get(edge.a)!.territory===territory);
    if (!local.length) continue;
    let segment=rng.pick(local), to=segment.vertices[0];
    const max=rng.int(4,8);
    for (let i=0;i<max;i++) {
      segment.edge.stream=true;
      segment.edge.bridge=i===2 || i===5;
      const next=local.filter(other=>!other.edge.stream && other.vertices.includes(to));
      if (!next.length) break;
      segment=rng.pick(next);
      to=segment.vertices.find(v=>v!==to)!;
    }
  }
}

/** Terrain and planted question IDs stay in place as the study calendar advances. */
export function generateGardenWorld(input:{seed:number;questions:readonly GardenQuestion[];schedule:readonly ScheduleInput[];date?:Date}): GardenWorld {
  if (input.questions.length!==576 || new Set(input.questions.map(q=>q.id)).size!==576) {
    throw new Error('Garden needs 576 distinct JBQ questions.');
  }
  const rng=new Rng(input.seed);
  const patches=organizePatches(input.questions,input.schedule);
  const size=(p:Patch)=>p.questions.length+p.plazas+p.studies.length;
  const counts=TERRITORIES.map(t=>patches.filter(p=>p.territory===t).reduce((n,p)=>n+size(p),0));
  const {house,slots}=landSlots(counts,rng);
  const entries=new Map<string,Hex>(), varieties=new Map<string,string>();
  const tiles:GardenTile[]=house.map(h=>({...h,kind:'house',territory:0}));
  for (const patch of patches.sort((a,b)=>size(b)-size(a) || a.region.localeCompare(b.region))) {
    const cells=growPatch(slots[patch.territory],size(patch),rng);
    tiles.push(...patchTiles(patch,cells,rng,entries,varieties));
  }
  const week=studyWeek(input.schedule,input.date ?? new Date());
  const newQuestionIds=week ? assignedQuestions(input.questions,week).map(q=>q.id) : [];
  const origin=week && entries.get(week.date) || CENTER;
  return {tiles,edges:mapEdges(tiles,rng),origin,newQuestionIds};
}

export function canExpandFrom(tile:GardenTile,isWilted:(questionId:number)=>boolean) {
  return !tile.question || !isWilted(tile.question.id);
}

/** Dijkstra search across the same physical edges used for drawing. */
export function findGardenRoute(
  world:GardenWorld,from:Hex,to:Hex,canEnter:(tile:GardenTile)=>boolean=()=>true,
  edgeCost:(from:Hex,to:Hex)=>number=()=>1,
): Hex[] | null {
  const byKey=new Map(world.tiles.map(tile=>[key(tile),tile]));
  const start=key(from), goal=key(to);
  if (!byKey.has(start) || !byKey.has(goal)) return null;
  const next=new Map<string,string[]>();
  for (const e of world.edges) {
    if (e.water && !e.bridge) continue;
    for (const [a,b] of [[e.a,e.b],[e.b,e.a]]) {
      const list=next.get(a) ?? [];
      list.push(b);
      next.set(a,list);
    }
  }
  const best=new Map([[start,0]]), previous=new Map<string,string>();
  const pending=new Set([start]);
  while (pending.size) {
    let at=start,cost=Infinity;
    for (const id of pending) {
      const d=best.get(id)!;
      if (d<cost) {at=id;cost=d;}
    }
    if (at===goal) {
      const route=[byKey.get(at)!];
      while(at!==start) {
        at=previous.get(at)!;
        route.push(byKey.get(at)!);
      }
      return route.reverse().map(({q,r})=>({q,r}));
    }
    pending.delete(at);
    for (const id of next.get(at) ?? []) {
      const tile=byKey.get(id)!;
      if (!canEnter(tile)) continue;
      const distance=cost+Math.max(.01,edgeCost(byKey.get(at)!,tile));
      if (distance>=(best.get(id) ?? Infinity)) continue;
      best.set(id,distance);
      previous.set(id,at);
      pending.add(id);
    }
  }
  return null;
}
