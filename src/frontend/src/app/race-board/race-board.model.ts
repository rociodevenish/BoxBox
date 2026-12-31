import type {CircuitLayout} from './circuit-layouts';

/** The public timing fields the board may read for one car; nothing private or simulated. */
export interface BoardCarInput {driverId:string;name:string;code:string;colour:string;position:number;completedLaps:number;progress:number;pitState:string}
export interface RaceBoardInput {trackId:string|null;circuit:string;totalLaps:number;finished:boolean;cars:readonly BoardCarInput[]}
export type BoardCarState='grid'|'on-track'|'pit-lane'|'retired'|'finished';
/** A car as drawn: `point` is null when the car is off the board, as a retired car is. */
export interface BoardCar {driverId:string;code:string;colour:string;state:BoardCarState;label:string;point:readonly [number,number]|null}

// Spacing, as a fraction of a lap, between grid slots and between finished cars lined up behind the line.
const slot=.008;

function lengths(loop:CircuitLayout['loop']){
 const legs=loop.map((point,i)=>{const next=loop[(i+1)%loop.length];return Math.hypot(next[0]-point[0],next[1]-point[1]);});
 return {legs,total:legs.reduce((sum,leg)=>sum+leg,0)};
}

/** The point a lap fraction from the start/finish line along the loop. */
export function pointAt(layout:CircuitLayout,fraction:number):[number,number]{
 const {legs,total}=lengths(layout.loop);let distance=((fraction%1)+1)%1*total;
 for(let i=0;i<legs.length;i++){
  if(distance<=legs[i]||i===legs.length-1){const from=layout.loop[i],to=layout.loop[(i+1)%layout.loop.length],t=legs[i]?Math.min(1,distance/legs[i]):0;return [from[0]+(to[0]-from[0])*t,from[1]+(to[1]-from[1])*t];}
  distance-=legs[i];
 }
 return [layout.loop[0][0],layout.loop[0][1]];
}

function stateOf(car:BoardCarInput,finished:boolean):BoardCarState{
 if(car.pitState==='retired')return 'retired';
 if(finished)return 'finished';
 if(car.pitState==='in-pit-lane')return 'pit-lane';
 return car.completedLaps===0&&car.progress===0?'grid':'on-track';
}
const describe:Record<BoardCarState,(car:BoardCarInput,totalLaps:number)=>string>={
 grid:()=>'On the grid',
 'on-track':(car,totalLaps)=>'Lap '+Math.min(car.completedLaps+1,totalLaps)+' of '+totalLaps,
 'pit-lane':()=>'In pit lane',
 retired:()=>'Retired',
 finished:()=>'Finished',
};

/**
 * Places every car only from its last published position, completed laps, lap progress and pit state,
 * so the board shows exactly what the timing tower shows.
 */
export function boardCars(input:RaceBoardInput,layout:CircuitLayout):BoardCar[]{
 const cars=[...input.cars].sort((a,b)=>a.position-b.position),pitting=cars.filter(car=>stateOf(car,input.finished)==='pit-lane');
 return cars.map(car=>{
  const state=stateOf(car,input.finished);
  let point:BoardCar['point']=null;
  if(state==='grid'||state==='finished')point=pointAt(layout,-(car.position-1)*slot);
  else if(state==='on-track')point=pointAt(layout,car.progress);
  else if(state==='pit-lane'){const [entry,exit]=layout.pitLane,t=(pitting.indexOf(car)+1)/(pitting.length+1);point=[entry[0]+(exit[0]-entry[0])*t,entry[1]+(exit[1]-entry[1])*t];}
  return {driverId:car.driverId,code:car.code,colour:car.colour,state,point,label:'P'+car.position+' · '+car.name+' · '+describe[state](car,input.totalLaps)};
 });
}
