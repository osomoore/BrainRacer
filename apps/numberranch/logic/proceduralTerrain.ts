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

const W=15000,H=8000,TAU=Math.PI*2;
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const smooth=(a:number,b:number,x:number)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const dist=(a:Vec2,b:Vec2)=>Math.hypot(a.x-b.x,a.y-b.y);
function hash(seed:number,x:number,y:number):number { let n=(seed^Math.imul(x,0x45d9f3b)^Math.imul(y,0x119de1f3))|0; n=Math.imul(n^(n>>>16),0x45d9f3b); n=Math.imul(n^(n>>>16),0x45d9f3b); return ((n^(n>>>16))>>>0)/4294967296; }
function noise(seed:number,x:number,y:number,scale:number):number { const gx=x/scale,gy=y/scale,ix=Math.floor(gx),iy=Math.floor(gy),fx=gx-ix,fy=gy-iy,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy); const a=hash(seed,ix,iy)*2-1,b=hash(seed,ix+1,iy)*2-1,c=hash(seed,ix,iy+1)*2-1,d=hash(seed,ix+1,iy+1)*2-1; return (a+(b-a)*u)*(1-v)+(c+(d-c)*u)*v; }
function segmentDistanceSq(x:number,y:number,a:Vec2,b:Vec2):number { const dx=b.x-a.x,dy=b.y-a.y,t=clamp(((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy),0,1),qx=x-a.x-t*dx,qy=y-a.y-t*dy; return qx*qx+qy*qy; }

export function generateTerrain(seed:number):ProceduralTerrain {
  const rng=new Rng(seed),s=seed|0;
  const y0=rng.range(3700,4300),y1=rng.range(3700,4300);
  const westX=rng.range(2200,2700),eastX=rng.range(12300,12800);
  const towns:readonly TerrainTown[]=[
    {id:'scrubland',x:westX,y:y0,spawns:[{x:westX-500,y:y0},{x:westX+500,y:y0}]},
    {id:'canyonlands',x:eastX,y:y1,spawns:[{x:eastX-500,y:y1},{x:eastX+500,y:y1}]},
  ];
  const jx=rng.range(10100,10500),jy=clamp((y0+y1)/2,3800,4200),sideY=rng.range(1850,2200);
  // Main east-west trail with a graded northern spur onto the plateau, then back to the canyon town.
  const trail:readonly Vec2[]=[{x:towns[0].x+850,y:y0},{x:4200,y:y0},{x:6100,y:jy},{x:8000,y:jy},{x:jx,y:jy},{x:10800,y:sideY},{x:11600,y:sideY},{x:10800,y:sideY},{x:jx,y:jy},{x:11400,y:jy},{x:towns[1].x-850,y:y1}];
  const water:{x:number;y:number;radius:number}[]=[];
  water.push({x:5200,y:2200,radius:155});
  for(let i=0;i<9;i++) { for(let attempt=0;attempt<50;attempt++){const p={x:i<3?rng.range(800,5600):rng.range(4500,10600),y:rng.range(900,H-900),radius:rng.range(95,175)};const townClear=towns.every(t=>Math.hypot((p.x-t.x)/1450,(p.y-t.y)/1200)>1);const trailClear=trail.slice(0,-1).every((a,k)=>segmentDistanceSq(p.x,p.y,a,trail[k+1])>(p.radius+520)**2);if(townClear&&trailClear){water.push(p);break;}} }
  const wash={x:rng.range(7800,9900),y:rng.range(2650,5400),radius:320};
  const raw=(x:number,y:number):number=>{
    const canyon=smooth(6800,8700,x),mesaX=smooth(9000,10100,x),mesaY=smooth(1050,1650,y)*(1-smooth(6250,6950,y)),plateau=mesaX*mesaY;
    const broad=65*noise(s,x,y,2100)+30*noise(s^0x15a4e35,x,y,850)+12*noise(s^0x5bd1e99,x,y,310);
    const valley=-230*Math.exp(-Math.pow((y-(4000+500*Math.sin(x/1700)))/1000,2))*canyon;
    const mesa=plateau*(330+95*noise(s^0x2f6e2b1,x,y,2600)),ridge=plateau*125*Math.max(0,noise(s^0x3912ac7,x,y,1250));
    const washDist=Math.hypot((x-wash.x)*.72,y-wash.y);
    const dryWash=-65*(1-smooth(wash.radius*.45,wash.radius,washDist));
    return broad+valley+mesa+ridge+smooth(8200,11100,x)*255+dryWash;
  };
  const heightAt=(x:number,y:number):number=>{
    const xx=clamp(x,0,W),yy=clamp(y,0,H); let z=raw(xx,yy),nearestSq=Infinity,nearestIndex=0,nearestT=0;
    for(let i=0;i<trail.length-1;i++){const a=trail[i],b=trail[i+1],dx=b.x-a.x,dy=b.y-a.y,t=clamp(((xx-a.x)*dx+(yy-a.y)*dy)/(dx*dx+dy*dy),0,1),qx=xx-a.x-t*dx,qy=yy-a.y-t*dy,q=qx*qx+qy*qy;if(q<nearestSq){nearestSq=q;nearestIndex=i;nearestT=t;}}
    const nearest=Math.sqrt(nearestSq),tw=1-smooth(190,520,nearest);
    if(tw>0){const a=trail[nearestIndex],b=trail[nearestIndex+1],target=raw(a.x,a.y)*(1-nearestT)+raw(b.x,b.y)*nearestT;z=z*(1-tw)+target*tw;}
    for(const town of towns){const dx=(xx-town.x)/1250,dy=(yy-town.y)/1100,d2=dx*dx+dy*dy;if(d2<1.5625){const w=1-smooth(.85,1.25,Math.sqrt(d2));z=z*(1-w)+raw(town.x,town.y)*w;}}
    for(const pond of water){const dx=xx-pond.x,dy=yy-pond.y,r=pond.radius*.78,d2=dx*dx+dy*dy;if(d2<r*r)z-=28*(1-smooth(0,r,Math.sqrt(d2)));}
    return z;
  };
  const regionAt=(x:number,_y:number):RegionId=>x<7500?'scrubland':'canyonlands';
  const blendAt=(x:number,_y:number):number=>smooth(6500,8500,x);
  const colorAt=(x:number,y:number):readonly[number,number,number]=>{
    const b=blendAt(x,y),n=noise(s,x,y,720)*.075,h=heightAt(x,y),green=smooth(.25,.85,noise(s^0x335a2b1,x,y,1450))*(1-b);
    const slope=Math.hypot(raw(x+55,y)-raw(x-55,y),raw(x,y+55)-raw(x,y-55))/110,rockFace=smooth(.12,.65,slope)*b;
    const band=b>.35?Math.sin((h+noise(s^0x891ab2,x,y,900)*55)/82)*.055:0;
    const tan=[.59+n,.50+n,.31+n],meadow=[.29+n,.48+n,.20+n],red=[.71+n+band-rockFace*.07,.34+n+band*.5-rockFace*.045,.21+n+band*.2-rockFace*.03];
    const scrub=tan.map((v,i)=>v*(1-green)+meadow[i]*green),base=scrub.map((v,i)=>v*(1-b)+red[i]*b);
    let d2=Infinity;for(let i=0;i<trail.length-1;i++)d2=Math.min(d2,segmentDistanceSq(x,y,trail[i],trail[i+1]));const dirt=1-smooth(135,310,Math.sqrt(d2)),ochre=[.58,.39,.22];
    return base.map((v,i)=>v*(1-dirt)+ochre[i]*dirt) as [number,number,number];
  };
  const closeToTrail=(p:Vec2,d:number):boolean=>{for(let i=0;i<trail.length-1;i++)if(segmentDistanceSq(p.x,p.y,trail[i],trail[i+1])<d*d)return true;return false;};
  const reserved=(p:Vec2,r:number):boolean=>{
    for(const t of towns){const dx=(p.x-t.x)/1300,dy=(p.y-t.y)/1050;if(dx*dx+dy*dy<1)return true;for(const q of t.spawns)if(dist(p,q)<r+460)return true;}
    return closeToTrail(p,r+240);
  };
  const rocks:Circle[]=[],cacti:Circle[]=[],cliffs:Segment[]=[];
  for(let i=0;i<480;i++){const p={x:rng.range(220,W-220),y:rng.range(220,H-220)},r=rng.range(34,100);if(reserved(p,r))continue;if(rocks.some(q=>dist(p,q)<q.radius+r+24)||cacti.some(q=>dist(p,q)<q.radius+r+24))continue;if(rng.chance(.48))rocks.push({...p,radius:r});else cacti.push({...p,radius:rng.range(30,62)});}
  // Visible cliff batches follow the upper and lower mesa rims; no random invisible wall fragments.
  for(const rimY of [1180,6860]) { for(let batch=0;batch<5;batch++){const bx=9700+batch*930+rng.range(-100,100);if(Math.abs(bx-jx)<1250)continue;const count=rng.int(2,4);for(let k=0;k<count;k++){const yy=rimY+rng.range(-100,100),len=rng.range(210,390);cliffs.push({ax:bx+k*len*.72,ay:yy,bx:bx+k*len*.72+len,by:yy+rng.range(-50,50)});}} }
  const scenery:ProceduralTerrain['scenery'][number][]=[];
  const scrubColors=[0x356b35,0x568743,0x9a824d,0x7b6a3f],canyonColors=[0xa8462b,0xc05a32,0xd07a42,0x8f3828];
  for(let cluster=0;cluster<82;cluster++){const cx=rng.range(350,W-350),cy=rng.range(350,H-350),count=rng.int(4,9);for(let j=0;j<count;j++){const x=clamp(cx+rng.range(-260,260),80,W-80),y=clamp(cy+rng.range(-220,220),80,H-80),p={x,y};if(reserved(p,150))continue;const c=blendAt(x,y),kind=c>.58?rng.weighted(['scrub','grass','pillar','arch'] as const,[2,2,4,1]):rng.weighted(['scrub','grass','tree'] as const,[5,3,2]);scenery.push({x,y,kind,scale:rng.range(.7,1.45),angle:rng.range(0,TAU),tint:rng.pick(c>.58?canyonColors:scrubColors)});}}
  scenery.push({x:11800+rng.range(-120,120),y:2750+rng.range(-100,100),kind:'arch',scale:2.25,angle:0,tint:0xc05a32});
  const traversable=(from:Vec2,to:Vec2):boolean=>{
    const d=dist(from,to),steps=Math.max(1,Math.ceil(d/90));if(from.x<80||from.y<80||from.x>W-80||from.y>H-80||to.x<80||to.y<80||to.x>W-80||to.y>H-80)return false;
    for(let i=0;i<steps;i++){const t=i/steps,u=(i+1)/steps,ax=from.x+(to.x-from.x)*t,ay=from.y+(to.y-from.y)*t,bx=from.x+(to.x-from.x)*u,by=from.y+(to.y-from.y)*u;if(Math.abs(heightAt(ax,ay)-heightAt(bx,by))/Math.max(1,Math.hypot(bx-ax,by-ay))>.72)return false;}return true;
  };
  return {width:W,height:H,towns,trail,rocks,cacti,cliffs,heightAt,regionAt,blendAt,colorAt,traversable,water,scenery};
}
