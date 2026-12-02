import Phaser from 'phaser';
import { decoration, gardener, ground, hash, HEX, house, plant, type PlantStage } from './art';
import { paletteForRegion, themeForRegion, YARD_PALETTE } from './palette';
import type { GardenEdge, GardenTile, GardenWorld } from './world';

export interface GardenMapPlant {
  state:string; variety:string; color:number;
  /** Retained healthy stage while wilting, drawn in place of a separate droop shape. */
  wiltedFrom?:string;
  /** A mature plant one watering away from a seed packet. */
  seedReady?:boolean;
}
export interface GardenMapOptions {
  seed:number;
  start:string;
  plant:(tile:GardenTile)=>GardenMapPlant|undefined;
  decoration:(tile:GardenTile)=>string|undefined;
  isPlaza:(tile:GardenTile)=>boolean;
  isCurrent:(tile:GardenTile)=>boolean;
  hasPath:(edge:GardenEdge)=>boolean;
  onSelect:(key:string)=>void;
  onEdge:(edge:GardenEdge)=>void;
  blocked:()=>boolean;
}
type Point={x:number;y:number};
type Direction='up'|'down'|'left'|'right';
interface Side { a:Point; b:Point; x1:number; y1:number; x2:number; y2:number; edge:GardenEdge }

const key = ({q,r}:GardenTile) => `${q},${r}`;
const pair = (a:string,b:string) => a<b ? `${a}|${b}` : `${b}|${a}`;
const project = ({q,r}:GardenTile):Point => ({x:48*q+24*r,y:24*r});
const shifts:Record<Direction,readonly [number,number][]> = {
  left:[[-48,0]],right:[[48,0]],up:[[24,-24],[-24,-24]],down:[[-24,24],[24,24]],
};
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;

function stroke(ctx:CanvasRenderingContext2D,x1:number,y1:number,x2:number,y2:number,color:string,width:number) {
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
}

function bake(
  scene:Phaser.Scene, id:string,width:number,height:number, x:number,y:number,
  draw:(context:CanvasRenderingContext2D)=>void,
) {
  if (!scene.textures.exists(id)) {
    const texture=scene.textures.createCanvas(id,width,height)!;
    const ctx=texture.getContext();
    ctx.translate(x,y);draw(ctx);ctx.resetTransform();
    texture.refresh();
  }
  return id;
}

/** Native scene graph and camera for the projected hex garden. */
export class PhaserGardenMap {
  private readonly camera:Phaser.Cameras.Scene2D.Camera;
  private readonly tiles:Map<string,GardenTile>;
  private readonly positions:Map<string,Point>;
  private readonly sides:Map<string,Side>;
  private readonly ground = new Map<string,Phaser.GameObjects.Image>();
  private readonly objects = new Map<string,Phaser.GameObjects.Image>();
  private readonly flags = new Map<string,Phaser.GameObjects.Image>();
  private readonly player:Phaser.GameObjects.Image;
  private readonly cursor:Phaser.GameObjects.Image;
  private readonly paths:Phaser.Textures.CanvasTexture;
  private readonly water:Phaser.Textures.CanvasTexture;
  private readonly bounds:Phaser.Geom.Rectangle;
  private readonly pathName:string;
  private readonly waterName:string;
  private selected:string;
  private target:string;
  private landscaping=false;
  private pathSignature='';
  private drag?:{id:number;x:number;y:number;length:number};
  private pinch?:{x:number;y:number;length:number};
  private walk?:Phaser.Tweens.Tween;

  constructor(private readonly scene:Phaser.Scene, world:GardenWorld, private readonly opts:GardenMapOptions) {
    this.camera=scene.cameras.main;
    this.selected=this.target=opts.start;
    this.tiles=new Map(world.tiles.map(tile=>[key(tile),tile]));
    this.positions=new Map(world.tiles.map(tile=>[key(tile),project(tile)]));
    const positions=[...this.positions.values()];
    const left=Math.min(...positions.map(p=>p.x))-40, right=Math.max(...positions.map(p=>p.x))+40;
    const top=Math.min(...positions.map(p=>p.y))-45, bottom=Math.max(...positions.map(p=>p.y))+45;
    this.bounds=new Phaser.Geom.Rectangle(left,top,right-left,bottom-top);
    this.sides=new Map(world.edges.map(edge=>{
      const a=this.positions.get(edge.a)!,b=this.positions.get(edge.b)!;
      const shared=HEX.filter(([x,y])=>HEX.some(([xo,yo])=>a.x+x===b.x+xo && a.y+y===b.y+yo));
      const [[x,y],[u,v]]=shared;
      return [pair(edge.a,edge.b),{a,b,x1:a.x+x,y1:a.y+y,x2:a.x+u,y2:a.y+v,edge}];
    }));
    this.camera.setBackgroundColor('#a1b783');
    this.camera.setBounds(left-220,top-180,this.bounds.width+440,this.bounds.height+360);
    const meadow=bake(scene,'garden-meadow',128,96,0,0,ctx=>{
      ctx.fillStyle='#a1b783';ctx.fillRect(0,0,128,96);
      for (let i=0;i<41;i++) {
        const h=hash(String(i));
        ctx.fillStyle=i%3===0?'#c0ca96':'#94ac7b';
        ctx.fillRect(h%128,(h>>>7)%96,2+i%3,1);
      }
    });
    scene.add.tileSprite(this.bounds.centerX,this.bounds.centerY,this.bounds.width+460,this.bounds.height+380,meadow).setDepth(-10000);
    for (const [id,tile] of this.tiles) this.refreshGround(id,tile);
    this.waterName=`garden-rivers-${opts.seed}`;
    this.pathName=`garden-paths-${opts.seed}`;
    this.water=this.makeLayer(this.waterName,1000);
    this.paths=this.makeLayer(this.pathName,1001);
    this.buildWater();
    const marker=bake(scene,'garden-aim',56,40,28,20,ctx=>{
      ctx.strokeStyle='#614b31';ctx.lineWidth=4;
      ctx.beginPath(); HEX.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.stroke();
      ctx.strokeStyle='#fff3aa';ctx.lineWidth=2;ctx.stroke();
    });
    this.cursor=scene.add.image(0,0,marker).setDepth(1002);
    this.player=scene.add.image(0,0,this.gardenerTexture('standing')).setOrigin(.5,36/42).setName('gardener');
    this.resetPlayer(opts.start);
    this.refresh();
    this.select(opts.start);
    const startZoom=scene.scale.width<650?1.58:Math.min(2.15,scene.scale.height/470);
    this.camera.setZoom(startZoom);
    this.focus(opts.start);
    scene.input.on('pointerdown',this.down,this);
    scene.input.on('pointermove',this.pointerMove,this);
    scene.input.on('pointerup',this.up,this);
    scene.input.on('pointerupoutside',this.cancel,this);
    scene.input.on('wheel',this.wheel,this);
  }

  private makeLayer(name:string,depth:number) {
    const texture=this.scene.textures.createCanvas(name,this.bounds.width,this.bounds.height)!;
    this.scene.add.image(this.bounds.x,this.bounds.y,name).setOrigin(0).setDepth(depth);
    return texture;
  }

  private drawLayer(texture:Phaser.Textures.CanvasTexture,draw:(ctx:CanvasRenderingContext2D)=>void) {
    const ctx=texture.getContext();
    ctx.clearRect(0,0,this.bounds.width,this.bounds.height);
    ctx.translate(-this.bounds.x,-this.bounds.y);
    ctx.lineCap='round';
    draw(ctx);
    ctx.resetTransform();texture.refresh();
  }

  private buildWater() {
    const river=[...this.sides.values()].filter(({edge})=>edge.water||edge.stream);
    this.drawLayer(this.water,ctx=>{
      for(const s of river) stroke(ctx,s.x1,s.y1,s.x2,s.y2,'#526a53',s.edge.stream?8:17);
      for(const s of river) stroke(ctx,s.x1,s.y1,s.x2,s.y2,'#528b93',s.edge.stream?5:13);
      for(const s of river) {
        const wide=s.edge.stream?3:9;
        stroke(ctx,s.x1,s.y1-1,s.x2,s.y2-1,'#79adae',wide);
        stroke(ctx,s.x1+(s.x2-s.x1)*.22,s.y1+(s.y2-s.y1)*.22-2,
          s.x1+(s.x2-s.x1)*.56,s.y1+(s.y2-s.y1)*.56-2,'#acd4c1',1.5);
        if (!s.edge.bridge) continue;
        ctx.save();ctx.translate((s.a.x+s.b.x)/2,(s.a.y+s.b.y)/2);
        ctx.rotate(Math.atan2(s.b.y-s.a.y,s.b.x-s.a.x));
        ctx.fillStyle='#694e3a';ctx.fillRect(-13,-6,26,12);
        for(let i=-12;i<12;i+=4){ctx.fillStyle=i%3?'#c79c67':'#e3bc7f';ctx.fillRect(i,-5,3,10);}
        ctx.fillStyle='#f2d28e';ctx.fillRect(-13,-6,26,1);
        ctx.restore();
      }
    });
  }

  private gardenerTexture(frame:'standing'|'walk'|'water'|'plant') {
    return bake(this.scene,`garden-gardener-${frame}`,42,42,21,36,ctx=>{
      gardener(ctx,frame==='walk'?110:0,frame==='walk',frame==='water'?'water':frame==='plant'?'plant':undefined);
    });
  }

  private objectTexture(tile:GardenTile) {
    if (tile.kind==='house' && tile.q===0 && tile.r===0) return bake(this.scene,'garden-cottage',108,95,54,84,house);
    if (tile.kind==='entry') return bake(this.scene,'garden-trailhead',108,95,54,84,ctx=>{
      ctx.fillStyle='#8a6748';ctx.fillRect(-3,-15,4,16);
      ctx.fillStyle='#f1cd89';ctx.fillRect(-8,-17,14,7);
      ctx.fillStyle='#ae8654';ctx.fillRect(-6,-15,10,2);
    });
    if (this.opts.isPlaza(tile)) {
      const type=this.opts.decoration(tile);
      return bake(this.scene,`garden-place-${type ?? 'plaza'}`,108,95,54,84,ctx=>decoration(ctx,type));
    }
    const appearance=this.opts.plant(tile);
    const points=tile.question?.points;
    if (!appearance || !points) return undefined;
    const detail=hash(key(tile))%28;
    const theme=themeForRegion(tile.region);
    const stage:PlantStage=appearance.state==='wilting' ? (appearance.wiltedFrom as PlantStage|undefined) ?? 'mature' : appearance.state as PlantStage;
    const style=appearance.state==='wild' ? `wild-${theme}-${detail}`
      : `${points}-${appearance.state}-${appearance.wiltedFrom ?? ''}-${appearance.variety}-${appearance.color}-${theme}-${appearance.seedReady?1:0}`;
    return bake(this.scene,`garden-growth-${style}`,108,95,54,84,ctx=>{
      plant(ctx,points,stage,appearance.variety,appearance.color,paletteForRegion(tile.region),detail,
        {wilting:appearance.state==='wilting',seedReady:!!appearance.seedReady});
    });
  }

  private refreshGround(id:string,tile:GardenTile) {
    const p=this.positions.get(id)!;
    const isQuestion=tile.kind==='question';
    const appearance=isQuestion ? this.opts.plant(tile) : undefined;
    const cultivated=!isQuestion || (!!appearance && appearance.state!=='wild');
    const palette=isQuestion ? paletteForRegion(tile.region) : YARD_PALETTE;
    const theme=isQuestion ? themeForRegion(tile.region) : 'yard';
    const detail=hash(`${this.opts.seed}:${id}`)%14;
    const border=tile.kind!=='house' && tile.kind!=='entry';
    const texture=bake(this.scene,`garden-ground-${theme}-${detail}-${Number(cultivated)}`,52,44,26,18,
      ctx=>ground(ctx,detail,palette,cultivated,border));
    const current=this.ground.get(id);
    if (current) { if (current.texture.key!==texture) current.setTexture(texture); }
    else this.ground.set(id,this.scene.add.image(p.x,p.y,texture).setOrigin(.5,18/44).setDepth(p.y).setName(`hex:${id}`));
  }

  private refreshTile(id:string,tile:GardenTile) {
    const p=this.positions.get(id)!;
    const tex=this.objectTexture(tile);
    const current=this.objects.get(id);
    if (!tex && current) { current.destroy();this.objects.delete(id); }
    if (tex && current?.texture.key!==tex) {
      if (current) current.setTexture(tex);
      else this.objects.set(id,this.scene.add.image(p.x,p.y,tex).setOrigin(.5,84/95).setDepth(1100+p.y));
    }
    const flag=this.flags.get(id);
    if (!this.opts.isCurrent(tile)) { if (flag) {flag.destroy();this.flags.delete(id);} return; }
    if (flag) return;
    // A soft glint, not a post+flag: at dozens of current-week hexes a recognisable signage shape
    // reads as litter across the whole map, so this stays a tiny diamond of light instead.
    const marker=bake(this.scene,'garden-study',8,8,4,4,ctx=>{
      ctx.fillStyle='#f6d47b55';ctx.fillRect(1,3,6,2);ctx.fillRect(3,1,2,6);
      ctx.fillStyle='#fff3c4';ctx.fillRect(3,3,2,2);
    });
    this.flags.set(id,this.scene.add.image(p.x+13,p.y-10,marker).setOrigin(.5).setAlpha(.8).setDepth(1100+p.y));
  }

  refresh() {
    for(const [id,tile] of this.tiles){this.refreshGround(id,tile);this.refreshTile(id,tile);}
    const paths=[...this.sides.values()].filter(side=>this.opts.hasPath(side.edge));
    const signature=paths.map(({edge})=>pair(edge.a,edge.b)).join(',');
    if (signature===this.pathSignature) return;
    this.pathSignature=signature;
    this.drawLayer(this.paths,ctx=>{
      for(const s of paths) stroke(ctx,s.x1,s.y1,s.x2,s.y2,'#8a6e4b',7);
      for(const s of paths) {
        stroke(ctx,s.x1,s.y1-1,s.x2,s.y2-1,'#dabc86',5);
        stroke(ctx,s.x1,s.y1-2,s.x2,s.y2-2,'#ecd49a',1);
      }
    });
  }

  select(id:string) {
    const p=this.positions.get(id);
    if (!p) return;
    this.selected=this.target=id;
    this.cursor.setPosition(p.x,p.y).setAlpha(1);
  }
  aim(direction:Direction) {
    const origin=this.positions.get(this.target)!;
    const target=shifts[direction].map(([dx,dy])=>this.tileAt({x:origin.x+dx,y:origin.y+dy})).find(Boolean);
    if (!target) return;
    this.target=target;
    const p=this.positions.get(target)!;
    this.cursor.setPosition(p.x,p.y).setAlpha(target===this.selected?1:.85);
    const camera=this.camera;
    if (Math.abs(p.x-camera.midPoint.x)*camera.zoom>camera.width*.32
      || Math.abs(p.y-camera.midPoint.y)*camera.zoom>camera.height*.3) this.focus(target);
  }
  aimed() { return this.target; }
  focus(id:string) {
    const p=this.positions.get(id);
    if (!p) return;
    this.camera.stopFollow();
    if (reduced()) this.camera.centerOn(p.x,p.y);
    else this.camera.pan(p.x,p.y,260,'Sine.easeOut',true);
  }
  zoom(factor:number) { this.camera.setZoom(Phaser.Math.Clamp(this.camera.zoom*factor,.18,3.3)); }
  overview() {
    this.camera.panEffect.reset();
    this.camera.setZoom(Math.min(this.camera.width/this.bounds.width,this.camera.height/this.bounds.height)*.93);
    this.camera.centerOn(this.bounds.centerX,this.bounds.centerY);
  }
  editPaths(on:boolean) {this.landscaping=on;this.cursor.setTint(on?0xffc982:0xffffff);}

  move(keys:string[],done:()=>void) {
    const end=this.positions.get(keys.at(-1) ?? '');
    if (!end) {done();return;}
    this.walk?.stop();
    if (keys.length<=1 || reduced()) {
      this.resetPlayer(keys.at(-1)!);
      done();return;
    }
    const segments:{from:Point;to:Point;fromTime:number;time:number}[]=[];
    let elapsed=0;
    const append=(from:Point,to:Point,rate=1)=>{
      const time=distance(from,to)*3.9/rate;
      if (time===0) return;
      segments.push({from,to,fromTime:elapsed,time});elapsed+=time;
    };
    for(let i=1;i<keys.length;i++) {
      const a=this.positions.get(keys[i-1])!,b=this.positions.get(keys[i])!;
      const side=this.sides.get(pair(keys[i-1],keys[i]));
      if (side && this.opts.hasPath(side.edge)) {
        const near={x:(side.x1+side.x2*3)/4,y:(side.y1+side.y2*3)/4};
        const far={x:(side.x1*3+side.x2)/4,y:(side.y1*3+side.y2)/4};
        const [enter,exit]=distance(a,near)<distance(a,far)?[near,far]:[far,near];
        append(a,enter);append(enter,exit,1.6);append(exit,b);
      } else append(a,b);
    }
    if (!segments.length) {done();return;}
    this.camera.panEffect.reset();
    this.camera.startFollow(this.player,true,.11,.11);
    this.walk=this.scene.tweens.addCounter({from:0,to:elapsed,duration:Math.min(4200,elapsed),ease:'Linear',
      onUpdate:tween=>{
        const moment=tween.getValue() ?? 0;
        const step=segments.find(part=>moment<part.fromTime+part.time) ?? segments.at(-1)!;
        const t=Phaser.Math.Clamp((moment-step.fromTime)/step.time,0,1);
        this.setPlayer(Phaser.Math.Linear(step.from.x,step.to.x,t),Phaser.Math.Linear(step.from.y,step.to.y,t));
        this.player.setTexture(this.gardenerTexture(Math.floor(moment/95)%2?'walk':'standing'));
        this.player.setFlipX(step.to.x<step.from.x);
      },
      onComplete:()=>{
        this.camera.stopFollow();this.resetPlayer(keys.at(-1)!);
        this.walk=undefined;done();
      },
    });
  }
  private setPlayer(x:number,y:number) {this.player.setPosition(x,y-1).setDepth(1101+y);}
  resetPlayer(id:string) {
    const p=this.positions.get(id);
    if (p) {this.setPlayer(p.x,p.y);this.player.setTexture(this.gardenerTexture('standing'));}
  }
  act(id:string,action:string) {
    const tile=this.tiles.get(id);
    const p=this.positions.get(id);
    if(!tile || !p)return;
    this.refreshTile(id,tile);
    if(reduced())return;
    const sprite=this.objects.get(id);
    if(sprite) this.scene.tweens.add({targets:sprite,scaleY:{from:.62,to:1},duration:400,ease:'Back.Out'});
    for(let i=0;i<7;i++) {
      const particle=this.scene.add.rectangle(p.x,p.y-10,2+(i%3),3,action==='water'?0xc3e8df:0xfbe0a3).setDepth(2000);
      this.scene.tweens.add({targets:particle,x:p.x+Math.cos(i)*24,y:p.y+Math.sin(i)*14-14,alpha:0,duration:420+i*30,onComplete:()=>particle.destroy()});
    }
    this.player.setTexture(this.gardenerTexture(action==='water'?'water':'plant'));
    this.scene.time.delayedCall(410,()=>{if (!this.walk)this.player.setTexture(this.gardenerTexture('standing'));});
  }

  resize(width:number,height:number) { this.camera.setSize(width,height); }
  destroy() {
    this.scene.input.off('pointerdown',this.down,this);
    this.scene.input.off('pointermove',this.pointerMove,this);
    this.scene.input.off('pointerup',this.up,this);
    this.scene.input.off('pointerupoutside',this.cancel,this);
    this.scene.input.off('wheel',this.wheel,this);
    this.scene.textures.remove(this.pathName);
    this.scene.textures.remove(this.waterName);
  }

  private tileAt(point:Point) {
    const r=Math.round(point.y/24),q=Math.round((point.x-r*24)/48);
    for(let dr=-1;dr<=1;dr++) for(let dq=-1;dq<=1;dq++) {
      const id=`${q+dq},${r+dr}`;
      const p=this.positions.get(id);
      if (!p) continue;
      const x=Math.abs(point.x-p.x);
      if (x<=24 && Math.abs(point.y-p.y)<=16-x/3) return id;
    }
    return undefined;
  }
  private nearestSide(p:Point) {
    let closest:GardenEdge|undefined,best=9;
    for(const {x1,y1,x2,y2,edge} of this.sides.values()) {
      const dx=x2-x1,dy=y2-y1;
      const u=Phaser.Math.Clamp(((p.x-x1)*dx+(p.y-y1)*dy)/(dx*dx+dy*dy),0,1);
      const d=Math.hypot(p.x-x1-dx*u,p.y-y1-dy*u);
      if(d<best){best=d;closest=edge;}
    }
    return closest;
  }
  private down(pointer:Phaser.Input.Pointer) {
    if(this.opts.blocked()||this.drag)return;
    this.camera.panEffect.reset();
    this.drag={id:pointer.id,x:pointer.x,y:pointer.y,length:0};
  }
  private pointerMove(pointer:Phaser.Input.Pointer) {
    if (!this.drag || this.opts.blocked()) return;
    const a=this.scene.input.pointer1,b=this.scene.input.pointer2;
    if(a?.isDown && b?.isDown) {
      const next={x:(a.x+b.x)/2,y:(a.y+b.y)/2,length:distance(a,b)};
      if(this.pinch?.length && next.length) {
        const current=this.camera.getWorldPoint(this.pinch.x,this.pinch.y);
        this.zoom(next.length/this.pinch.length);
        this.camera.preRender();
        const after=this.camera.getWorldPoint(next.x,next.y);
        this.camera.scrollX+=current.x-after.x;
        this.camera.scrollY+=current.y-after.y;
      }
      this.pinch=next;
      this.drag.length=99;
      return;
    }
    if(this.drag.id!==pointer.id)return;
    if(this.pinch){this.pinch=undefined;this.drag.x=pointer.x;this.drag.y=pointer.y;return;}
    const dx=pointer.x-this.drag.x,dy=pointer.y-this.drag.y;
    this.drag.x=pointer.x;this.drag.y=pointer.y;this.drag.length+=Math.hypot(dx,dy);
    if(this.drag.length<=6)return;
    this.camera.scrollX-=dx/this.camera.zoom;
    this.camera.scrollY-=dy/this.camera.zoom;
  }
  private up(pointer:Phaser.Input.Pointer) {
    if(this.drag?.id!==pointer.id)return;
    const tap=this.drag.length<=6;
    this.cancel();
    if(!tap||this.opts.blocked())return;
    const p=this.camera.getWorldPoint(pointer.x,pointer.y);
    if(this.landscaping) {
      const edge=this.nearestSide(p);
      if(edge)this.opts.onEdge(edge);
      return;
    }
    const id=this.tileAt(p);
    if(id)this.opts.onSelect(id);
  }
  private cancel(){this.drag=undefined;this.pinch=undefined;}
  private wheel(_p:Phaser.Input.Pointer,_items:Phaser.GameObjects.GameObject[],_dx:number,dy:number){
    if(dy && !this.opts.blocked())this.zoom(dy<0?1.14:1/1.14);
  }
}
