import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {circuitLayout,genericLayout} from '../../src/app/race-board/circuit-layouts';
import {boardCars,carSize,illustrate,type BoardCarInput,type RaceBoardInput} from '../../src/app/race-board/race-board.model';
import type {Highlight} from '../../src/app/race-board/highlights.model';

const cards=JSON.parse(readFileSync(resolve(__dirname,'../../../../.docs/data/f1_strategy_track_cards_2026.json'),'utf8')) as {tracks:{id:string}[]};
const layouts=[...cards.tracks.map(track=>circuitLayout(track.id)),genericLayout];
const car=(position:number,extra:Partial<BoardCarInput>={}):BoardCarInput=>({driverId:'d'+position,name:'Driver '+position,code:'D'+position,colour:'#ff8000',position,completedLaps:0,progress:0,pitState:'on-track',...extra});
const race=(cars:BoardCarInput[],finished=false):RaceBoardInput=>({sessionId:'s',trackId:null,circuit:'Test',totalLaps:10,finished,cars});

test('Grid and finish slots keep every car box clear of the next on every circuit',()=>{
 // A car box is carSize square; two boxes overlap when their centres are closer than its diagonal.
 const clear=carSize*Math.SQRT2;
 const grid=Array.from({length:22},(_,i)=>car(i+1));
 for(const layout of layouts)for(const finished of [false,true]){
  const points=boardCars(race(grid,finished),layout).map(placed=>placed.point!);
  for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++)
   expect(Math.hypot(points[i][0]-points[j][0],points[i][1]-points[j][1]),layout.name+' P'+(i+1)+'/P'+(j+1)).toBeGreaterThanOrEqual(clear);
 }
});

test('An overtake highlight cues both cars at their published places instead of moving the passer',()=>{
 const layout=genericLayout,cars=boardCars(race([car(1,{completedLaps:3,progress:.42}),car(2,{completedLaps:3,progress:.4}),car(3,{completedLaps:3,progress:.1})]),layout);
 const pass:Highlight={id:'h',kind:'overtake',atMs:0,lap:4,cars:['d1','d2'],text:'Driver 1 passes Driver 2'};
 const shown=illustrate(cars,pass,layout);
 expect(shown.map(c=>c.point)).toEqual(cars.map(c=>c.point));
 expect(shown.map(c=>c.highlighted)).toEqual([true,true,false]);
 expect(shown[0].label).toBe(cars[0].label+' · passing Driver 2');
 expect(shown[1].label).toBe(cars[1].label+' · passed by Driver 1');
 expect(shown.some(c=>c.label.includes('illustrative'))).toBe(false);
});
