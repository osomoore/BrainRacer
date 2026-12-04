import type { Palette } from './palette';
import { paletteForTheme } from './palette';

type Paint = CanvasRenderingContext2D;

export const HEX = [[0,-16],[24,-8],[24,8],[0,16],[-24,8],[-24,-8]] as const;

function polygon(ctx: Paint, color: string, xy: readonly (readonly [number, number])[]) {
  ctx.fillStyle = color;
  ctx.beginPath();
  xy.forEach(([x,y], i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
  ctx.closePath();
  ctx.fill();
}
function box(ctx: Paint, color: string, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}
export function hash(text: string): number {
  let n = 2166136261;
  for (let i = 0; i < text.length; i++) n = Math.imul(n ^ text.charCodeAt(i), 16777619);
  return n >>> 0;
}

/** A small, theme-specific clump of natural terrain (grass, reeds, rock, scrub...). */
function terrainFeature(ctx: Paint, palette: Palette, detail: number) {
  const [a,b,c] = palette.wildAccents;
  const spread = detail % 5;
  switch (palette.feature) {
    case 'reed':
      box(ctx,palette.foliage,-9+spread,-9,2,9);
      box(ctx,palette.foliage,-5+spread,-11,2,11);
      box(ctx,a,-9+spread,-10,2,2);
      box(ctx,b,6,0,9,3);
      if (detail % 4 === 0) box(ctx,c,2,6,5,2);
      break;
    case 'rock':
      box(ctx,b,-9+spread,0,7,5);
      box(ctx,a,-8+spread,-1,5,3);
      box(ctx,c,5,3,6,3);
      if (detail % 6 === 0) box(ctx,palette.wildShade,8,0,4,3);
      break;
    case 'shrub':
      box(ctx,palette.foliage,-10+spread,-5,7,6);
      box(ctx,palette.foliageLight,-9+spread,-6,5,3);
      box(ctx,a,4,1,4,1);
      if (detail % 5 === 0) box(ctx,b,6,-3,3,3);
      break;
    case 'cactus':
      box(ctx,palette.foliage,-6+spread,-9,3,9);
      box(ctx,palette.foliageLight,-6+spread,-9,3,2);
      box(ctx,a,4,2,6,2);
      if (detail % 7 === 0) box(ctx,b,-9,3,3,2);
      break;
    default: // tuft
      box(ctx,palette.foliage,-7+spread,-2,3,3);
      box(ctx,palette.foliageLight,-5+spread,-4,2,3);
      box(ctx,a,5,1,4,1);
      box(ctx,palette.foliage,7,-1,2,3);
      if (detail % 7 === 0) box(ctx,b,-6+spread,-5,2,2);
      else if (detail % 11 === 0) { box(ctx,palette.foliage,9,5,5,3); box(ctx,c,10,4,4,2); }
      else if (detail % 9 === 0) { box(ctx,palette.wildShade,-12,3,3,2); box(ctx,palette.foliage,-12,1,2,2); box(ctx,c,-13,0,3,2); }
  }
}

/** Solid palette fallback used only while authored ground art is unavailable. */
export function fillGroundHex(ctx: Paint, palette: Palette, cultivated: boolean) {
  ctx.fillStyle=cultivated?palette.soil:palette.wild;
  for(let row=0;row<32;row++) {
    const inset=Math.max(0,Math.ceil((Math.abs(row+0.5-16)-8)*3));
    ctx.fillRect(-24+inset,-16+row,48-inset*2,1);
  }
}

/** Compatibility wrapper for small title illustrations; map ground uses authored assets. */
export function ground(ctx: Paint, detail: number, palette: Palette, cultivated: boolean, _border: boolean, wilting = false) {
  fillGroundHex(ctx,palette,cultivated);
  if(wilting) wiltCracks(ctx,palette,detail);
}

/** Dry soil cracks mark wilted plots without tinting or alpha compositing the ground. */
export function wiltCracks(ctx: Paint, palette: Palette, detail: number) {
  const x = detail % 5 - 2;
  for (const [dx,dy] of [[-7,2],[-5,4],[-3,6],[-3,4],[-1,4],[5,0],[3,2],[3,4]] as const) {
    ctx.fillStyle=palette.soilLight;
    ctx.fillRect(x+dx,dy,2,2);
  }
}

/** A larger, theme-specific natural landmark for occasional empty land tiles. */
export function landmark(ctx: Paint, palette: Palette, detail: number) {
  const [a,b,c] = palette.wildAccents;
  const shift = detail % 3 - 1;
  shadow(ctx,14);
  switch (palette.feature) {
    case 'reed':
      box(ctx,palette.foliage,-10+shift,-5,3,10);
      box(ctx,palette.foliageLight,-9+shift,-19,2,14);
      box(ctx,a,-10+shift,-21,4,3);
      box(ctx,palette.foliage,-3,-3,3,8);
      box(ctx,palette.foliageLight,-2,-16,2,13);
      box(ctx,b,-3,-18,4,3);
      box(ctx,palette.foliage,5,-4,3,9);
      box(ctx,palette.foliageLight,6,-14,2,10);
      box(ctx,c,5,-16,4,3);
      polygon(ctx,palette.wildShade,[[-14,4],[-7,1],[1,4],[9,1],[15,4],[7,7],[-8,7]]);
      break;
    case 'rock':
      polygon(ctx,palette.wildShade,[[-16,4],[-14,-5],[-8,-10],[-1,-8],[4,-15],[11,-12],[16,-3],[14,5],[0,8]]);
      polygon(ctx,a,[[-12,-4],[-8,-9],[-2,-7],[2,-12],[7,-10],[1,-4],[-3,0]]);
      polygon(ctx,b,[[2,-3],[8,-9],[12,-5],[13,0],[5,3]]);
      box(ctx,c,-10,1,5,2);
      break;
    case 'shrub':
      polygon(ctx,palette.wildShade,[[-15,5],[-14,-3],[-9,-5],[-7,-12],[-1,-13],[2,-9],[8,-11],[13,-6],[15,2],[9,7],[-10,7]]);
      polygon(ctx,palette.foliageLight,[[-11,-4],[-8,-10],[-3,-11],[0,-6],[-2,-2],[-8,-1]]);
      polygon(ctx,palette.foliage,[[-3,-4],[1,-10],[7,-9],[11,-5],[8,-1],[1,0]]);
      box(ctx,a,-5,-5,3,2);
      box(ctx,b,5,-4,3,2);
      if (detail % 2 === 0) box(ctx,c,0,1,3,2);
      break;
    case 'cactus':
      box(ctx,palette.wildShade,-3,1,9,4);
      box(ctx,palette.foliage,-2,-18,5,20);
      box(ctx,palette.foliageLight,-2,-18,2,4);
      box(ctx,palette.foliage,3,-10,8,3);
      box(ctx,palette.foliage,8,-15,3,8);
      box(ctx,palette.foliage,-8,-9,7,3);
      box(ctx,palette.foliage,-8,-14,3,8);
      box(ctx,a,-1,-21,3,3);
      box(ctx,b,10,-12,2,2);
      break;
    default: // A small flowering tuft for meadow and hill country.
      polygon(ctx,palette.wildShade,[[-14,4],[-7,1],[0,4],[8,1],[14,4],[7,7],[-7,7]]);
      box(ctx,palette.foliage,-8,-7,2,10);
      box(ctx,palette.foliageLight,-9,-11,4,4);
      box(ctx,palette.foliage,-1,-10,2,13);
      box(ctx,palette.foliageLight,-2,-15,4,5);
      box(ctx,palette.foliage,6,-7,2,10);
      box(ctx,palette.foliageLight,5,-12,4,5);
      box(ctx,a,-10,-13,5,4);
      box(ctx,b,-3,-18,5,4);
      box(ctx,c,4,-15,5,4);
      box(ctx,palette.soilLight,-8,-12,2,2);
      box(ctx,palette.soilLight,-1,-17,2,2);
      box(ctx,palette.soilLight,6,-14,2,2);
  }
}

export function shadow(ctx: Paint, width: number) {
  polygon(ctx,'#30492c46',[[-width,1],[-width+3,-3],[width-3,-3],[width,0],[width-2,3],[-width+3,4]]);
}

export type PlantStage = 'wild' | 'seedling' | 'young' | 'mature';
export interface PlantStatus { seedReady?: boolean }

/**
 * A plant on a question hex: flowers (10 pts), bushes (20 pts) and trees (30 pts) have distinct
 * silhouettes that grow from seedling to young to mature. Wilting and seed-readiness are drawn as
 * modifiers independent of species and stage: a red ground tint and a small seed-packet glyph.
 */
export function plant(
  ctx: Paint, points: number, stage: PlantStage, variety: string, color: number,
  palette: Palette, detail: number, status: PlantStatus = {}, size = 1,
) {
  if (stage === 'wild') {
    terrainFeature(ctx, palette, detail);
    if (detail % 7 === 0) box(ctx,palette.flowers[detail % palette.flowers.length],-6+(detail%5),-5,2,2);
    return;
  }
  const v = hash(variety);
  const young = stage === 'young';
  const c = palette.foliage;
  const hi = palette.foliageLight;
  const bloom = color > 7 ? `#${color.toString(16).padStart(6,'0')}` : palette.flowers[Math.abs(color) % palette.flowers.length];
  ctx.save();
  ctx.scale(size,size);
  shadow(ctx, points === 30 && stage === 'mature' ? 15 : 9);
  let fruitTop = -18;
  if (stage === 'seedling') {
    box(ctx,'#725d43',-5,-1,10,3);
    box(ctx,c,0,-9,2,9);
    box(ctx,hi,-5,-8,5,3);
    box(ctx,bloom,2,-11,5,3);
  } else if (points === 10) {
    const stalks = young ? [[0,-12],[-5,-8]] : [[0,-15],[-6,-10],[6,-12]];
    for (const [x,y] of stalks) {
      box(ctx,c,x,y+2,2,-y);
      box(ctx,hi,x-3,y+6,4,2);
      box(ctx,bloom,x-2,y-2,6,5);
      box(ctx,bloom,x-3,y-1,8,3);
      box(ctx,palette.soilLight,x,y-1,2,2);
    }
    fruitTop = -15;
  } else if (points === 20 || young) {
    const h = young ? 5 : 1;
    if (young) ctx.scale(.82,.9);
    polygon(ctx,c,[[-12,-2],[-11,-8+h],[-7,-12+h],[-4,-12+h],[-2,-17+h],[5,-17+h],[9,-12+h],[13,-10+h],[13,-4],[9,0],[-9,0]]);
    polygon(ctx,hi,[[-9,-6],[-6,-11+h],[-2,-11+h],[0,-15+h],[5,-15+h],[9,-11+h],[9,-7],[5,-7],[3,-5],[-5,-5]]);
    for (const [x,y] of [[-7,-8],[2,-12],[8,-8],[-1,-5]]) box(ctx,bloom,x,y+h,3,3);
    fruitTop = -17+h;
  } else {
    box(ctx,'#665443',-3,-14,6,14);
    box(ctx,'#aa8053',-2,-13,2,11);
    const height = 23 + v % 8;
    polygon(ctx,c,[[-14,-13],[-13,-20],[-9,-24],[-5,-height],[5,-height],[8,-24],[13,-21],[15,-16],[12,-11],[-9,-9]]);
    polygon(ctx,hi,[[-11,-16],[-9,-22],[-5,-height+2],[5,-height+2],[10,-22],[12,-17],[7,-17],[5,-14],[-6,-13]]);
    for (const [x,y] of [[-8,-20],[0,-25],[8,-19],[-2,-17]]) box(ctx,color > 7 ? bloom : palette.fruit,x,y,3,2);
    box(ctx,hi,-5,-height+4,5,2);
    fruitTop = -height-3;
  }
  if (status.seedReady) {
    const sx=13,sy=fruitTop-2;
    polygon(ctx,'#7a5a2e',[[sx-6,sy+5],[sx,sy-1],[sx+6,sy+5],[sx,sy+8]]);
    polygon(ctx,'#f6d87a',[[sx-3,sy+5],[sx,sy+2],[sx+3,sy+5],[sx,sy+6]]);
    box(ctx,'#fff3c4',sx-1,sy+3,2,2);
  }
  ctx.restore();
}

export function house(ctx: Paint) {
  shadow(ctx,42);
  polygon(ctx,'#b3986c',[[-42,-4],[0,-19],[44,-4],[2,11]]);
  polygon(ctx,'#e5d6ac',[[-39,-34],[-5,-46],[-5,-8],[-39,3]]);
  polygon(ctx,'#b6a77c',[[-5,-46],[39,-32],[39,-3],[-5,9]]);
  polygon(ctx,'#f5deb0',[[-39,-35],[4,-23],[4,9],[-39,-2]]);
  polygon(ctx,'#cfc49a',[[4,-23],[40,-35],[40,-3],[4,9]]);
  box(ctx,'#746044',-22,-23,10,25);
  box(ctx,'#ab7853',-20,-20,7,21);
  box(ctx,'#f3c96b',-15,-11,2,2);
  box(ctx,'#5d6957',-34,-23,8,8);
  box(ctx,'#9ecac2',-33,-22,6,5);
  box(ctx,'#5d6957',18,-21,10,9);
  box(ctx,'#90b6af',19,-20,8,6);
  box(ctx,'#e4d3a6',22,-20,1,7);
  polygon(ctx,'#63493d',[[-45,-35],[-15,-63],[25,-54],[45,-32],[4,-17]]);
  polygon(ctx,'#bd684a',[[-43,-38],[-15,-64],[25,-55],[3,-33]]);
  polygon(ctx,'#914c3d',[[3,-33],[25,-55],[44,-35],[4,-20]]);
  polygon(ctx,'#d8845d',[[-39,-39],[-15,-61],[8,-56],[-16,-37],[-3,-33],[-10,-30]]);
  polygon(ctx,'#e59a6a',[[-29,-49],[-15,-63],[25,-54],[23,-51]]);
  for (const [x,y] of [[-22,-52],[-9,-47],[-27,-43],[-7,-38],[5,-45],[8,-28],[24,-34]]) box(ctx,'#77433375',x,y,8,2);
  polygon(ctx,'#a27e65',[[13,-50],[13,-67],[22,-64],[22,-48]]);
  polygon(ctx,'#786555',[[22,-64],[28,-67],[28,-51],[22,-48]]);
  polygon(ctx,'#ddb494',[[12,-66],[19,-69],[29,-66],[22,-63]]);
  box(ctx,'#e6d1a1',-25,2,14,2);
  box(ctx,'#e6d1a1',-26,5,16,2);
  for (const [x,y] of [[-35,0],[31,-4],[36,-6],[11,6]]) {
    box(ctx,'#476e48',x,y-4,5,4); box(ctx,'#e9967a',x+1,y-6,3,3);
  }
}

export const DECORATIONS = ['Fountain','Bench','Gazebo','Sculpture','Birdbath','Trellis'] as const;
export function decoration(ctx: Paint, type?: string) {
  shadow(ctx,12);
  if (!type) {
    polygon(ctx,'#d2bd91',[[-13,0],[0,-5],[13,0],[0,6]]);
    polygon(ctx,'#e2d7ac',[[-9,0],[0,-3],[9,0],[0,3]]);
    return;
  }
  switch (type) {
    case 'Bench':
      box(ctx,'#605641',-10,-5,3,8); box(ctx,'#605641',8,-5,3,8);
      box(ctx,'#ba8b56',-12,-11,25,4); box(ctx,'#dbad71',-12,-5,25,3);
      break;
    case 'Gazebo':
      for (const x of [-11,0,11]) box(ctx,'#dfd2a7',x,-15,3,17);
      polygon(ctx,'#a3654f',[[-15,-15],[0,-28],[15,-15],[0,-10]]);
      polygon(ctx,'#d08860',[[-15,-15],[0,-28],[0,-11]]);
      break;
    case 'Sculpture':
      box(ctx,'#6c7772',-8,-4,16,5); box(ctx,'#aab2a0',-6,-10,12,6);
      polygon(ctx,'#e1d4b2',[[-6,-11],[-4,-17],[2,-26],[5,-25],[6,-20],[2,-11]]);
      break;
    case 'Trellis':
      for (const x of [-9,-3,3,9]) box(ctx,'#a88b62',x,-21,2,24);
      for (const y of [-21,-15,-9]) box(ctx,'#dac397',-10,y,22,2);
      for (const [x,y] of [[-8,-5],[-3,-9],[-6,-15],[2,-19],[8,-15]]) {
        box(ctx,'#577f52',x,y,6,4); box(ctx,'#e29491',x+2,y-2,3,3);
      }
      break;
    default:
      box(ctx,'#a5aaa0',-3,-7,6,10);
      polygon(ctx,'#ded6b8',[[-12,-8],[0,-12],[12,-8],[6,-3],[-6,-3]]);
      polygon(ctx,'#7db5b3',[[-8,-8],[0,-11],[8,-8],[0,-5]]);
      if (type === 'Fountain') {
        box(ctx,'#789ca0',-1,-19,2,10);
        box(ctx,'#d7eece',-4,-16,8,2);
        box(ctx,'#d7eece',-6,-13,2,2); box(ctx,'#d7eece',4,-13,2,2);
      }
  }
}

export function gardener(ctx: Paint, t: number, moving: boolean, action?: string) {
  const step = moving ? Math.floor(t / 95) % 2 : 0;
  shadow(ctx,7);
  box(ctx,'#374c51',-4,-5,3,6-step*2);
  box(ctx,'#374c51',2,-5,3,4+step*2);
  box(ctx,'#487284',-5,-11-step,11,7);
  box(ctx,'#ecb984',-4,-17-step,9,7);
  box(ctx,'#493d34',3,-15-step,2,2);
  box(ctx,'#926343',-7,-18-step,15,3);
  box(ctx,'#ecb56a',-4,-22-step,9,4);
  box(ctx,'#e0aa69',-7,-19-step,15,2);
  if (action === 'water') {
    box(ctx,'#6398ac',7,-8,6,5); box(ctx,'#8bc0ce',12,-10,3,2);
    box(ctx,'#d4eddb',15,Math.floor(t / 65) % 6 - 6,2,2);
    box(ctx,'#b3d9d2',18,Math.floor(t / 85) % 6 - 3,2,2);
  } else if (action) {
    box(ctx,'#a97a52',7,-10,2,9); box(ctx,'#d2d7bd',6,-3,4,4);
  }
}

export function gardenCover(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!;
  const left = paletteForTheme('meadow');
  const right = paletteForTheme('woodland');
  box(ctx,'#b3cdab',0,0,144,172);
  for (let r=-3;r<=3;r++) for(let q=-3;q<=3;q++) {
    if (Math.abs(q+r)>3) continue;
    const x=72+q*48+r*24,y=91+r*24;
    ctx.save();ctx.translate(x,y);
    fillGroundHex(ctx,q<0?left:right,true);
    ctx.restore();
  }
  const art: [number,number,()=>void][] = [
    [25,62,()=>plant(ctx,30,'mature','oak',4,left,1)],
    [123,73,()=>plant(ctx,30,'mature','plum',2,right,1)],
    [70,98,()=>house(ctx)],
    [22,106,()=>plant(ctx,10,'mature','rose',0,left,1)],
    [120,110,()=>plant(ctx,20,'mature','lilac',2,right,1)],
    [72,128,()=>gardener(ctx,0,false,'water')],
    [30,145,()=>plant(ctx,30,'mature','willow',3,left,1)],
    [112,148,()=>plant(ctx,10,'mature','tulip',1,right,1)],
  ];
  for(const [x,y,paint] of art){ctx.save();ctx.translate(x,y);paint();ctx.restore();}
}

/** Small, crisp tools for the plant action buttons, drawn on a 24-pixel canvas. */
export function gardenToolIcon(ctx: Paint, tool: 'cultivate' | 'water' | 'harvest' | 'replant') {
  const b=(color:string,x:number,y:number,w:number,h:number)=>box(ctx,color,x,y,w,h);
  if (tool==='water') {
    b('#345c69',3,9,13,10); b('#78b2bd',4,10,11,7); b('#b7d9cd',5,10,9,2);
    b('#345c69',6,5,8,2); b('#345c69',5,6,2,4); b('#345c69',13,6,2,4);
    b('#345c69',16,10,4,3); b('#78b2bd',19,8,3,3); b('#d4eddb',20,13,2,3);
  } else if (tool==='harvest') {
    b('#805b39',4,4,16,17); b('#e5c486',5,5,14,15); b('#f7dfaa',6,6,12,3);
    b('#6b8d55',11,11,2,6); b('#8aac65',8,11,3,3); b('#8aac65',13,10,3,3);
    b('#a57948',6,19,12,1);
  } else if (tool==='replant') {
    b('#72543b',4,17,16,3); b('#a57948',6,15,12,2); b('#456c46',11,8,2,8);
    b('#79a961',7,7,4,3); b('#a6c878',5,6,4,2); b('#79a961',13,5,4,4); b('#a6c878',16,4,3,2);
  } else {
    b('#805b39',14,3,3,11); b('#bd9160',15,3,2,10); b('#4a5e59',11,12,7,3);
    b('#889b91',10,15,9,4); b('#b9c9b7',11,15,5,2); b('#4a5e59',12,19,5,2);
  }
}
