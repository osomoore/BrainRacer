import Phaser from 'phaser';
import { GARDEN } from '../../src/config/gardenConfig';
import { decoration, fillGroundHex, hash, HEX, house, landmark, plant, wiltCracks, type PlantStage } from './art';
import { paletteForRegion, themeForRegion, YARD_PALETTE } from './palette';
import { PLANT_ILLUSTRATION_FRAME, gardenAtlasKey, plantArtAxis, plantVariantForQuestion, resolvePlantArtKey } from './plantAssets';
import { drawGroundAsset, groundArtKey, groundVariant, illustrationBakeKey } from './groundAssets';
import { gardenMapArtKey, SEEDLING_ART } from './mapAssets';
import { paintShoreline, type ShoreEdge } from './shoreline';
import type { GardenEdge, GardenTile, GardenWorld, Hex } from './world';
import { regionTileIds } from './ghosting';
import { ghostAlpha, getDebugControlValue } from './debugControls';
import { applyVibrancy } from './color';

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
  isCurrent:(tile:GardenTile)=>boolean;
  onSelect:(key:string)=>void;
  onDismiss:()=>void;
  onEdge:(edge:GardenEdge)=>void;
  blocked:()=>boolean;
}
type Point={x:number;y:number};
type Direction='up'|'down'|'left'|'right';
interface Side { a:Point; b:Point; x1:number; y1:number; x2:number; y2:number; edge:GardenEdge }

const key = ({q,r}:Hex) => `${q},${r}`;
const pair = (a:string,b:string) => a<b ? `${a}|${b}` : `${b}|${a}`;
const project = ({q,r}:Hex):Point => ({x:48*q+24*r,y:24*r});
// Across each side of HEX, starting with the upper-right edge.
const HEX_NEIGHBORS = [[1,-1],[1,0],[0,1],[-1,1],[-1,0],[0,-1]] as const;
const shifts:Record<Direction,readonly [number,number][]> = {
  left:[[-48,0]],right:[[48,0]],up:[[24,-24],[-24,-24]],down:[[-24,24],[24,24]],
};
const OBJECT_DEPTH=2100;
/** Bottom-anchor fraction for 64px generated plant art, matching the map layer's sprite origin. */
const PLANT_ART_ANCHOR_Y=84/95;
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;

function stroke(ctx:CanvasRenderingContext2D,x1:number,y1:number,x2:number,y2:number) {
  ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);
}
function traceHex(ctx:CanvasRenderingContext2D,p:Point) {
  HEX.forEach(([x,y],i)=>i?ctx.lineTo(p.x+x,p.y+y):ctx.moveTo(p.x+x,p.y+y));
  ctx.closePath();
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
  private readonly paths = new Map<string,Phaser.GameObjects.Rectangle[]>();
  private readonly sparkleTexture:string;
  private readonly landmarks = new Set<string>();
  private readonly cursor:Phaser.GameObjects.Image;
  private readonly bounds:Phaser.Geom.Rectangle;
  private readonly home:string;
  private readonly waterLayers:string[]=[];
  private selected:string;
  private target:string;
  private landscaping=false;
  private drag?:{id:number;x:number;y:number;length:number};
  private pinch?:{x:number;y:number;length:number};
  private viewportTween?:Phaser.Tweens.Tween;
  private navigationVersion=0;
  private readonly yardAtlas:string;
  private readonly yardTheme:ReturnType<typeof themeForRegion>;
  private readonly regionMembership=new Map<string,string>();
  private readonly regionIds:Map<string,string[]>;
  private readonly regionOverlays:Phaser.GameObjects.Image[]=[];
  private ghosted?:string;

  constructor(private readonly scene:Phaser.Scene, world:GardenWorld, private readonly opts:GardenMapOptions) {
    this.yardTheme=themeForRegion(world.tiles.find(tile=>tile.region)?.region);
    this.yardAtlas=gardenAtlasKey(this.yardTheme);
    this.camera=scene.cameras.main;
    this.selected=this.target=opts.start;
    this.home=key(world.origin);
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
    const left=Math.min(...positions.map(p=>p.x))-48, right=Math.max(...positions.map(p=>p.x))+48;
    const top=Math.min(...positions.map(p=>p.y))-45, bottom=Math.max(...positions.map(p=>p.y))+45;
    this.bounds=new Phaser.Geom.Rectangle(left,top,right-left,bottom-top);
    this.regionIds=regionTileIds(world.tiles);
    for (const [region,ids] of this.regionIds) for (const id of ids) this.regionMembership.set(id,region);
    this.sides=new Map(world.edges.map(edge=>{
      const a=(this.positions.get(edge.a) ?? waterPositions.get(edge.a))!,b=(this.positions.get(edge.b) ?? waterPositions.get(edge.b))!;
      const shared=HEX.filter(([x,y])=>HEX.some(([xo,yo])=>a.x+x===b.x+xo && a.y+y===b.y+yo));
      const [[x,y],[u,v]]=shared;
      return [pair(edge.a,edge.b),{a,b,x1:a.x+x,y1:a.y+y,x2:a.x+u,y2:a.y+v,edge}];
    }));
    this.camera.setBackgroundColor('#477c9b');
    this.camera.setBounds(left-220,top-180,this.bounds.width+440,this.bounds.height+360);
    scene.add.tileSprite(this.bounds.centerX,this.bounds.centerY,this.bounds.width+460,this.bounds.height+380,
      gardenMapArtKey('water-sea')).setDepth(-10000);
    this.buildWater(world.waterCells ?? []);
    for (const [id,tile] of this.tiles) this.refreshGround(id,tile);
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
    this.refresh();
    this.select(opts.start);
    const startZoom=scene.scale.width<650?1.58:Math.min(2.15,scene.scale.height/470);
    this.camera.setZoom(startZoom);
    const start=this.positions.get(opts.start)!;
    this.camera.centerOn(start.x,start.y);
    scene.input.on('pointerdown',this.down,this);
    scene.input.on('pointermove',this.pointerMove,this);
    scene.input.on('pointerup',this.up,this);
    scene.input.on('pointerupoutside',this.cancel,this);
    scene.input.on('wheel',this.wheel,this);
  }

  private drawWaterLayer(type:string,depth:number,draw:(ctx:CanvasRenderingContext2D)=>void) {
    const name=`garden-${type}-${this.opts.seed}`;
    this.waterLayers.push(name);
    const texture=this.scene.textures.createCanvas(name,this.bounds.width,this.bounds.height)!;
    this.scene.add.image(this.bounds.x,this.bounds.y,name).setOrigin(0).setDepth(depth);
    const ctx=texture.getContext();
    ctx.translate(-this.bounds.x,-this.bounds.y);
    ctx.lineCap='round';
    ctx.imageSmoothingEnabled=false;
    draw(ctx);
    ctx.resetTransform();texture.refresh();
  }

  private waterPattern(ctx:CanvasRenderingContext2D,name:string) {
    return ctx.createPattern(this.scene.textures.get(gardenMapArtKey(name)).getSourceImage() as CanvasImageSource,'repeat')!;
  }

  private buildWater(waterCells:NonNullable<GardenWorld['waterCells']>) {
    const waterIds=new Set(waterCells.map(key));
    const sides=[...this.sides.values()];
    this.drawWaterLayer('shore',-9000,ctx=>{
      // Fill any one-pixel gaps between the cutout ground tiles with land color.
      ctx.fillStyle='#849760';
      ctx.beginPath();
      for (const p of this.positions.values()) traceHex(ctx,p);
      ctx.fill();
      for (const [type,art] of [['lake','water-lake'],['inlet','water-river']] as const) {
        ctx.fillStyle=this.waterPattern(ctx,art);
        ctx.beginPath();
        for (const cell of waterCells) {
          if (cell.type===type) traceHex(ctx,project(cell));
        }
        ctx.fill();
      }

      const coast:ShoreEdge[]=[], banks:ShoreEdge[]=[];
      for (const tile of this.tiles.values()) {
        const p=project(tile);
        HEX_NEIGHBORS.forEach(([dq,dr],i)=>{
          const adjacent=key({q:tile.q+dq,r:tile.r+dr});
          if (this.tiles.has(adjacent)) return;
          const [x,y]=HEX[i], [u,v]=HEX[(i+1)%HEX.length];
          const edges=waterIds.has(adjacent)?banks:coast;
          edges.push({from:{x:p.x+x,y:p.y+y+2},to:{x:p.x+u,y:p.y+v+2}});
        });
      }
      const materials={dry:this.waterPattern(ctx,'water-shore'),wet:this.waterPattern(ctx,'water-wet-sand'),
        foam:this.waterPattern(ctx,'water-foam')};
      paintShoreline(ctx,coast,materials,true);
      paintShoreline(ctx,banks,materials,false);
    });

    const rivers=sides.filter(({edge})=>(edge.water||edge.stream) && !waterIds.has(edge.a) && !waterIds.has(edge.b));
    const bridges=sides.filter(({edge})=>edge.bridge);
    if (!rivers.length && !bridges.length) return;
    this.drawWaterLayer('rivers',1000,ctx=>{
      for (const [stream,width] of [[false,17],[true,10]] as const) {
        ctx.beginPath();
        for (const s of rivers) {
          if (s.edge.stream===stream) stroke(ctx,s.x1,s.y1,s.x2,s.y2);
        }
        ctx.strokeStyle=this.waterPattern(ctx,'water-shore');ctx.lineWidth=width+4;ctx.stroke();
        ctx.strokeStyle=this.waterPattern(ctx,'water-river');ctx.lineWidth=width;ctx.stroke();
      }
      for(const s of bridges) {
        ctx.save();ctx.translate((s.a.x+s.b.x)/2,(s.a.y+s.b.y)/2);
        ctx.rotate(Math.atan2(s.b.y-s.a.y,s.b.x-s.a.x));
        ctx.fillStyle='#694e3a';ctx.fillRect(-13,-6,26,12);
        for(let i=-12;i<12;i+=4){ctx.fillStyle=i%3?'#c79c67':'#e3bc7f';ctx.fillRect(i,-5,3,10);}
        ctx.fillStyle='#f2d28e';ctx.fillRect(-13,-6,26,1);
        ctx.restore();
      }
    });
  }

  private objectTexture(tile:GardenTile) {
    if (tile.kind==='house' && key(tile)===this.home) return bake(this.scene,'garden-cottage',108,95,54,84,house);
    if (tile.kind==='decoration') {
      const type=this.opts.decoration(tile);
      const asset=type && gardenMapArtKey(type.toLowerCase());
      if (asset && this.scene.textures.exists(asset)) return asset;
      return bake(this.scene,`garden-place-${type || 'plaza'}`,108,95,54,84,ctx=>decoration(ctx,type));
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

  /** Existing feature art for the home cottage, decoration tiles, and landmarks. */
  featureIllustration(tile:GardenTile): string | undefined {
    const id=key(tile);
    if (!(tile.kind==='decoration' || tile.kind==='house' && id===this.home || this.landmarks.has(id))) return undefined;
    return this.objectTexture(tile);
  }

  private plantTexture(tile: GardenTile, illustration: boolean) {
    const appearance=this.opts.plant(tile);
    const points=tile.question?.points;
    if (!appearance || !points) return undefined;
    const detail=hash(key(tile))%28;
    const theme=tile.region ? themeForRegion(tile.region) : 'yard';
    const atlas=this.scene.textures.get(theme==='yard'?this.yardAtlas:gardenAtlasKey(theme));
    const palette=paletteForRegion(tile.region);
    const stage:PlantStage=appearance.state==='wilting' ? appearance.wiltedFrom ?? 'mature' : appearance.state;
    if (!illustration && stage==='wild') return undefined;
    const seedlingKey=gardenMapArtKey(SEEDLING_ART[points]);
    const seedling=stage==='seedling' && this.scene.textures.exists(seedlingKey) ? seedlingKey : undefined;
    // Use generated young and mature specimens when available, keeping procedural
    // drawing as a fallback and the existing wilt wash for mature art.
    const matchesGeneratedArt=(stage==='mature' || stage==='young')
      && (appearance.state===stage || (!illustration && appearance.state==='wilting' && stage==='mature'));
    const resolvedKey=matchesGeneratedArt
      ? resolvePlantArtKey(stage,'map',plantArtAxis(appearance.variety,theme==='yard'?this.yardTheme:theme),appearance.variety,
          plantVariantForQuestion(tile.question!.id),key=>atlas.has(key))
      : undefined;
    const generatedKey=seedling ?? resolvedKey;
    const generatedFrame=seedling ? this.scene.textures.getFrame(seedling) : resolvedKey ? atlas.get(resolvedKey) : undefined;
    if (illustration) {
      const artState=stage==='wild'?'wild':'cleared';
      const variant=groundVariant(this.opts.seed,key(tile));
      const assetKey=groundArtKey(theme,artState,variant);
      const useAsset=atlas.has(assetKey);
      const cache=illustrationBakeKey({
        theme,artState,variant,useAsset,points,state:appearance.state,stage,
        variety:appearance.variety,color:appearance.color,seedReady:!!appearance.seedReady,detail,
        generatedKey,
      });
      // Leave room above the tile anchor for the full plant frame and its roots.
      const x=36,y=60;
      const id=bake(this.scene,cache,72,76,0,0,ctx=>{
        if (useAsset) {
          const frame=atlas.get(assetKey);
          drawGroundAsset(ctx,frame.source.image as CanvasImageSource,x-24,y-16,frame.cutX,frame.cutY);
          if (appearance.state==='wilting') { ctx.save();ctx.translate(x,y);wiltCracks(ctx,palette,detail);ctx.restore(); }
        } else {
          ctx.save();ctx.translate(x,y);fillGroundHex(ctx,palette,stage!=='wild');
          if (appearance.state==='wilting') wiltCracks(ctx,palette,detail);
          ctx.restore();
        }
        if (stage==='wild') return;
        if (generatedFrame) {
          // Composite the same generated specimen the map shows, anchored like the map's sprite
          // origin, on top of the freshly baked ground.
          const frame=generatedFrame;
          ctx.drawImage(frame.source.image as CanvasImageSource,frame.cutX,frame.cutY,64,64,
            x-32,y-64*PLANT_ART_ANCHOR_Y,64,64);
        } else {
          ctx.save();ctx.translate(x,y);plant(ctx,points,stage,appearance.variety,appearance.color,palette,detail,{seedReady:appearance.seedReady},1.22);ctx.restore();
        }
      });
      const texture=this.scene.textures.get(id) as Phaser.Textures.CanvasTexture;
      if (!texture.has(PLANT_ILLUSTRATION_FRAME)) {
        const { width,height }=texture;
        const pixels=texture.getContext().getImageData(0,0,width,height).data;
        let left=width, right=-1, top=height, bottom=-1;
        for (let y=0;y<height;y++) {
          for (let x=0;x<width;x++) {
            if (!pixels[(y*width+x)*4+3]) continue;
            left=Math.min(left,x);
            right=Math.max(right,x);
            top=Math.min(top,y);
            bottom=Math.max(bottom,y);
          }
        }
        if (right>=left && bottom>=top) texture.add(PLANT_ILLUSTRATION_FRAME,0,left,top,right-left+1,bottom-top+1);
      }
      return id;
    }
    if (generatedKey && generatedFrame) {
      if (seedling && appearance.state!=='wilting') return seedling;
      const frame=generatedFrame;
      if (appearance.state==='wilting') {
        const wiltedKey=`${generatedKey}/wilted`;
        return bake(this.scene,wiltedKey,64,64,0,0,ctx=>{
          ctx.drawImage(frame.source.image as CanvasImageSource,frame.cutX,frame.cutY,64,64,0,0,64,64);
          ctx.globalCompositeOperation='source-atop';
          ctx.fillStyle='#bf313d88';ctx.fillRect(0,0,64,64);
          ctx.globalCompositeOperation='source-over';
        });
      }
      return bake(this.scene,generatedKey,64,64,0,0,ctx=>{
        ctx.drawImage(frame.source.image as CanvasImageSource,frame.cutX,frame.cutY,64,64,0,0,64,64);
      });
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
    const cultivated=tile.kind==='house' || tile.kind==='decoration' || (!!appearance && appearance.state!=='wild');
    const palette=tile.region ? paletteForRegion(tile.region) : YARD_PALETTE;
    const theme=tile.region ? themeForRegion(tile.region) : 'yard';
    const variant=groundVariant(this.opts.seed,id);
    const detail=variant;
    const wilting=appearance?.state==='wilting';
    const state=cultivated?'cleared':'wild';
    const assetKey=groundArtKey(theme,state,variant);
    const atlas=this.scene.textures.get(theme==='yard'?this.yardAtlas:gardenAtlasKey(theme));
    const useAsset=atlas.has(assetKey);
    const texture=bake(this.scene,`garden-ground-${theme}-${state}-v${variant}-asset${Number(useAsset)}-wilt${Number(wilting)}`,52,44,0,0,
      ctx=>{
        if (useAsset && assetKey) {
          const frame=atlas.get(assetKey);
          drawGroundAsset(ctx,frame.source.image as CanvasImageSource,2,2,frame.cutX,frame.cutY);
          if (wilting) { ctx.save();ctx.translate(26,18);wiltCracks(ctx,palette,detail);ctx.restore(); }
        } else {
          ctx.save();ctx.translate(26,18);fillGroundHex(ctx,palette,cultivated);
          if (wilting) wiltCracks(ctx,palette,detail);ctx.restore();
        }
      });
    const current=this.ground.get(id);
    if (current) { if (current.texture.key!==texture) current.setTexture(texture); }
    else this.ground.set(id,this.scene.add.image(p.x,p.y,texture).setAlpha(this.tileAlpha(id)).setOrigin(.5,18/44).setDepth(p.y).setName(`hex:${id}`));
  }

  private refreshTile(id:string,tile:GardenTile) {
    const p=this.positions.get(id)!;
    const tex=this.objectTexture(tile);
    const scale=tile.question ? GARDEN.mapPlantScale[tile.question.points] : 1;
    const current=this.objects.get(id);
    if (!tex && current) { current.destroy();this.objects.delete(id); }
    if (tex && current?.texture.key!==tex) {
      const sprite=current ?? this.scene.add.image(p.x,p.y,tex);
      if (current) {
        this.scene.tweens.killTweensOf(sprite);
        sprite.setTexture(tex);
      }
      sprite.setOrigin(.5,this.landmarks.has(id)?70/80:PLANT_ART_ANCHOR_Y)
        .setScale(scale).setAlpha(this.tileAlpha(id)).setDepth(OBJECT_DEPTH+p.y).setName(`object:${id}`);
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
      this.seedReadyMarks.set(id,this.scene.add.image(p.x+14*(scale-1),p.y+(37-64*PLANT_ART_ANCHOR_Y)*(scale-1),mark)
        .setAlpha(this.tileAlpha(id)).setOrigin(.5,PLANT_ART_ANCHOR_Y).setDepth(OBJECT_DEPTH+p.y+1));
    } else if (!hasSeedMark && seedMark) {
      seedMark.destroy();this.seedReadyMarks.delete(id);
    }
    const sparkle=this.sparkles.get(id);
    if (!this.opts.isCurrent(tile)) { if (sparkle) this.removeSparkle(id,sparkle); return; }
    if (sparkle) return;
    this.sparkles.set(id,this.addSparkle(id,p));
  }

  private tileAlpha(id:string) {
    return this.ghosted && this.regionMembership.get(id)===this.ghosted ? ghostAlpha() : 1;
  }

  /** Apply the current debug alpha immediately to the visible ghost, bypassing its transition. */
  reapplyGhostAlpha() {
    if (!this.ghosted) return;
    for (const id of this.regionIds.get(this.ghosted) ?? []) {
      for (const sprite of [this.ground.get(id),this.objects.get(id),this.seedReadyMarks.get(id)]) {
        if (!sprite) continue;
        this.scene.tweens.killTweensOf(sprite);
        sprite.setAlpha(this.tileAlpha(id));
      }
      for (const sprite of this.sparkles.get(id) ?? []) this.restartSparkle(id,sprite);
    }
  }

  private regionOutlineTexture(style:'10'|'20'|'30'|'plaza'|'land') {
    const {color,width,scale}=GARDEN.regionGhosting.outlines[style];
    const vibrancy=getDebugControlValue('outlineVibrancy');
    const adjusted=applyVibrancy(color,vibrancy);
    return bake(this.scene,`garden-region-outline-${style}-${vibrancy}`,56,40,28,20,ctx=>{
      ctx.lineJoin='round';ctx.lineWidth=width;ctx.strokeStyle=adjusted;
      HEX.forEach(([x,y],i)=>i?ctx.lineTo(x*scale,y*scale):ctx.moveTo(x*scale,y*scale));
      ctx.closePath();ctx.stroke();
    });
  }

  reapplyOutlineVibrancy() {
    if (!this.ghosted) return;
    const ids=this.regionIds.get(this.ghosted) ?? [];
    ids.forEach((id,index)=>{
      const tile=this.tiles.get(id)!;
      const style=tile.kind==='decoration'?'plaza':tile.kind==='land'?'land':String(tile.question?.points ?? 20) as '10'|'20'|'30';
      this.regionOverlays[index]?.setTexture(this.regionOutlineTexture(style));
    });
  }

  /** Ghost or restore one region. Unregioned tiles and neighboring regions stay fully visible. */
  ghost(region?:string) {
    const next=region && this.regionIds.has(region) ? region : undefined;
    if (next===this.ghosted) return;
    // Only the outgoing and incoming regions change alpha: fading every sprite on the board
    // would tween thousands of objects on a tap.
    const affected=new Set([...this.regionIds.get(this.ghosted ?? '') ?? [],...this.regionIds.get(next ?? '') ?? []]);
    this.ghosted=next;
    for (const id of affected) {
      const ground=this.ground.get(id); if (ground) this.fadeTileSprite(id,ground);
      const object=this.objects.get(id); if (object) this.fadeTileSprite(id,object);
      const mark=this.seedReadyMarks.get(id); if (mark) this.fadeTileSprite(id,mark);
      for (const sprite of this.sparkles.get(id) ?? []) this.restartSparkle(id,sprite);
    }
    for (const overlay of this.regionOverlays) { this.scene.tweens.killTweensOf(overlay);overlay.destroy(); }
    this.regionOverlays.length=0;
    if (next) {
      for (const id of this.regionIds.get(next) ?? []) {
        const tile=this.tiles.get(id)!,p=this.positions.get(id)!;
        const style=tile.kind==='decoration'?'plaza':tile.kind==='land'?'land':String(tile.question?.points ?? 20) as '10'|'20'|'30';
        const overlay=this.scene.add.image(p.x,p.y,this.regionOutlineTexture(style)).setDepth(
          OBJECT_DEPTH+this.bounds.bottom+GARDEN.regionGhosting.overlayDepthOffset,
        ).setAlpha(0).setName(`region-ghost:${next}:${id}`);
        this.regionOverlays.push(overlay);
        if (reduced()) overlay.setAlpha(GARDEN.regionGhosting.overlayAlpha);
        else this.scene.tweens.add({targets:overlay,alpha:GARDEN.regionGhosting.overlayAlpha,duration:GARDEN.regionGhosting.fadeMs});
      }
    }
  }
  focusRegion(region:string,zoom?:number) {
    const points=(this.regionIds.get(region) ?? []).map(id=>this.positions.get(id)!).filter(Boolean);
    if (!points.length) return;
    const x=points.reduce((sum,p)=>sum+p.x,0)/points.length,y=points.reduce((sum,p)=>sum+p.y,0)/points.length;
    this.navigationVersion++;
    this.camera.stopFollow();
    this.camera.panEffect.reset();
    if (zoom!==undefined) this.camera.setZoom(Phaser.Math.Clamp(zoom,.18,3.3));
    if (reduced()) { this.camera.panEffect.reset();this.camera.centerOn(x,y); }
    else this.camera.pan(x,y,260,'Sine.easeOut',true);
  }
  /** Center on the question tile identified by its hex key and zoom for close inspection. */
  focusQuestion(id:string,zoom=1.6) {
    if (!this.tiles.get(id)?.question) return false;
    this.camera.setZoom(Phaser.Math.Clamp(zoom,.18,3.3));
    this.focus(id);
    return true;
  }
  ghostedRegion() { return this.ghosted; }
  regionOf(id:string) { return this.regionMembership.get(id); }

  private fadeTileSprite(id:string,sprite:Phaser.GameObjects.Image) {
    this.scene.tweens.killTweensOf(sprite);
    const target=this.tileAlpha(id);
    if (reduced()) sprite.setAlpha(target);
    else this.scene.tweens.add({targets:sprite,alpha:target,duration:GARDEN.regionGhosting.fadeMs});
  }

  private restartSparkle(id:string,sprite:Phaser.GameObjects.Image) {
    this.scene.tweens.killTweensOf(sprite);
    const factor=this.tileAlpha(id);
    if (reduced()) { sprite.setAlpha((GARDEN.sparkleMinAlpha+GARDEN.sparkleMaxAlpha)/2*factor); return; }
    const low=GARDEN.sparkleMinAlpha*factor,high=GARDEN.sparkleMaxAlpha*factor;
    sprite.setAlpha(low);
    this.scene.tweens.add({targets:sprite,alpha:{from:low,to:high},
      duration:Phaser.Math.Between(GARDEN.sparkleMinDurationMs,GARDEN.sparkleMaxDurationMs),
      delay:Math.random()*GARDEN.sparkleMaxDurationMs,yoyo:true,repeat:-1,ease:'Sine.easeInOut'});
  }

  /**
   * Sparkle-edge highlight for a question tile open this week: six twinkling glints sit on the
   * hex's border corners (the same HEX outline used by the aim cursor), each fading in and out on
   * its own cycle so the border reads as shimmering rather than a static shape. Every sparkle is a
   * single baked texture with its alpha/scale tweened - no live Graphics redraw per frame.
   */
  private addSparkle(id:string,p:Point) {
    return HEX.map(([dx,dy],i)=>{
      const img=this.scene.add.image(p.x+dx,p.y+dy,this.sparkleTexture)
        .setScale(GARDEN.sparkleScale).setDepth(OBJECT_DEPTH+p.y+.5).setName(`sparkle:${id}:${i}`);
      this.restartSparkle(id,img);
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
    this.navigationVersion++;
    this.camera.stopFollow();
    this.camera.panEffect.reset();
    if (reduced()) this.camera.centerOn(p.x,p.y);
    else this.camera.pan(p.x,p.y,260,'Sine.easeOut',true);
  }
  zoom(factor:number) { this.navigationVersion++;this.camera.setZoom(Phaser.Math.Clamp(this.camera.zoom*factor,.18,3.3)); }
  overview() {
    this.camera.panEffect.reset();
    this.camera.setZoom(Math.min(this.camera.width/this.bounds.width,this.camera.height/this.bounds.height)*.93);
    this.camera.centerOn(this.bounds.centerX,this.bounds.centerY);
  }
  editPaths(on:boolean) {this.landscaping=on;this.cursor.setTint(on?0xffc982:0xffffff);}

  setPath(id:string,placed:boolean) {
    const existing=this.paths.get(id);
    if (existing) {
      if (!placed) { existing.forEach(piece=>piece.destroy());this.paths.delete(id); }
      return;
    }
    const side=this.sides.get(id);
    if (!placed || !side || side.edge.water || side.edge.stream) return;
    const {x1,y1,x2,y2}=side;
    const x=(x1+x2)/2,y=(y1+y2)/2;
    const length=Math.hypot(x2-x1,y2-y1)+3;
    const rotation=Math.atan2(y2-y1,x2-x1);
    const border=this.scene.add.rectangle(x,y,length,8,0x947d58).setRotation(rotation).setDepth(1001);
    const dirt=this.scene.add.rectangle(x,y-1,length,5,0xdbbf8a).setRotation(rotation).setDepth(1002);
    dirt.setName(`path:${id}`);
    this.paths.set(id,[border,dirt]);
  }

  act(id:string,action:string) {
    const tile=this.tiles.get(id),p=this.positions.get(id);
    if(!tile || !p)return;
    this.refreshTile(id,tile);
    if(reduced())return;
    const sprite=this.objects.get(id);
    if(sprite && tile.question) {
      const scale=GARDEN.mapPlantScale[tile.question.points];
      this.scene.tweens.killTweensOf(sprite);
      if (action==='water') this.scene.tweens.add({targets:sprite,scaleX:{from:scale,to:scale*1.06},
        scaleY:{from:scale,to:scale*1.06},yoyo:true,duration:210,ease:'Sine.Out'});
      else this.scene.tweens.add({targets:sprite,scaleY:{from:.62*scale,to:scale},duration:400,ease:'Back.Out'});
    }
    for(let i=0;i<7;i++) {
      const particle=this.scene.add.rectangle(p.x,p.y-10,2+(i%3),3,action==='water'?0xc3e8df:0xfbe0a3).setDepth(4000);
      this.scene.tweens.add({targets:particle,x:p.x+Math.cos(i)*24,y:p.y+Math.sin(i)*14-14,alpha:0,
        duration:420+i*30,onComplete:()=>particle.destroy()});
    }
  }

  /** Set the map viewport without shifting the world. */
  setViewport(x:number,y:number,width:number,height:number) {
    const from={x:this.camera.x,y:this.camera.y,width:this.camera.width,height:this.camera.height};
    if (!this.viewportTween && from.x===x && from.y===y && from.width===width && from.height===height) return;
    const baseScroll={x:this.camera.scrollX,y:this.camera.scrollY};
    const version=this.navigationVersion;
    if (width>from.width) this.camera.panEffect.reset();
    this.viewportTween?.stop();
    this.viewportTween=undefined;
    const apply=(t:number)=>{
      const nextX=Phaser.Math.Linear(from.x,x,t),nextY=Phaser.Math.Linear(from.y,y,t);
      const nextWidth=Phaser.Math.Linear(from.width,width,t),nextHeight=Phaser.Math.Linear(from.height,height,t);
      this.camera.setViewport(nextX,nextY,nextWidth,nextHeight);
      if (version===this.navigationVersion) {
        // Phaser zooms around the viewport center. Compensate for a changed center to keep the map still.
        this.camera.scrollX=baseScroll.x+(from.width-nextWidth)/2*(1-1/this.camera.zoomX);
        this.camera.scrollY=baseScroll.y+(from.height-nextHeight)/2*(1-1/this.camera.zoomY);
      }
    };
    if (reduced()) {
      apply(1);
      return;
    }
    this.viewportTween=this.scene.tweens.addCounter({
      from:0,to:1,duration:180,ease:'Sine.easeOut',
      onUpdate:tween=>apply(tween.getValue() ?? 1),
      onComplete:()=>{apply(1);this.viewportTween=undefined;},
    });
  }
  /** Convenience for scenes whose map viewport begins at the canvas origin. */
  resize(width:number,height:number) { this.setViewport(0,0,width,height); }
  destroy() {
    this.scene.input.off('pointerdown',this.down,this);
    this.scene.input.off('pointermove',this.pointerMove,this);
    this.scene.input.off('pointerup',this.up,this);
    this.scene.input.off('pointerupoutside',this.cancel,this);
    this.scene.input.off('wheel',this.wheel,this);
    for (const overlay of this.regionOverlays) overlay.destroy();
    this.regionOverlays.length=0;
    for (const mark of this.seedReadyMarks.values()) mark.destroy();
    this.seedReadyMarks.clear();
    for (const [id,sparkle] of this.sparkles) this.removeSparkle(id,sparkle);
    for (const name of this.waterLayers) this.scene.textures.remove(name);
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
  private featureAt(point:Point) {
    let selected:string|undefined;
    let depth=-Infinity;
    for (const [id,sprite] of this.objects) {
      const tile=this.tiles.get(id);
      if (!tile || !(tile.kind==='decoration' || tile.kind==='house' && id===this.home || this.landmarks.has(id))) continue;
      const sx=sprite.scaleX,sy=sprite.scaleY;
      if (!sx || !sy) continue;
      const x=(point.x-(sprite.x-sprite.displayOriginX*sx))/sx;
      const y=(point.y-(sprite.y-sprite.displayOriginY*sy))/sy;
      if (x<0 || y<0 || x>=sprite.frame.width || y>=sprite.frame.height) continue;
      const alpha=this.scene.textures.getPixelAlpha(Math.floor(x),Math.floor(y),sprite.texture.key,sprite.frame.name);
      if (alpha>24 && sprite.depth>depth) { selected=id;depth=sprite.depth; }
    }
    return selected;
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
    if(this.opts.blocked()||!this.insideViewport(pointer.x,pointer.y))return;
    if(this.drag) {
      const a=this.scene.input.pointer1,b=this.scene.input.pointer2;
      if(a?.isDown&&b?.isDown&&this.insideViewport(a.x,a.y)&&this.insideViewport(b.x,b.y)) {
        this.pinch={x:(a.x+b.x)/2,y:(a.y+b.y)/2,length:distance(a,b)};
        this.drag.length=99;
      }
      return;
    }
    this.camera.panEffect.reset();
    this.drag={id:pointer.id,x:pointer.x,y:pointer.y,length:0};
  }
  private pointerMove(pointer:Phaser.Input.Pointer) {
    if (!this.drag || this.opts.blocked()) return;
    const a=this.scene.input.pointer1,b=this.scene.input.pointer2;
    if(a?.isDown && b?.isDown) {
      if(!this.insideViewport(a.x,a.y)||!this.insideViewport(b.x,b.y)) {
        this.pinch=undefined;
        this.drag.length=99;
        return;
      }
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
    if(!tap||this.opts.blocked()||!this.insideViewport(pointer.x,pointer.y))return;
    const p=this.camera.getWorldPoint(pointer.x,pointer.y);
    if(this.landscaping) {
      const edge=this.nearestSide(p);
      if(edge)this.opts.onEdge(edge);
      return;
    }
    const id=this.tileAt(p);
    const feature=this.featureAt(p);
    if(feature)this.opts.onSelect(feature);
    else if(id)this.opts.onSelect(id);
    else this.opts.onDismiss();
  }
  private cancel(){this.drag=undefined;this.pinch=undefined;}
  private insideViewport(x:number,y:number) {
    return x>=this.camera.x && x<this.camera.x+this.camera.width
      && y>=this.camera.y && y<this.camera.y+this.camera.height;
  }
  private wheel(pointer:Phaser.Input.Pointer,_items:Phaser.GameObjects.GameObject[],_dx:number,dy:number){
    if(dy && !this.opts.blocked() && this.insideViewport(pointer.x,pointer.y))this.zoom(dy<0?1.14:1/1.14);
  }
}
