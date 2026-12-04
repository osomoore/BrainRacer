interface Point { x:number; y:number }
export interface ShoreEdge { from:Point; to:Point }

interface ShoreMaterials { dry:CanvasPattern; wet:CanvasPattern; foam:CanvasPattern }

/** Paint the banks below the land tiles. All bands share one width profile so the
 * sand stays connected around corners and the foam follows the waterline. */
export function paintShoreline(ctx:CanvasRenderingContext2D,edges:readonly ShoreEdge[],
  materials:ShoreMaterials,coast:boolean) {
  const samples=edges.flatMap(({from,to})=>{
    const steps=Math.ceil(Math.hypot(to.x-from.x,to.y-from.y)/2);
    return Array.from({length:steps+1},(_,i)=>{
      const x=from.x+(to.x-from.x)*i/steps;
      const y=from.y+(to.y-from.y)*i/steps;
      const swell=Math.sin(x*.021+y*.031)+.55*Math.sin(x*.063-y*.082);
      return {x,y,radius:coast?10+2.6*swell:5+.85*swell};
    });
  });
  const band=(paint:string|CanvasPattern,offset:number,alpha=1)=>{
    ctx.beginPath();
    for (const {x,y,radius} of samples) {
      const r=Math.max(.5,radius+offset);
      ctx.moveTo(x+r,y);
      ctx.arc(x,y,r,0,Math.PI*2);
    }
    ctx.globalAlpha=alpha;
    ctx.fillStyle=paint;
    ctx.fill();
    ctx.globalAlpha=1;
  };
  if (coast) {
    band('#7cc4c8',6,.12);
    band('#7cc4c8',3,.18);
    band(materials.foam,5,.85);
  }
  band(materials.wet,0);
  band(materials.dry,coast?-3.5:-2);
}
