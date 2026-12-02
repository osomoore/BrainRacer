import { decoration, gardener, ground, hash, HEX, house, plant } from './art';

export interface MapTile {
  key: string;
  q: number;
  r: number;
  region: string;
  home?: boolean;
  yard?: boolean;
  entry?: boolean;
  points?: 10 | 20 | 30;
}
export interface MapEdge {
  key: string;
  from: string;
  to: string;
  water?: 'river' | 'stream';
  bridge?: boolean;
}
interface Scene {
  tiles: readonly MapTile[];
  edges: readonly MapEdge[];
  plant(tile: MapTile): { state: string; variety: string; color: number } | undefined;
  decoration(tile: MapTile): string | undefined;
  isPlaza(tile: MapTile): boolean;
  isCurrent(tile: MapTile): boolean;
  seed: number;
  hasPath(edge: MapEdge): boolean;
  select(tile: MapTile): void;
  selectEdge(edge: MapEdge): void;
}

const position = ({q,r}: MapTile) => ({x: 48*q + 24*r, y: 24*r});
const time = () => performance.now();
const SHIFTS = {
  left:[[-48,0]],right:[[48,0]],up:[[24,-24],[-24,-24]],down:[[-24,24],[24,24]],
} as const;
type Direction = keyof typeof SHIFTS;

export function gardenView(canvas: HTMLCanvasElement, scene: Scene, start: string) {
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const tiles = [...scene.tiles].sort((a,b) => a.r-b.r || a.q-b.q);
  const byKey = new Map(tiles.map((tile) => [tile.key, tile]));
  const coords = new Map(tiles.map((tile) => [tile.key, position(tile)]));
  const detail = new Map(tiles.map((tile) => [tile.key, hash(tile.key)]));
  const lands = scene.edges.flatMap((edge) => {
    const a = coords.get(edge.from), b = coords.get(edge.to);
    if (!a || !b) return [];
    const x = (a.x+b.x)/2, y = (a.y+b.y)/2;
    const sides = HEX.map(([px,py], i) => {
      const [nx,ny] = HEX[(i+1)%6];
      return {x1:a.x+px,y1:a.y+py,x2:a.x+nx,y2:a.y+ny};
    });
    const side = sides.sort((s,t) => Math.hypot((s.x1+s.x2)/2-x,(s.y1+s.y2)/2-y)
      - Math.hypot((t.x1+t.x2)/2-x,(t.y1+t.y2)/2-y))[0];
    return [{ edge, x, y, ...side, angle: Math.atan2(b.y-a.y,b.x-a.x) }];
  });
  const locations = Array.from(coords.values());
  const bounds = {
    minX: Math.min(...locations.map(p => p.x)), maxX: Math.max(...locations.map(p => p.x)),
    minY: Math.min(...locations.map(p => p.y)), maxY: Math.max(...locations.map(p => p.y)),
  };
  const initial = coords.get(start) ?? { x: 0, y: 0 };
  let center = {...initial}, player = {...initial}, zoom = 1.55, width = 1, height = 1, pixel = 1;
  let selected = start, hover = '', pathMode = false, frame = 0;
  let walk: { path: {x:number;y:number;at:number}[]; end: number; began: number; done: () => void } | undefined;
  let effect: { key:string; action: string; at:number } | undefined;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const invalidate = () => { if (!frame) frame = requestAnimationFrame(draw); };

  function line(x1: number,y1: number,x2: number,y2: number,color: string,thick: number) {
    ctx.strokeStyle = color;
    ctx.lineWidth = thick;
    ctx.beginPath();
    ctx.moveTo(x1,y1);
    ctx.lineTo(x2,y2);
    ctx.stroke();
  }

  function draw(t: number) {
    frame = 0;
    if (walk) {
      const elapsed = t - walk.began;
      const next = walk.path.findIndex(point => point.at > elapsed);
      const a = next > 0 ? walk.path[next-1] : walk.path.at(-1)!;
      const b = next > 0 ? walk.path[next] : a;
      const progress = b === a ? 0 : (elapsed-a.at)/(b.at-a.at);
      player = { x: a.x+(b.x-a.x)*progress, y: a.y+(b.y-a.y)*progress };
      if (elapsed >= walk.end) {
        const done = walk.done;
        walk = undefined;
        done();
      }
    }
    if (effect && t-effect.at > 760) effect = undefined;
    ctx.setTransform(pixel,0,0,pixel,0,0);
    ctx.fillStyle = '#a7c59e';
    ctx.fillRect(0,0,width,height);
    // Quiet texture on the meadow beyond the planted hexes.
    ctx.fillStyle = '#bdd3a980';
    for (let y=11;y<height;y+=29) for (let x=13+(y%17);x<width;x+=41) ctx.fillRect(x,y,2,1);
    ctx.translate(width/2,height/2);
    ctx.scale(zoom,zoom);
    ctx.translate(-center.x,-center.y);
    const visible = (x:number,y:number) => Math.abs(x-center.x) < width/(2*zoom)+86 && Math.abs(y-center.y) < height/(2*zoom)+86;
    const terrain = tiles.filter(tile => { const p=coords.get(tile.key)!; return visible(p.x,p.y); });
    const positionAt = (x:number,y:number,paint:()=>void) => {
      ctx.save(); ctx.translate(x,y); paint(); ctx.restore();
    };
    for (const tile of terrain) {
      const p = coords.get(tile.key)!;
      positionAt(p.x,p.y,() => ground(ctx,detail.get(tile.key)!,hash(`${scene.seed}:${tile.region}`),!tile.yard,scene.isCurrent(tile),
        Boolean(tile.yard || tile.entry),tile.key === selected || tile.key === hover));
    }

    for (const {edge,x,y,x1,y1,x2,y2,angle} of lands) {
      if (!visible(x,y)) continue;
      const road = scene.hasPath(edge);
      const a=byKey.get(edge.from)!,b=byKey.get(edge.to)!;
      if (!edge.water && !road && a.region && b.region && a.region!==b.region) {
        line(x1,y1,x2,y2,'#4c69464c',2);
      }
      if (edge.water) {
        const size = edge.water === 'river' ? 12 : 6;
        line(x1,y1,x2,y2,'#678c75',size+3);
        line(x1,y1,x2,y2,'#548c96',size);
        line(x1,y1-1,x2,y2-1,'#77b1b6',size-3);
        line(x1+(x2-x1)*.18,y1+(y2-y1)*.18-1,x1+(x2-x1)*.54,y1+(y2-y1)*.54-1,'#b3d8ca',1);
      }
      if (road && !edge.water) {
        line(x1,y1,x2,y2,'#997d57',7);
        line(x1,y1-1,x2,y2-1,'#dfc18a',5);
        line(x1,y1-2,x2,y2-2,'#efda9e',1);
      }
      if (edge.bridge) positionAt(x,y,() => {
        ctx.rotate(angle);
        ctx.fillStyle = '#755e4d';
        ctx.fillRect(-11,-5,22,10);
        for (let i=-10;i<10;i+=4) {
          ctx.fillStyle = i%3 ? '#bc9667' : '#ceaa72';
          ctx.fillRect(i,-4,3,8);
        }
        line(-11,-5,11,-5,'#e0bb80',1);
        line(-11,4,11,4,'#9c744e',1);
      });
    }

    let drawPlayer = true;
    const placePlayer = () => positionAt(player.x,player.y,() => gardener(ctx,t,Boolean(walk),effect?.action));
    for (const tile of terrain) {
      const {x,y} = coords.get(tile.key)!;
      if (drawPlayer && player.y < y-1) { placePlayer(); drawPlayer = false; }
      positionAt(x,y,() => {
        if (tile.home) house(ctx);
        else if (scene.isPlaza(tile)) decoration(ctx,scene.decoration(tile));
        else if (tile.points !== undefined) {
          const appearance = scene.plant(tile);
          if (appearance) {
            const elapsed = effect?.key === tile.key && !reduced.matches ? t-effect.at : undefined;
            const eased = elapsed === undefined ? 1 : Math.min(1,Math.max(.3,elapsed/460));
            plant(ctx,tile.points,appearance.state,appearance.variety,appearance.color,detail.get(tile.key)!,eased);
            if (elapsed !== undefined && appearance.state==='mature' && eased>.72) {
              const rise=Math.floor(elapsed/95);
              ctx.fillStyle='#fff1b5';
              ctx.fillRect(-15,-10-rise,2,2);
              ctx.fillRect(12,-13-rise,2,2);
            }
          }
        }
        if (tile.entry) {
          ctx.fillStyle = '#80694b'; ctx.fillRect(-2,-15,3,15);
          ctx.fillStyle = '#f0d69d'; ctx.fillRect(-6,-15,12,6);
          ctx.fillStyle = '#80694b'; ctx.fillRect(-3,-13,6,1);
        }
      });
    }
    if (drawPlayer) placePlayer();
    if (walk || effect) invalidate();
  }

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    pixel = .75;
    canvas.width = Math.max(1, Math.round(width*pixel));
    canvas.height = Math.max(1, Math.round(height*pixel));
    invalidate();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  function at(x:number,y:number) {
    return {x:(x-width/2)/zoom+center.x,y:(y-height/2)/zoom+center.y};
  }
  function tileAt(p: {x:number;y:number}) {
    return tiles.find(tile => {
      const pos = coords.get(tile.key)!;
      const x = Math.abs(p.x-pos.x), y = Math.abs(p.y-pos.y);
      return x <= 24 && y <= 16-x/3;
    });
  }
  function edgeAt(p: {x:number;y:number}) {
    let best = 9 / Math.sqrt(zoom);
    let match: MapEdge | undefined;
    for (const {edge,x1,y1,x2,y2} of lands) {
      const dx=x2-x1,dy=y2-y1;
      const a=Math.max(0,Math.min(1,((p.x-x1)*dx+(p.y-y1)*dy)/(dx*dx+dy*dy)));
      const d=Math.hypot(p.x-x1-a*dx,p.y-y1-a*dy);
      if (d<best) {best=d;match=edge;}
    }
    return match;
  }
  function zoomAt(next:number,x=width/2,y=height/2) {
    const p=at(x,y);
    zoom = Math.max(.12,Math.min(2.9,next));
    center = {x:p.x-(x-width/2)/zoom,y:p.y-(y-height/2)/zoom};
    invalidate();
  }
  function clicked(p:{x:number;y:number}) {
    if (pathMode) {
      const edge = edgeAt(p);
      if (edge) { scene.selectEdge(edge); return; }
    }
    const tile = tileAt(p);
    if (tile) scene.select(tile);
  }
  function clampCenter() {
    center.x = Math.max(bounds.minX-70,Math.min(bounds.maxX+70,center.x));
    center.y = Math.max(bounds.minY-55,Math.min(bounds.maxY+55,center.y));
  }
  let drag: {x:number;y:number;pointer:number;cx:number;cy:number;moved:boolean} | undefined;
  const touches = new Map<number,{x:number;y:number}>();
  const pinch = () => {
    const [a,b]=touches.values();
    const bounds=canvas.getBoundingClientRect();
    return {x:(a.x+b.x)/2-bounds.left,y:(a.y+b.y)/2-bounds.top,distance:Math.hypot(a.x-b.x,a.y-b.y)};
  };
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    if (event.pointerType==='touch') {
      touches.set(event.pointerId,{x:event.clientX,y:event.clientY});
      if (touches.size>1) {
        canvas.setPointerCapture(event.pointerId);
        drag=undefined;
        canvas.classList.add('dragging');
        return;
      }
    }
    if (drag) return;
    canvas.setPointerCapture(event.pointerId);
    drag = {x:event.clientX,y:event.clientY,pointer:event.pointerId,cx:center.x,cy:center.y,moved:false};
  });
  canvas.addEventListener('pointermove', (event) => {
    if (touches.has(event.pointerId)) {
      if (touches.size>1) {
        const before=pinch();
        touches.set(event.pointerId,{x:event.clientX,y:event.clientY});
        const after=pinch();
        if (before.distance>0 && after.distance>0) {
          zoomAt(zoom*after.distance/before.distance,before.x,before.y);
          center.x-=(after.x-before.x)/zoom;
          center.y-=(after.y-before.y)/zoom;
          clampCenter();
        }
        return;
      }
      touches.set(event.pointerId,{x:event.clientX,y:event.clientY});
    }
    if (drag?.pointer === event.pointerId) {
      const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
      if (Math.hypot(dx,dy)>5 || drag.moved) {
        drag.moved=true;
        canvas.classList.add('dragging');
        center={x:drag.cx-dx/zoom,y:drag.cy-dy/zoom};
        clampCenter();
        invalidate();
      }
    } else {
      const key = tileAt(at(event.offsetX,event.offsetY))?.key ?? '';
      if (hover !== key) { hover=key; invalidate(); }
    }
  });
  canvas.addEventListener('pointerleave', () => { hover=''; invalidate(); });
  canvas.addEventListener('pointerup', (event) => {
    touches.delete(event.pointerId);
    if (!touches.size) canvas.classList.remove('dragging');
    if (drag?.pointer !== event.pointerId) return;
    if (!drag.moved) clicked(at(event.offsetX,event.offsetY));
    drag=undefined;
    canvas.classList.remove('dragging');
  });
  const cancelPointer = (event:PointerEvent) => {
    touches.delete(event.pointerId);
    if (drag?.pointer === event.pointerId) drag=undefined;
    if (!touches.size) canvas.classList.remove('dragging');
  };
  canvas.addEventListener('pointercancel',cancelPointer);
  canvas.addEventListener('lostpointercapture',cancelPointer);
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    zoomAt(zoom*(event.deltaY<0?1.14:.88),event.offsetX,event.offsetY);
  }, {passive:false});
  function aim(direction:Direction) {
    const base = coords.get(hover || selected) ?? player;
    const match=SHIFTS[direction].map(([dx,dy])=>tileAt({x:base.x+dx,y:base.y+dy})).find(Boolean);
    if (match) {
      hover=match.key;
      const spot=coords.get(match.key)!;
      if (Math.abs(spot.x-center.x)*zoom>width*.34 || Math.abs(spot.y-center.y)*zoom>height*.34) center={...spot};
      invalidate();
    }
  }
  canvas.addEventListener('keydown', (event) => {
    const direction=event.key.startsWith('Arrow') ? event.key.slice(5).toLowerCase() : '';
    if (direction in SHIFTS) {
      aim(direction as Direction);
    } else if (event.key === 'Enter' || event.key === ' ') {
      const tile = byKey.get(hover || selected);
      if (tile) scene.select(tile);
    } else return;
    event.preventDefault();
  });

  return {
    refresh: invalidate,
    select(key:string) { selected=key; hover=''; invalidate(); },
    aim,
    aimed() {return hover || selected;},
    resetPlayer(key:string) { const p=coords.get(key); if(p){player={...p};invalidate();} },
    editPaths(on:boolean) {pathMode=on;},
    zoom(factor:number) {zoomAt(zoom*factor);},
    focus(key:string) {const p=coords.get(key); if(p){center={...p};zoom=1.55;invalidate();}},
    overview() {
      center={x:(bounds.minX+bounds.maxX)/2,y:(bounds.minY+bounds.maxY)/2};
      zoom=Math.min(width/(bounds.maxX-bounds.minX+100),height/(bounds.maxY-bounds.minY+120));
      invalidate();
    },
    move(keys:readonly string[], done:()=>void) {
      const points=keys.flatMap((key,i) => {
        const p=coords.get(key);
        const routed = i ? lands.find(({edge}) => (edge.from === keys[i-1] && edge.to === key || edge.to === keys[i-1] && edge.from === key) && scene.hasPath(edge)) : undefined;
        if (!p) return [];
        if (!routed) return [{...p,rate:1}];
        const side = {x:(routed.x1+3*routed.x2)/4,y:(routed.y1+3*routed.y2)/4};
        return [{...side,rate:1.15},{x:routed.x,y:routed.y,rate:1.35},{...p,rate:1.15}];
      });
      if (points.length <= 1 || reduced.matches) { player=points.at(-1) ?? player; done(); invalidate(); return; }
      let end=0;
      const path=points.map((p,i)=>{
        const prev=points[i-1];
        if (prev) end+=Math.hypot(p.x-prev.x,p.y-prev.y)*3.5/p.rate;
        return {...p,at:end};
      });
      if (end>3500) {const factor=3500/end; for(const p of path)p.at*=factor; end=3500;}
      walk={path,end,began:time(),done};
      invalidate();
    },
    act(key:string,action:string) { effect={key,action,at:time()}; invalidate(); },
  };
}
