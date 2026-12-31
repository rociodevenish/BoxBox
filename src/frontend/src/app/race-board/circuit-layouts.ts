type Point=readonly [number,number];
export type RacingDirection='clockwise'|'anticlockwise'|'figure-eight';

/**
 * A presentation-only circuit drawing for the race board. Points are a closed loop in a unit square
 * (x right, y up), starting at the start/finish line in the direction of travel. They are hand
 * authored, not traced from track art or survey data, and the simulation never reads them.
 */
export interface CircuitLayout {
 readonly trackId:string|null;
 readonly name:string;
 readonly version:string;
 readonly provenance:string;
 readonly direction:RacingDirection;
 /** Places the drawn loop crosses itself, as at a bridge; zero for every flat circuit. */
 readonly crossovers:number;
 readonly loop:readonly Point[];
 /** Entry and exit of a straight pit lane drawn beside the start/finish straight. */
 readonly pitLane:readonly [Point,Point];
}

export const layoutVersion='race-board-layouts-v2';
const authored='Hand-authored stylised outline for presentation, drawn from general knowledge of the circuit with the supplied track image as a visual reference only; not to scale, not traced and not a simulation input.';
const margin=.06;

/** Fits a sketch in any units into the framed unit square, keeping its proportions, and puts the pit lane inside the start straight. */
function layout(trackId:string|null,name:string,direction:RacingDirection,sketch:readonly Point[],provenance=authored,crossovers=0):CircuitLayout{
 const xs=sketch.map(p=>p[0]),ys=sketch.map(p=>p[1]),minX=Math.min(...xs),minY=Math.min(...ys);
 const width=Math.max(...xs)-minX,height=Math.max(...ys)-minY,scale=(1-2*margin)/Math.max(width,height);
 const offX=(1-width*scale)/2,offY=(1-height*scale)/2;
 const loop=sketch.map(([x,y]):Point=>[+(offX+(x-minX)*scale).toFixed(4),+(offY+(y-minY)*scale).toFixed(4)]);
 const [start,next]=[loop[0],loop[1]],dx=next[0]-start[0],dy=next[1]-start[1],length=Math.hypot(dx,dy);
 const centre=[loop.reduce((s,p)=>s+p[0],0)/loop.length,loop.reduce((s,p)=>s+p[1],0)/loop.length];
 let nx=-dy/length,ny=dx/length;
 if(nx*(centre[0]-start[0])+ny*(centre[1]-start[1])<0){nx=-nx;ny=-ny;}
 const along=(t:number,gap:number):Point=>[+(start[0]+dx*t+nx*gap).toFixed(4),+(start[1]+dy*t+ny*gap).toFixed(4)];
 return {trackId,name,version:layoutVersion,provenance,direction,crossovers,loop,pitLane:[along(.15,.04),along(.85,.04)]};
}

// Keyed by the track card's stable id, so adding a circuit is a data change only. Sketches use a 0–100 grid.
const layouts:Record<string,CircuitLayout>=Object.fromEntries([
 layout('track-albert-park','Albert Park','clockwise',[[60,20],[25,20],[15,28],[18,40],[10,55],[15,75],[30,88],[50,92],[70,85],[80,70],[90,60],[88,45],[78,35],[75,25]]),
 layout('track-shanghai','Shanghai','clockwise',[[70,15],[30,15],[15,20],[10,35],[25,45],[40,40],[45,55],[30,70],[25,85],[40,92],[55,80],[65,65],[80,70],[92,60],[90,40],[85,25]]),
 layout('track-suzuka','Suzuka','figure-eight',[[55,12],[25,12],[10,24],[14,40],[30,48],[48,56],[65,62],[82,66],[90,78],[82,92],[62,94],[45,86],[42,72],[50,60],[60,46],[72,36],[74,22],[65,14]],authored,1),
 layout('track-miami','Miami','anticlockwise',[[30,20],[70,20],[85,30],[80,45],[65,50],[60,62],[75,70],[90,80],[80,92],[40,92],[20,85],[25,70],[40,62],[35,50],[15,45],[10,30]]),
 layout('track-circuit-gilles-villeneuve','Circuit Gilles Villeneuve','clockwise',[[80,30],[30,30],[15,35],[8,45],[15,55],[30,58],[50,62],[70,66],[88,70],[95,60],[92,45],[88,35]]),
 layout('track-monaco','Monaco','clockwise',[[55,15],[30,15],[20,25],[25,40],[15,55],[20,70],[35,85],[50,90],[60,80],[55,65],[70,60],[85,65],[92,50],[85,35],[75,40],[70,25]]),
 layout('track-barcelona-catalunya','Barcelona-Catalunya','clockwise',[[70,15],[25,15],[12,22],[10,40],[25,48],[30,62],[20,78],[35,90],[60,88],[70,75],[85,78],[92,62],[85,45],[88,30],[80,20]]),
 layout('track-red-bull-ring','Red Bull Ring','clockwise',[[60,15],[25,18],[12,28],[20,40],[45,55],[55,85],[65,92],[75,85],[72,65],[85,50],[90,35],[80,22]]),
 layout('track-silverstone','Silverstone','clockwise',[[60,20],[35,15],[20,22],[10,40],[18,55],[15,70],[28,85],[45,88],[55,75],[70,80],[85,72],[92,55],[85,40],[72,35],[68,25]]),
 layout('track-spa-francorchamps','Spa-Francorchamps','clockwise',[[45,30],[30,35],[15,30],[12,45],[25,62],[45,78],[65,92],[82,90],[88,75],[78,62],[85,48],[92,32],[85,15],[70,10],[58,18]]),
 layout('track-hungaroring','Hungaroring','clockwise',[[65,15],[30,15],[15,25],[20,40],[35,45],[30,60],[15,70],[25,88],[45,90],[55,75],[70,80],[88,70],[90,50],[80,40],[85,25]]),
 layout('track-zandvoort','Zandvoort','clockwise',[[60,20],[25,20],[12,30],[18,45],[10,62],[20,80],[40,90],[55,82],[50,65],[65,58],[82,70],[92,55],[85,35],[75,28]]),
 layout('track-monza','Monza','clockwise',[[70,10],[30,10],[26,12],[23,9],[19,11],[10,20],[5,35],[5,44],[8,47],[5,50],[7,62],[12,68],[18,70],[22,76],[40,82],[50,85],[54,82],[58,86],[62,84],[80,78],[92,65],[95,45],[93,25],[85,13]]),
 layout('track-madring','Madring','clockwise',[[65,15],[30,15],[15,25],[12,45],[25,55],[20,72],[35,88],[55,90],[65,75],[60,60],[75,55],[90,65],[92,45],[82,35],[80,22]]),
 layout('track-baku','Baku','anticlockwise',[[20,15],[80,15],[90,22],[88,40],[75,45],[70,60],[55,62],[50,75],[35,80],[30,92],[15,90],[12,70],[18,55],[10,40],[12,22]]),
 layout('track-sepang','Sepang','clockwise',[[25,40],[70,40],[75,55],[45,62],[30,70],[40,85],[60,90],[82,85],[90,65],[88,45],[92,25],[80,12],[55,10],[40,18],[20,15],[12,30]]),
 layout('track-marina-bay','Marina Bay','anticlockwise',[[25,15],[75,15],[88,25],[85,45],[70,50],[75,65],[90,72],[85,90],[55,92],[45,80],[30,85],[12,78],[15,60],[30,50],[18,40],[10,25]]),
 layout('track-cota','Circuit of the Americas','anticlockwise',[[30,15],[60,15],[70,25],[60,32],[75,45],[90,55],[88,72],[70,70],[55,80],[40,92],[20,88],[25,72],[12,60],[15,40],[25,30],[18,22]]),
 layout('track-mexico-city','Mexico City','clockwise',[[80,20],[20,20],[10,30],[20,40],[35,42],[45,55],[30,70],[35,85],[60,88],[80,80],[85,65],[75,55],[85,45],[90,32]]),
 layout('track-interlagos','Interlagos','anticlockwise',[[30,20],[55,12],[50,28],[65,35],[85,30],[92,45],[80,60],[60,55],[45,62],[55,78],[40,90],[20,85],[12,65],[15,40]]),
 layout('track-las-vegas','Las Vegas','anticlockwise',[[20,15],[85,15],[92,25],[88,40],[80,45],[85,60],[90,80],[80,88],[30,88],[20,80],[25,65],[15,55],[10,30]]),
 layout('track-lusail','Lusail','clockwise',[[65,15],[25,15],[12,25],[15,45],[30,52],[22,68],[30,85],[50,90],[70,85],[78,70],[90,60],[88,40],[80,28]]),
 layout('track-yas-marina','Yas Marina','anticlockwise',[[20,30],[45,25],[55,15],[70,15],[80,30],[92,40],[90,60],[75,62],[70,75],[85,82],[75,92],[40,90],[20,85],[25,70],[12,55],[10,40]]),
].map(entry=>[entry.trackId!,entry]));

/** The same rounded outline for every circuit without an authored layout. */
export const genericLayout:CircuitLayout=layout(null,'generic','anticlockwise',[[30,15],[70,15],[82,18],[90,28],[92,50],[90,72],[82,82],[70,85],[30,85],[18,82],[10,72],[8,50],[10,28],[18,18]],
 'Generic stylised outline used for every circuit without an authored layout; it does not represent the real circuit.');

export const circuitLayout=(trackId:string|null|undefined):CircuitLayout=>(trackId&&layouts[trackId])||genericLayout;
