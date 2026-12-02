import Phaser from 'phaser';
import { gardener, ground, hash, house, plant } from './art';
import { paletteForRegion } from './palette';

/** Bake the title's miniature landscape at pixel-art resolution for the Phaser scene. */
export function gardenVista(scene:Phaser.Scene,portrait:boolean) {
  const name=portrait?'garden-vista-portrait':'garden-vista-landscape';
  if (scene.textures.exists(name)) return name;
  const w=portrait?270:680,h=portrait?460:390;
  const texture=scene.textures.createCanvas(name,w,h)!;
  const ctx=texture.getContext();
  const sky=ctx.createLinearGradient(0,0,0,h*.77);
  sky.addColorStop(0,'#16343f');sky.addColorStop(.55,'#37736b');sky.addColorStop(1,'#c6ca8f');
  ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
  function skyline(color:string,curve:number[],line:number) {
    ctx.fillStyle=color;
    ctx.beginPath();ctx.moveTo(0,h);
    curve.forEach((value,i)=>ctx.lineTo(Math.round(i*w/(curve.length-1)),Math.round(h*line+value)));
    ctx.lineTo(w,h);ctx.closePath();ctx.fill();
  }
  ctx.fillStyle='#ead686';
  ctx.beginPath();ctx.arc(w*.76,h*.43,Math.round(h*.086),0,Math.PI*2);ctx.fill();
  skyline('#76917a',[20,4,16,-11,18,6,24,-7,16,8],.53);
  skyline('#5d816b',[28,9,15,29,2,14,27,7,20,11],.59);
  skyline('#73915d',[34,29,11,27,23,5,16,25,11,9],.64);
  const floor=Math.round(h*.69);
  const cells = Array.from({length:12},(_,r)=>r-3).flatMap(r=>
    Array.from({length:34},(_,q)=>({x:q*30+r*15-160,y:floor+r*15,id:`${q}:${r}`,r,q})));
  const pixel=(x:number,y:number,scale:number,paint:()=>void)=>{
    ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);paint();ctx.restore();
  };
  for (const tile of cells) {
    if (tile.x<-32||tile.x>w+32||tile.y>h+22) continue;
    if (tile.r<-(hash(String(tile.q))%2)) continue;
    pixel(tile.x,tile.y,.625,()=>ground(ctx,hash(tile.id)%14,paletteForRegion(`vista-${Math.floor(tile.q/6)}`),true,true));
  }
  const brook=(x:number,y:number)=>ctx.lineTo(x,y);
  for (const [color,line] of [['#5c7e62',16],['#578f93',11],['#86b4a7',7]] as const) {
    ctx.beginPath();ctx.moveTo(w*.85,floor-25);
    brook(w*.8,floor+2);brook(w*.72,floor+18);brook(w*.58,floor+33);
    brook(w*.51,floor+61);brook(w*.38,h+28);
    ctx.strokeStyle=color;ctx.lineWidth=line;ctx.stroke();
  }
  const cottageX=w*(portrait?.56:.68),cottageY=floor+8;
  const props:{x:number;y:number;draw:()=>void;scale?:number}[]=[];
  props.push({x:cottageX,y:cottageY,draw:()=>house(ctx),scale:1});
  for (const tile of cells) {
    if (tile.x<0 || tile.x>w || tile.r<-1 || tile.y>h+12) continue;
    const variant=hash(tile.id);
    if (variant%4!==0 || Math.hypot(tile.x-cottageX,tile.y-cottageY)<42) continue;
    const points=[10,20,30][variant%3];
    const palette=paletteForRegion(`vista-${Math.floor(tile.q/6)}`);
    props.push({x:tile.x,y:tile.y,draw:()=>plant(ctx,points,'mature',`vista-${tile.q%7}`,variant%8,palette,variant)});
  }
  props.push({x:w*.25,y:floor+41,draw:()=>gardener(ctx,0,true,'water')});
  props.sort((a,b)=>a.y-b.y).forEach(prop=>pixel(prop.x,prop.y,prop.scale ?? .83,prop.draw));
  for(let i=0;i<29;i++){
    const v=hash(String(i));
    ctx.fillStyle=i%3?'#e6d394ba':'#f6e6b7aa';
    ctx.fillRect(v%w,Math.round(h*.24)+(v>>>11)%Math.round(h*.69),i%3===0?2:1,1);
  }
  texture.refresh();
  return name;
}
