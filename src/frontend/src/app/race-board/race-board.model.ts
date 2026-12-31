import type {CircuitLayout} from './circuit-layouts';
import type {Highlight,HighlightReel} from './highlights.model';
import type {PitState} from '../race/public-car';

/** The public timing fields the board may read for one car; nothing private or simulated. */
export interface BoardCarInput {driverId:string;name:string;code:string;colour:string;position:number;completedLaps:number;progress:number;pitState:PitState}
/** `reelLive` is true while the outcome behind `reel` is still playing on the shared screens. */
export interface RaceBoardInput {sessionId:string;trackId:string|null;image?:string|null;circuit:string;totalLaps:number;finished:boolean;cars:readonly BoardCarInput[];reel?:HighlightReel|null;reelLive?:boolean}
export type BoardCarState='grid'|'on-track'|'pit-lane'|'retired'|'finished';
/** A car as drawn: `point` is null when the car is off the board, as a retired car is. */
export interface BoardCar {driverId:string;name:string;code:string;colour:string;state:BoardCarState;label:string;point:readonly [number,number]|null;highlighted:boolean}

/** Side of a drawn car box in the layout's unit square. */
export const carSize=.035;
// Straight-line distance between neighbouring grid slots, and between finished cars lined up behind the line: two car
// lengths, so boxes never touch even where the loop bends.
const slotGap=carSize*2;
const slotStep=.0005;
const slots=new WeakMap<CircuitLayout,{points:[number,number][];back:number}>();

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

/** The grid slot `index` places behind the start/finish line, counting from pole at 0. */
function slotPoint(layout:CircuitLayout,index:number):[number,number]{
 const placed=slots.get(layout)??{points:[pointAt(layout,0)],back:0};slots.set(layout,placed);
 while(placed.points.length<=index){
  placed.back+=slotStep;
  const point=pointAt(layout,-placed.back),last=placed.points[placed.points.length-1];
  if(Math.hypot(point[0]-last[0],point[1]-last[1])>=slotGap)placed.points.push(point);
 }
 return placed.points[index];
}
/** The point a fraction `t` of the way from pit entry to pit exit. */
export function pitPoint(layout:CircuitLayout,t:number):[number,number]{const [entry,exit]=layout.pitLane;return [entry[0]+(exit[0]-entry[0])*t,entry[1]+(exit[1]-entry[1])*t];}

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
  if(state==='grid'||state==='finished')point=slotPoint(layout,car.position-1);
  else if(state==='on-track')point=pointAt(layout,car.progress);
  else if(state==='pit-lane')point=pitPoint(layout,(pitting.indexOf(car)+1)/(pitting.length+1));
  return {driverId:car.driverId,name:car.name,code:car.code,colour:car.colour,state,point,label:'P'+car.position+' · '+car.name+' · '+describe[state](car,input.totalLaps),highlighted:false};
 });
}

const illustrative=(car:BoardCar,point:BoardCar['point']):BoardCar=>({...car,point,highlighted:true,label:car.label+' · illustrative'});

/**
 * The board during one highlight. There are no recorded positions between snapshots, so a car a highlight moves is
 * placed illustratively and labelled so; every other car keeps its exact published place. A pass moves no car: both
 * stay where the snapshot puts them and are marked and labelled instead.
 */
export function illustrate(cars:readonly BoardCar[],highlight:Highlight|null,layout:CircuitLayout):BoardCar[]{
 if(!highlight)return [...cars];
 const involved=new Set(highlight.cars),name=(id:string|undefined)=>cars.find(car=>car.driverId===id)?.name;
 return cars.map(car=>{
  if(!involved.has(car.driverId))return car;
  switch(highlight.kind){
   case 'start':return illustrative(car,slotPoint(layout,highlight.cars.indexOf(car.driverId)));
   case 'overtake':{
    const [passer,passed]=highlight.cars,other=name(car.driverId===passer?passed:passer);
    return {...car,highlighted:true,label:other?car.label+(car.driverId===passer?' · passing ':' · passed by ')+other:car.label};
   }
   case 'pit':return illustrative(car,pitPoint(layout,.5));
   case 'retirement':return illustrative(car,null);
   default:return {...car,highlighted:true};
  }
 });
}
