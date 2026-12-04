import Phaser from 'phaser';
import { GARDEN } from '../../src/config/gardenConfig';
import { decoration, fillGroundHex, gardener, hash, HEX, house, landmark, plant, wiltCracks, type PlantStage } from './art';
import { paletteForRegion, themeForRegion, THEMES, YARD_PALETTE } from './palette';
import { plantArtAxis, plantVariantForQuestion, resolvePlantArtKey } from './plantAssets';
import { drawGroundAsset, groundArtKey, groundArtUrl, groundVariant, illustrationBakeKey } from './groundAssets';
import type { GardenEdge, GardenRouteStep, GardenTile, GardenWorld, Hex } from './world';

export interface GardenMapPlant {
  state:PlantStage | 'wilting'; variety:string; color:number;
  /** Retained healthy stage while wilting, drawn in place of a separate droop shape. */
  wiltedFrom?:Exclude<PlantStage,'wild'>;
  /** A mature plant with seeds available to harvest. */
  seedReady?:boolean;
}
export interface GardenMapOptions {
  seed:number;
  start:string;
  plant:(tile:GardenTile)=>GardenMapPlant|undefined;
  decoration:(tile:GardenTile)=>string|undefined;
  isPlaza:(tile:GardenTile)=>boolean;
  isCurrent:(tile:GardenTile)=>boolean;
  onSelect:(key:string)=>void;
  onEdge:(edge:GardenEdge)=>void;
  blocked:()=>boolean;
}
type Point={x:number;y:number};
type Direction='up'|'down'|'left'|'right';
interface Side { a:Point; b:Point; x1:number; y1:number; x2:number; y2:number; edge:GardenEdge }

const key = ({q,r}:Hex) => `${q},${r}`;
const pair = (a:string,b:string) => a<b ? `${a}|${b}` : `${b}|${a}`;
const project = ({q,r}:Hex):Point => ({x:48*q+24*r,y:24*r});
const shifts:Record<Direction,readonly [number,number][]> = {
  left:[[-48,0]],right:[[48,0]],up:[[24,-24],[-24,-24]],down:[[-24,24],[24,24]],
};
const OBJECT_DEPTH=2100;
/** Bottom-anchor fraction for 64px generated plant art, matching the map layer's sprite origin. */
const PLANT_ART_ANCHOR_Y=84/95;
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
  private readonly seedReadyMarks = new Map<string,Phaser.GameObjects.Image>();
  private readonly sparkles = new Map<string,Phaser.GameObjects.Image[]>();
  private readonly sparkleTexture:string;
  private readonly landmarks = new Set<string>();
  private readonly player:Phaser.GameObjects.Image;
  private readonly cursor:Phaser.GameObjects.Image;
  private readonly water:Phaser.Textures.CanvasTexture;
  private readonly bounds:Phaser.Geom.Rectangle;
  private readonly waterName:string;
  private selected:string;
  private target:string;
  private landscaping=false;
  private drag?:{id:number;x:number;y:number;length:number};
  private pinch?:{x:number;y:number;length:number};
  private walk?:Phaser.Tweens.Tween;
  private groundLoadComplete=()=>this.refresh();

  constructor(private readonly scene:Phaser.Scene, world:GardenWorld, private readonly opts:GardenMapOptions) {
    this.camera=scene.cameras.main;
    this.selected=this.target=opts.start;
    this.tiles=new Map(world.tiles.map(tile=>[key(tile),tile]));
    this.positions=new Map(world.tiles.map(tile=>[key(tile),project(tile)]));
    const waterPositions=new Map((world.waterCells ?? []).map(cell=>[key(cell),project(cell)]));
    for (const region of new Set(world.tiles.map(tile=>tile.region))) {
      if (!region) continue;
      const clearings=world.tiles.filter(tile=>tile.region===region && tile.kind==='land');
      const selected=clearings[Math.floor(clearings.length/2)];
      if (selected) this.landmarks.add(key(selected));
      if (clearings.length>15) this.landmarks.add(key(clearings[2]));
    }
    const positions=[...this.positions.values(),...waterPositions.values()];
    const left=Math.min(...positions.map(p=>p.x))-40, right=Math.max(...positions.map(p=>p.x))+40;
    const top=Math.min(...positions.map(p=>p.y))-45, bottom=Math.max(...positions.map(p=>p.y))+45;
    this.bounds=new Phaser.Geom.Rectangle(left,top,right-left,bottom-top);
    this.sides=new Map(world.edges.map(edge=>{
      const a=(this.positions.get(edge.a) ?? waterPositions.get(edge.a))!,b=(this.positions.get(edge.b) ?? waterPositions.get(edge.b))!;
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
    this.loadGroundAssets();
    for (const [id,tile] of this.tiles) this.refreshGround(id,tile);
    this.waterName=`garden-rivers-${opts.seed}`;
    this.water=this.makeLayer(this.waterName,1000);
    this.buildWater(world.waterCells ?? []);
    const marker=bake(scene,'garden-aim',56,40,28,20,ctx=>{
      ctx.strokeStyle='#614b31';ctx.lineWidth=4;
      ctx.beginPath(); HEX.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.stroke();
      ctx.strokeStyle='#fff3aa';ctx.lineWidth=2;ctx.stroke();
    });
    this.cursor=scene.add.image(0,0,marker).setDepth(1002);
    const r=GARDEN.sparkleSize/2;
    this.sparkleTexture=bake(scene,'garden-sparkle',GARDEN.sparkleSize,GARDEN.sparkleSize,r,r,ctx=>{
      ctx.fillStyle='#fff3c4';
      ctx.beginPath();
      ctx.moveTo(0,-r);ctx.lineTo(r*.3,-r*.3);ctx.lineTo(r,0);ctx.lineTo(r*.3,r*.3);
      ctx.lineTo(0,r);ctx.lineTo(-r*.3,r*.3);ctx.lineTo(-r,0);ctx.lineTo(-r*.3,-r*.3);
      ctx.closePath();ctx.fill();
      ctx.fillStyle='#ffffff';
      ctx.beginPath();ctx.arc(0,0,r*.3,0,Math.PI*2);ctx.fill();
    });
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

  private loadGroundAssets() {
    const loader=this.scene.load;
    for (const theme of [...THEMES,'yard'] as const) for (const state of ['wild','cleared'] as const) for (let variant=1;variant<=4;variant++) {
      const id=groundArtKey(theme,state,variant);
      if (!this.scene.textures.exists(id)) loader.image(id,groundArtUrl(theme,state,variant));
    }
    if (loader.list.size || loader.isLoading()) {
      loader.once(Phaser.Loader.Events.COMPLETE,this.groundLoadComplete,this);
      if (!loader.isLoading()) loader.start();
    }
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

  private buildWater(waterCells:readonly Hex[]) {
    const waterIds=new Set(waterCells.map(key));
    const river=[...this.sides.values()].filter(({edge})=>(edge.water||edge.stream) && !(waterIds.has(edge.a)&&waterIds.has(edge.b)));
    this.drawLayer(this.water,ctx=>{
      for (const cell of waterCells) {
        const p=project(cell);
        ctx.fillStyle='#528b93';ctx.beginPath();
        HEX.forEach(([x,y],i)=>i?ctx.lineTo(p.x+x,p.y+y):ctx.moveTo(p.x+x,p.y+y));
        ctx.closePath();ctx.fill();
      }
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
    if (this.opts.isPlaza(tile)) {
      const type=this.opts.decoration(tile);
      return bake(this.scene,`garden-place-${type ?? 'plaza'}`,108,95,54,84,ctx=>decoration(ctx,type));
    }
    if (this.landmarks.has(key(tile))) {
      const detail=hash(key(tile))%8;
      return bake(this.scene,`garden-landmark-${themeForRegion(tile.region)}-${detail}`,88,80,44,70,
        ctx=>landmark(ctx,paletteForRegion(tile.region),detail));
    }
    return this.plantTexture(tile,false);
  }

  plantIllustration(tile: GardenTile) {
    return this.plantTexture(tile,true);
  }

  private plantTexture(tile: GardenTile, illustration: boolean) {
    const appearance=this.opts.plant(tile);
    const points=tile.question?.points;
    if (!appearance || !points) return undefined;
    const detail=hash(key(tile))%28;
    const theme=themeForRegion(tile.region);
    const palette=paletteForRegion(tile.region);
    const stage:PlantStage=appearance.state==='wilting' ? appearance.wiltedFrom ?? 'mature' : appearance.state;
    if (!illustration && stage==='wild') return undefined;
    // Use generated young and mature specimens when available, keeping procedural
    // drawing as a fallback and the existing wilt wash for mature art.
    const matchesGeneratedArt=(stage==='mature' || stage==='young')
      && (appearance.state===stage || (!illustration && appearance.state==='wilting' && stage==='mature'));
    const resolvedKey=matchesGeneratedArt
      ? resolvePlantArtKey(stage,'map',plantArtAxis(appearance.variety,theme),appearance.variety,
          plantVariantForQuestion(tile.question!.id),key=>this.scene.textures.exists(key))
      : undefined;
    if (illustration) {
      const artState=stage==='wild'?'wild':'cleared';
      const variant=groundVariant(this.opts.seed,key(tile));
      const assetKey=groundArtKey(theme,artState,variant);
      const useAsset=this.scene.textures.exists(assetKey);
      const cache=illustrationBakeKey({
        theme,artState,variant,useAsset,points,state:appearance.state,stage,
        variety:appearance.variety,color:appearance.color,seedReady:!!appearance.seedReady,detail,
        generatedKey:resolvedKey,
      });
      return bake(this.scene,cache,60,64,0,0,ctx=>{
        if (useAsset) {
          drawGroundAsset(ctx,this.scene.textures.get(assetKey).getSourceImage() as CanvasImageSource,6,25);
          if (appearance.state==='wilting') { ctx.save();ctx.translate(30,41);wiltCracks(ctx,palette,detail);ctx.restore(); }
        } else {
          ctx.save();ctx.translate(30,41);fillGroundHex(ctx,palette,stage!=='wild');
          if (appearance.state==='wilting') wiltCracks(ctx,palette,detail);
          ctx.restore();
        }
        if (stage==='wild') return;
        if (resolvedKey) {
          // Composite the same generated specimen the map shows, anchored like the map's sprite
          // origin, on top of the freshly baked ground.
          ctx.drawImage(this.scene.textures.get(resolvedKey).getSourceImage() as CanvasImageSource,
            30-32,41-64*PLANT_ART_ANCHOR_Y,64,64);
        } else {
          ctx.save();ctx.translate(30,41);plant(ctx,points,stage,appearance.variety,appearance.color,palette,detail,{seedReady:appearance.seedReady},1.22);ctx.restore();
        }
      });
    }
    if (resolvedKey) {
      if (appearance.state==='wilting') {
        const wiltedKey=`${resolvedKey}/wilted`;
        return bake(this.scene,wiltedKey,64,64,0,0,ctx=>{
          ctx.drawImage(this.scene.textures.get(resolvedKey).getSourceImage() as CanvasImageSource,0,0,64,64);
          ctx.globalCompositeOperation='source-atop';
          ctx.fillStyle='#bf313d88';ctx.fillRect(0,0,64,64);
          ctx.globalCompositeOperation='source-over';
        });
      }
      return resolvedKey;
    }
    const style=appearance.state==='wild' ? `wild-${theme}-${detail}`
      : `${points}-${appearance.state}-${stage}-${appearance.variety}-${appearance.color}-${theme}-${appearance.seedReady?1:0}`;
    const name=`garden-${illustration?'illustration':'growth'}-${style}`;
    return bake(this.scene,name,illustration?60:108,illustration?64:95,illustration?30:54,illustration?41:84,ctx=>{
      if (!illustration || stage!=='wild') {
        plant(ctx,points,stage,appearance.variety,appearance.color,palette,detail,{seedReady:appearance.seedReady},1.22);
      }
    });
  }

  private refreshGround(id:string,tile:GardenTile) {
    const p=this.positions.get(id)!;
    const isQuestion=tile.kind==='question';
    const appearance=isQuestion ? this.opts.plant(tile) : undefined;
    const cultivated=tile.kind==='house' || this.opts.isPlaza(tile) || (!!appearance && appearance.state!=='wild');
    const palette=tile.region ? paletteForRegion(tile.region) : YARD_PALETTE;
    const theme=tile.region ? themeForRegion(tile.region) : 'yard';
    const variant=groundVariant(this.opts.seed,id);
    const detail=variant;
    const wilting=appearance?.state==='wilting';
    const state=cultivated?'cleared':'wild';
    const assetKey=groundArtKey(theme,state,variant);
    const useAsset=this.scene.textures.exists(assetKey);
    const texture=bake(this.scene,`garden-ground-${theme}-${state}-v${variant}-asset${Number(useAsset)}-wilt${Number(wilting)}`,52,44,0,0,
      ctx=>{
        if (useAsset && assetKey) {
          drawGroundAsset(ctx,this.scene.textures.get(assetKey).getSourceImage() as CanvasImageSource);
          if (wilting) { ctx.save();ctx.translate(26,18);wiltCracks(ctx,palette,detail);ctx.restore(); }
        } else {
          ctx.save();ctx.translate(26,18);fillGroundHex(ctx,palette,cultivated);
          if (wilting) wiltCracks(ctx,palette,detail);ctx.restore();
        }
      });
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
      const isMatureArt=tex.startsWith('garden/plant/mature/map/');
      const sprite=current ?? this.scene.add.image(p.x,p.y,tex);
      if (current) sprite.setTexture(tex);
      sprite.setOrigin(.5,isMatureArt?84/95:this.landmarks.has(id)?70/80:84/95)
        .setDepth(OBJECT_DEPTH+p.y);
      if (!current) this.objects.set(id,sprite);
    }
    const appearance=tile.kind==='question'?this.opts.plant(tile):undefined;
    const hasSeedMark=tex?.startsWith('garden/plant/mature/map/') && appearance?.seedReady;
    const seedMark=this.seedReadyMarks.get(id);
    if (hasSeedMark && !seedMark) {
      const mark=bake(this.scene,'garden-plant-seed-ready',64,64,0,0,ctx=>{
        ctx.translate(46,37);
        ctx.fillStyle='#7a5a2e';ctx.beginPath();ctx.moveTo(-6,1);ctx.lineTo(0,-5);ctx.lineTo(6,1);ctx.lineTo(0,4);ctx.closePath();ctx.fill();
        ctx.fillStyle='#f6d87a';ctx.beginPath();ctx.moveTo(-3,1);ctx.lineTo(0,-2);ctx.lineTo(3,1);ctx.lineTo(0,2);ctx.closePath();ctx.fill();
        ctx.fillStyle='#fff3c4';ctx.fillRect(-1,-1,2,2);
      });
      this.seedReadyMarks.set(id,this.scene.add.image(p.x,p.y,mark).setOrigin(.5,84/95).setDepth(OBJECT_DEPTH+p.y+1));
    } else if (!hasSeedMark && seedMark) {
      seedMark.destroy();this.seedReadyMarks.delete(id);
    }
    const sparkle=this.sparkles.get(id);
    if (!this.opts.isCurrent(tile)) { if (sparkle) this.removeSparkle(id,sparkle); return; }
    if (sparkle) return;
    this.sparkles.set(id,this.addSparkle(id,p));
  }

  /**
   * Sparkle-edge highlight for a question tile open this week: six twinkling glints sit on the
   * hex's border corners (the same HEX outline used by the aim cursor), each fading in and out on
   * its own cycle so the border reads as shimmering rather than a static shape. Every sparkle is a
   * single baked texture with its alpha/scale tweened — no live Graphics redraw per frame.
   */
  private addSparkle(id:string,p:Point) {
    const still=reduced();
    return HEX.map(([dx,dy],i)=>{
      const img=this.scene.add.image(p.x+dx,p.y+dy,this.sparkleTexture)
        .setScale(GARDEN.sparkleScale).setDepth(OBJECT_DEPTH+p.y+.5).setName(`sparkle:${id}:${i}`);
      if (still) { img.setAlpha((GARDEN.sparkleMinAlpha+GARDEN.sparkleMaxAlpha)/2); return img; }
      img.setAlpha(GARDEN.sparkleMinAlpha);
      this.scene.tweens.add({
        targets:img,alpha:{from:GARDEN.sparkleMinAlpha,to:GARDEN.sparkleMaxAlpha},
        duration:Phaser.Math.Between(GARDEN.sparkleMinDurationMs,GARDEN.sparkleMaxDurationMs),
        delay:Math.random()*GARDEN.sparkleMaxDurationMs,
        yoyo:true,repeat:-1,ease:'Sine.easeInOut',
      });
      return img;
    });
  }
  private removeSparkle(id:string,sparkle:Phaser.GameObjects.Image[]) {
    for (const img of sparkle) { this.scene.tweens.killTweensOf(img);img.destroy(); }
    this.sparkles.delete(id);
  }

  refresh() {
    for(const [id,tile] of this.tiles){this.refreshGround(id,tile);this.refreshTile(id,tile);}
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



  move(route: readonly GardenRouteStep[],done:()=>void) {
    const end=route.at(-1);
    if (!end) { done(); return; }
    this.walk?.stop();
    if (route.length<=1 || reduced()) {
      this.resetPlayer(key(end));
      this.focus(key(end));
      done();
      return;
    }
    const points=route.map(project);
    const segments:{from:Point;to:Point;via?:Point;start:number;duration:number}[]=[];
    let elapsed=0;
    let from=points[0];
    const append=(to:Point,via?:Point)=>{
      const length=via ? (distance(from,via)+distance(via,to))*.88 : distance(from,to);
      if (!length) return;
      const duration=length/GARDEN.walkPixelsPerSec*1000;
      segments.push({from,to,via,start:elapsed,duration});
      elapsed+=duration;
      from=to;
    };
    const trim=(center:Point,neighbor:Point)=>{
      const length=distance(center,neighbor);
      if (!length) return center;
      const fraction=Math.min(.25,GARDEN.walkTurnRadius/length);
      return {x:Phaser.Math.Linear(center.x,neighbor.x,fraction),y:Phaser.Math.Linear(center.y,neighbor.y,fraction)};
    };
    for (let i=1;i<route.length;i++) {
      const step=route[i], next=route[i+1];
      const point=points[i];
      if (!next || step.bridge || next.bridge) {
        append(point);
        continue;
      }
      // Cross the bridge deck in a straight line. Round the remaining turns.
      append(trim(point,points[i-1]));
      append(trim(point,points[i+1]),point);
    }
    if (!segments.length) { done(); return; }
    this.camera.panEffect.reset();
    this.camera.startFollow(this.player,true,.10,.10);
    let segmentIndex=0;
    this.walk=this.scene.tweens.addCounter({from:0,to:elapsed,duration:elapsed,ease:'Linear',
      onUpdate:tween=>{
        const moment=tween.getValue() ?? 0;
        while (segmentIndex<segments.length-1 && moment>=segments[segmentIndex].start+segments[segmentIndex].duration) segmentIndex++;
        const segment=segments[segmentIndex];
        const t=Phaser.Math.Clamp((moment-segment.start)/segment.duration,0,1);
        const x=segment.via
          ? Phaser.Math.Interpolation.QuadraticBezier(t,segment.from.x,segment.via.x,segment.to.x)
          : Phaser.Math.Linear(segment.from.x,segment.to.x,t);
        const y=segment.via
          ? Phaser.Math.Interpolation.QuadraticBezier(t,segment.from.y,segment.via.y,segment.to.y)
          : Phaser.Math.Linear(segment.from.y,segment.to.y,t);
        if (Math.abs(x-this.player.x)>.15) this.player.setFlipX(x<this.player.x);
        this.setPlayer(x,y);
        this.player.setTexture(this.gardenerTexture(Math.floor(moment/143)%2?'walk':'standing'));
      },
      onComplete:()=>{
        this.camera.stopFollow();
        this.resetPlayer(key(end));
        this.walk=undefined;
        done();
      },
    });
  }
  private setPlayer(x:number,y:number) {this.player.setPosition(x,y-1).setDepth(OBJECT_DEPTH+1+y);}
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
      const particle=this.scene.add.rectangle(p.x,p.y-10,2+(i%3),3,action==='water'?0xc3e8df:0xfbe0a3).setDepth(4000);
      this.scene.tweens.add({targets:particle,x:p.x+Math.cos(i)*24,y:p.y+Math.sin(i)*14-14,alpha:0,duration:420+i*30,onComplete:()=>particle.destroy()});
    }
    this.player.setTexture(this.gardenerTexture(action==='water'?'water':'plant'));
    this.scene.time.delayedCall(410,()=>{if (!this.walk)this.player.setTexture(this.gardenerTexture('standing'));});
  }

  resize(width:number,height:number) { this.camera.setSize(width,height); }
  destroy() {
    this.scene.load.off(Phaser.Loader.Events.COMPLETE,this.groundLoadComplete,this);
    this.scene.input.off('pointerdown',this.down,this);
    this.scene.input.off('pointermove',this.pointerMove,this);
    this.scene.input.off('pointerup',this.up,this);
    this.scene.input.off('pointerupoutside',this.cancel,this);
    this.scene.input.off('wheel',this.wheel,this);
    for (const mark of this.seedReadyMarks.values()) mark.destroy();
    this.seedReadyMarks.clear();
    for (const [id,sparkle] of this.sparkles) this.removeSparkle(id,sparkle);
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
