type Paint = CanvasRenderingContext2D;

export const HEX = [[0,-16],[24,-8],[24,8],[0,16],[-24,8],[-24,-8]] as const;
const greens = [['#8db461','#96bd68','#9ac071','#a1c573'],['#a8be70','#adc579','#a1ba6a','#b2c781'],
  ['#83ae70','#8db77b','#8db373','#98bc7c'],['#9db275','#a6b879','#a0b579','#a8bb81'],
  ['#97b986','#8fb37e','#a2c08a','#9cb984']];
const floral = ['#db6977','#ebae53','#b78bd7','#f7df8d','#ed9572','#e9b0cb','#c3d96a','#a1cbd4'];
const leaf = ['#446e47','#477c50','#638b49','#4d805f','#607e43','#638452'];
const leafLight = ['#709653','#73a25e','#8bae5b','#73a77b','#8fa051','#8eaa66'];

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

export function ground(ctx: Paint, detail: number, region: number, border: boolean, current: boolean, yard: boolean, selected: boolean) {
  const colors = greens[region % greens.length];
  const top = yard ? '#b8bd83' : colors[detail % colors.length];
  polygon(ctx,'#68794a',[[24,6],[24,12],[0,20],[-24,12],[-24,6],[0,14]]);
  polygon(ctx,'#798b51',[[-24,7],[0,15],[0,20],[-24,12]]);
  polygon(ctx,top,HEX);
  polygon(ctx,yard ? '#bdc28b' : colors[(detail + 1) % colors.length],[[0,-16],[24,-8],[1,0],[-24,-8]]);
  polygon(ctx,yard ? '#d0cb9c' : '#cbd39370',[[-24,-8],[0,-16],[24,-8],[0,-14]]);
  box(ctx,'#5d855740',-18 + (detail % 8),2,4,1);
  box(ctx,'#d0db9a90',9 - (detail % 7),-5,4,1);
  box(ctx,'#d9e0a298',-3,10,4,1);
  if (border || selected) {
    ctx.beginPath();
    HEX.forEach(([x,y],i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
    ctx.closePath();
    ctx.strokeStyle = selected ? '#fff9c7' : '#4f74413b';
    ctx.lineWidth = selected ? 2 : 1;
    ctx.stroke();
  }
  if (current) {
    box(ctx,'#887447',13,-12,2,8);
    polygon(ctx,'#f8df76',[[15,-12],[22,-10],[15,-8]]);
  }
}

export function shadow(ctx: Paint, width: number) {
  polygon(ctx,'#30492c46',[[-width,1],[-width+3,-3],[width-3,-3],[width,0],[width-2,3],[-width+3,4]]);
}

export function plant(ctx: Paint, points: number, state: string, variety: string, color: number, detail: number, ease = 1) {
  if (state === 'wild') {
    const spread = detail % 5;
    box(ctx,'#668e4c',-7+spread,-2,3,3);
    box(ctx,'#749853',-5+spread,-4,2,3);
    box(ctx,'#b1c877',5,1,4,1);
    box(ctx,'#749151',7,-1,2,3);
    if (detail % 7 === 0) box(ctx,'#f4daa3',-6+spread,-5,2,2);
    if (detail % 11 === 0) {
      box(ctx,'#6e8c65',9,5,5,3); box(ctx,'#c1c7a2',10,4,4,2);
    } else if (detail % 9 === 0) {
      box(ctx,'#597d50',-12,3,3,2); box(ctx,'#799a57',-12,1,2,2); box(ctx,'#cfb5a5',-13,0,3,2);
    }
    return;
  }
  const v = hash(variety);
  const wilt = state === 'wilting';
  const young = state === 'young';
  const c = wilt ? '#867246' : leaf[v % leaf.length];
  const hi = wilt ? '#b19a61' : leafLight[v % leafLight.length];
  const bloom = wilt ? '#a88669' : floral[Math.abs(color) % floral.length];
  shadow(ctx, points === 30 && state === 'mature' ? 15 : 9);
  ctx.save();
  ctx.scale(1, ease);
  if (wilt) {
    const scale = points === 30 ? 1.5 : points === 20 ? 1.2 : 1;
    ctx.scale(scale,scale);
    box(ctx,'#ab9156',-8,1,16,2);
    polygon(ctx,c,[[-5,0],[-4,-9],[-1,-15],[5,-15],[9,-12],[9,-8],[6,-8],[6,-11],[1,-11],[-2,-7],[-2,0]]);
    box(ctx,hi,6,-8,6,3);
    box(ctx,bloom,8,-6,4,2);
    box(ctx,hi,-8,-5,5,2);
  } else if (state === 'seedling') {
    box(ctx,'#725d43',-5,-1,10,3);
    box(ctx,c,0,-7,2,7);
    box(ctx,hi,-4,-7,4,2);
    box(ctx,'#b8ce76',2,-10,4,3);
  } else if (points === 10) {
    const stalks = young ? [[0,-12],[-5,-8]] : [[0,-15],[-6,-10],[6,-12]];
    for (const [x,y] of stalks) {
      box(ctx,c,x,y+2,2,-y);
      box(ctx,hi,x-3,y+6,4,2);
      box(ctx,bloom,x-2,y-2,6,5);
      box(ctx,bloom,x-3,y-1,8,3);
      box(ctx,'#f7df9b',x,y-1,2,2);
    }
  } else if (points === 20 || young) {
    const h = young ? 4 : 1;
    polygon(ctx,c,[[-12,-2],[-11,-8+h],[-7,-12+h],[-4,-12+h],[-2,-17+h],[5,-17+h],[9,-12+h],[13,-10+h],[13,-4],[9,0],[-9,0]]);
    polygon(ctx,hi,[[-9,-6],[-6,-11+h],[-2,-11+h],[0,-15+h],[5,-15+h],[9,-11+h],[9,-7],[5,-7],[3,-5],[-5,-5]]);
    for (const [x,y] of [[-7,-8],[2,-12],[8,-8],[-1,-5]]) box(ctx,bloom,x,y+h,3,3);
  } else {
    box(ctx,'#665443',-3,-14,6,14);
    box(ctx,'#aa8053',-2,-13,2,11);
    const height = 23 + v % 8;
    polygon(ctx,c,[[-14,-13],[-13,-20],[-9,-24],[-5,-height],[5,-height],[8,-24],[13,-21],[15,-16],[12,-11],[-9,-9]]);
    polygon(ctx,hi,[[-11,-16],[-9,-22],[-5,-height+2],[5,-height+2],[10,-22],[12,-17],[7,-17],[5,-14],[-6,-13]]);
    for (const [x,y] of [[-8,-20],[0,-25],[8,-19],[-2,-17]]) box(ctx,bloom,x,y,3,2);
    box(ctx,'#d0d68b',-5,-height+4,5,2);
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
  box(ctx,'#b3cdab',0,0,144,172);
  for (let r=-3;r<=3;r++) for(let q=-3;q<=3;q++) {
    if (Math.abs(q+r)>3) continue;
    const x=72+q*48+r*24,y=91+r*24;
    ctx.save();ctx.translate(x,y);
    ground(ctx,hash(`${q},${r}`),q<0?0:1,true,false,false,false);
    ctx.restore();
  }
  const art: [number,number,()=>void][] = [
    [25,62,()=>plant(ctx,30,'mature','oak',4,1)],
    [123,73,()=>plant(ctx,30,'mature','plum',2,1)],
    [70,98,()=>house(ctx)],
    [22,106,()=>plant(ctx,10,'mature','rose',0,1)],
    [120,110,()=>plant(ctx,20,'mature','lilac',2,1)],
    [72,128,()=>gardener(ctx,0,false,'water')],
    [30,145,()=>plant(ctx,30,'mature','willow',3,1)],
    [112,148,()=>plant(ctx,10,'mature','tulip',1,1)],
  ];
  for(const [x,y,paint] of art){ctx.save();ctx.translate(x,y);paint();ctx.restore();}
}
