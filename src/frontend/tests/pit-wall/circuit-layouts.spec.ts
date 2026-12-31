import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {circuitLayout,genericLayout,type CircuitLayout} from '../../src/app/race-board/circuit-layouts';

type Point=readonly [number,number];
const cards=JSON.parse(readFileSync(resolve(__dirname,'../../../../.docs/data/f1_strategy_track_cards_2026.json'),'utf8')) as {tracks:{id:string;shortName:string}[]};

// Shoelace area with y up: positive runs anticlockwise.
const signedArea=(loop:readonly Point[])=>loop.reduce((sum,[x,y],i)=>{const [nx,ny]=loop[(i+1)%loop.length];return sum+x*ny-nx*y;},0)/2;
function crosses(a:Point,b:Point,c:Point,d:Point){
 const side=(p:Point,q:Point,r:Point)=>Math.sign((q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]));
 return side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0;
}
function crossings(loop:readonly Point[]){
 let count=0;
 for(let i=0;i<loop.length;i++)for(let j=i+2;j<loop.length;j++){if(i===0&&j===loop.length-1)continue;if(crosses(loop[i],loop[(i+1)%loop.length],loop[j],loop[(j+1)%loop.length]))count++;}
 return count;
}
function checkShape(layout:CircuitLayout){
 const {loop,pitLane:[entry,exit]}=layout;
 expect(layout.provenance.length,layout.name).toBeGreaterThan(40);
 expect(loop.length,layout.name).toBeGreaterThanOrEqual(10);
 // Scale: every drawing fills the same framed square, so the camera never needs per-circuit tuning.
 for(const [x,y] of [...loop,entry,exit]){expect(x,layout.name).toBeGreaterThanOrEqual(.04);expect(x,layout.name).toBeLessThanOrEqual(.96);expect(y,layout.name).toBeGreaterThanOrEqual(.04);expect(y,layout.name).toBeLessThanOrEqual(.96);}
 const xs=loop.map(p=>p[0]),ys=loop.map(p=>p[1]);
 expect(Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys)),layout.name).toBeGreaterThan(.85);
 // Orientation: the loop runs in the circuit's racing direction, and only declared crossovers cross.
 expect(crossings(loop),layout.name).toBe(layout.crossovers);
 if(layout.direction!=='figure-eight')expect(Math.sign(signedArea(loop)),layout.name).toBe(layout.direction==='anticlockwise'?1:-1);
 // The pit lane runs beside the start/finish straight, in the same direction.
 const [start,next]=[loop[0],loop[1]],straight=[next[0]-start[0],next[1]-start[1]],lane=[exit[0]-entry[0],exit[1]-entry[1]];
 expect(straight[0]*lane[0]+straight[1]*lane[1],layout.name).toBeGreaterThan(0);
 const away=Math.abs(straight[0]*(entry[1]-start[1])-straight[1]*(entry[0]-start[0]))/Math.hypot(straight[0],straight[1]);
 expect(away,layout.name).toBeLessThan(.08);
}

test('Every calendar circuit has an authored, framed race board layout in its racing direction',()=>{
 expect(cards.tracks).toHaveLength(23);
 for(const track of cards.tracks){
  const layout=circuitLayout(track.id);
  expect(layout.trackId,track.id).toBe(track.id);
  checkShape(layout);
 }
});

test('A circuit without an authored layout gets the generic stylised outline',()=>{
 for(const id of ['track-unknown',null,undefined,''])expect(circuitLayout(id)).toBe(genericLayout);
 expect(genericLayout.trackId).toBeNull();
 checkShape(genericLayout);
});
