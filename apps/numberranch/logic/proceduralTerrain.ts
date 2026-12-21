/** Seeded, Phaser-free two-region terrain for Number Ranch. */
import { Rng } from '../../../src/core/rng';
import type { Circle, Segment, Vec2 } from './types';

export type RegionId = 'scrubland' | 'canyonlands';
export interface TerrainTown extends Vec2 { id: RegionId; spawns: readonly Vec2[] }
export interface ProceduralTerrain {
  width: number; height: number; towns: readonly TerrainTown[]; trail: readonly Vec2[];
  rocks: Circle[]; cacti: Circle[]; cliffs: Segment[];
  heightAt(x: number, y: number): number; regionAt(x: number, y: number): RegionId;
  blendAt(x: number, y: number): number; colorAt(x: number, y: number): readonly [number, number, number];
  traversable(from: Vec2, to: Vec2): boolean;
  water: readonly { x: number; y: number; radius: number }[];
  scenery: readonly { x: number; y: number; kind: 'scrub'|'grass'|'tree'|'pillar'|'arch'; scale: number; angle: number; tint: number }[];
}

const W = 15000, H = 8000, PI2 = Math.PI * 2;
const towns: readonly TerrainTown[] = [
  { id: 'scrubland', x: 2400, y: 4000, spawns: [{ x: 2120, y: 4000 }, { x: 2680, y: 4000 }] },
  { id: 'canyonlands', x: 12600, y: 4000, spawns: [{ x: 12320, y: 4000 }, { x: 12880, y: 4000 }] },
];
const trail: readonly Vec2[] = [
  { x: 3100, y: 4000 }, { x: 4700, y: 4050 }, { x: 6300, y: 3960 }, { x: 7900, y: 4020 },
  { x: 9300, y: 4000 }, { x: 10300, y: 4000 }, { x: 11400, y: 4000 }, { x: 11900, y: 4000 },
];
const clamp = (n:number,a:number,b:number) => Math.max(a,Math.min(b,n));
const smooth = (a:number,b:number,x:number) => { const t=clamp((x-a)/(b-a),0,1); return t*t*(3-2*t); };
const dist = (a:Vec2,b:Vec2) => Math.hypot(a.x-b.x,a.y-b.y);
function hash(seed:number,x:number,y:number):number { let n=(seed ^ Math.imul(x,0x45d9f3b) ^ Math.imul(y,0x119de1f3))|0; n=Math.imul(n^(n>>>16),0x45d9f3b); n=Math.imul(n^(n>>>16),0x45d9f3b); return ((n^(n>>>16))>>>0)/4294967296; }
function noise(seed:number,x:number,y:number,scale:number):number {
  const gx=x/scale, gy=y/scale, ix=Math.floor(gx), iy=Math.floor(gy), fx=gx-ix, fy=gy-iy;
  const u=fx*fx*(3-2*fx), v=fy*fy*(3-2*fy);
  const a=hash(seed,ix,iy)*2-1,b=hash(seed,ix+1,iy)*2-1,c=hash(seed,ix,iy+1)*2-1,d=hash(seed,ix+1,iy+1)*2-1;
  return (a+(b-a)*u)*(1-v)+(c+(d-c)*u)*v;
}
function segmentDistance(p:Vec2,a:Vec2,b:Vec2):number { const dx=b.x-a.x,dy=b.y-a.y,t=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy),0,1); return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy); }

export function generateTerrain(seed:number):ProceduralTerrain {
  const rng=new Rng(seed), s=seed|0;
  const raw=(x:number,y:number) => {
    const canyon=smooth(6800,8700,x), plateau=smooth(9100,10400,x);
    const broad=65*noise(s,x,y,2100)+30*noise(s^0x15a4e35,x,y,850)+12*noise(s^0x5bd1e99,x,y,310);
    const canyonValley=-210*Math.exp(-Math.pow((y-(4000+500*Math.sin(x/1700)))/1050,2))*canyon;
    const mesas=plateau*(270+80*noise(s^0x2f6e2b1,x,y,2600));
    const ridge=plateau*125*Math.max(0,noise(s^0x3912ac7,x,y,1250));
    const ramp=smooth(8200,11100,x);
    return broad+canyonValley+mesas+ridge+ramp*275;
  };
  const heightAt=(x:number,y:number):number => {
    const xx=clamp(x,0,W), yy=clamp(y,0,H); let z=raw(xx,yy);
    let nearest=Infinity; for(let i=0;i<trail.length-1;i++) nearest=Math.min(nearest,segmentDistance({x:xx,y:yy},trail[i],trail[i+1]));
    const tw=1-smooth(300,760,nearest); if(tw>0) { const target=raw(xx,4000); z=z*(1-tw)+target*tw; }
    // Town pads override the graded trail where their clearings meet it.
    for(const town of towns) { const d=Math.hypot((xx-town.x)/1250,(yy-town.y)/1100); const w=1-smooth(.85,1.25,d); z=z*(1-w)+raw(town.x,4000)*w; }
    return z;
  };
  const regionAt=(x:number,_y:number):RegionId => x<7500?'scrubland':'canyonlands';
  const blendAt=(x:number):number => smooth(6500,8500,x);
  const colorAt=(x:number,y:number):readonly[number,number,number] => {
    const b=blendAt(x), n=noise(s,x,y,620)*.025;
    const lo:[number,number,number]=[.56+n,.49+n,.31+n], hi:[number,number,number]=[.67+n,.43+n,.25+n];
    return [0,1,2].map(i=>lo[i]*(1-b)+hi[i]*b) as [number,number,number];
  };
  const rocks:Circle[]=[],cacti:Circle[]=[],cliffs:Segment[]=[];
  const reserved=(p:Vec2,r:number) => towns.some(t=>Math.hypot((p.x-t.x)/1300,(p.y-t.y)/1050)<1 || t.spawns.some(q=>dist(p,q)<r+460)) || trail.slice(0,-1).some((a,i)=>segmentDistance(p,a,trail[i+1])<r+240);
  for(let i=0;i<360;i++) { const p={x:rng.range(220,W-220),y:rng.range(220,H-220)},r=rng.range(34,100); if(reserved(p,r)||rocks.some(q=>dist(p,q)<q.radius+r+24)||cacti.some(q=>dist(p,q)<q.radius+r+24)) continue; if(rng.chance(.48)) rocks.push({...p,radius:r}); else cacti.push({...p,radius:rng.range(30,62)}); }
  // Natural escarpment fragments only; the broad ramp and trail stay clear.
  for(let i=0;i<34;i++) { const x=rng.range(8700,14300), y=rng.range(350,H-350), len=rng.range(220,540), side=rng.chance(.5)?1:-1; const seg={ax:x,ay:y,bx:x+side*len,by:y+rng.range(-130,130)}; const mid={x:(seg.ax+seg.bx)/2,y:(seg.ay+seg.by)/2}; if(reserved(mid,280))continue; cliffs.push(seg); }
  const scenery:ProceduralTerrain['scenery'][number][]=[];
  for(let i=0;i<520;i++) { const x=rng.range(80,W-80),y=rng.range(80,H-80),p={x,y}; if(reserved(p,150))continue; const canyon=blendAt(x); const kind=canyon>.6?rng.weighted(['scrub','grass','pillar','arch'] as const,[2,2,4,1]):rng.weighted(['scrub','grass','tree'] as const,[5,3,2]); scenery.push({x,y,kind,scale:rng.range(.7,1.45),angle:rng.range(0,PI2),tint:rng.int(-2,2)}); }
  const water=Array.from({length:8},()=>({x:rng.range(4300,10600),y:rng.range(1000,H-1000),radius:rng.range(90,210)})).filter(p=>!reserved(p,p.radius+130));
  const traversable=(from:Vec2,to:Vec2):boolean => {
    const d=dist(from,to), steps=Math.max(1,Math.ceil(d/90)); if(from.x<80||from.y<80||from.x>W-80||from.y>H-80||to.x<80||to.y<80||to.x>W-80||to.y>H-80)return false;
    for(let i=0;i<steps;i++){const t=i/steps,u=(i+1)/steps,a={x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t},b={x:from.x+(to.x-from.x)*u,y:from.y+(to.y-from.y)*u}; if(Math.abs(heightAt(a.x,a.y)-heightAt(b.x,b.y))/Math.max(1,dist(a,b))>.72)return false; }
    return true;
  };
  return {width:W,height:H,towns,trail,rocks,cacti,cliffs,heightAt,regionAt,blendAt,colorAt,traversable,water,scenery};
}
