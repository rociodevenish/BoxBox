import {Engine} from '@babylonjs/core/Engines/engine';
import {Scene} from '@babylonjs/core/scene';
import {ArcRotateCamera} from '@babylonjs/core/Cameras/arcRotateCamera';
import {HemisphericLight} from '@babylonjs/core/Lights/hemisphericLight';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {Color3,Color4} from '@babylonjs/core/Maths/math.color';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial';
import {CreateTube} from '@babylonjs/core/Meshes/Builders/tubeBuilder';
import {CreateBox} from '@babylonjs/core/Meshes/Builders/boxBuilder';
import type {Mesh} from '@babylonjs/core/Meshes/mesh';
import type {CircuitLayout} from './circuit-layouts';
import {carSize,type BoardCar} from './race-board.model';
import {QualityGovernor,type BoardQuality} from './quality';

// World units across the unit-square layout.
const size=20;
const world=([x,y]:readonly [number,number])=>new Vector3((x-.5)*size,0,(y-.5)*size);

/**
 * The Babylon.js scene behind the race board. It only draws positions it is given. It reports each lower
 * quality tier it settles on; at 'fallback' the board drops the scene.
 */
export class BoardRenderer {
 private readonly engine:Engine;private readonly scene:Scene;
 private readonly cars=new Map<string,{mesh:Mesh;target:Vector3}>();
 private reducedMotion:boolean;private reducedTier=false;
 private get snap(){return this.reducedMotion||this.reducedTier;}
 constructor(canvas:HTMLCanvasElement,layout:CircuitLayout,reducedMotion:boolean,lost:()=>void,quality:(tier:BoardQuality)=>void=()=>{}){
  this.reducedMotion=reducedMotion;
  this.engine=new Engine(canvas,true,{preserveDrawingBuffer:false,stencil:false,failIfMajorPerformanceCaveat:false});
  this.engine.onContextLostObservable.add(lost);
  const scene=this.scene=new Scene(this.engine);scene.clearColor=new Color4(.07,.11,.17,1);
  const camera=new ArcRotateCamera('board',-Math.PI/2,.6,size*1.05,new Vector3(0,0,-1.2),scene);camera.inputs.clear();
  new HemisphericLight('sky',new Vector3(0,1,0),scene).intensity=1.1;
  const asphalt=new StandardMaterial('asphalt',scene);asphalt.diffuseColor=new Color3(.32,.36,.42);asphalt.specularColor=Color3.Black();
  const loop=layout.loop.map(world);
  const track=CreateTube('track',{path:[...loop,loop[0],loop[1]],radius:.35,tessellation:8},scene);track.scaling.y=.15;track.material=asphalt;
  const pit=CreateTube('pit-lane',{path:layout.pitLane.map(world),radius:.18,tessellation:6},scene);pit.scaling.y=.15;pit.material=asphalt;
  const line=CreateBox('start-line',{width:.12,height:.05,depth:1},scene);line.position=world(layout.loop[0]);line.position.y=.08;
  const white=new StandardMaterial('line',scene);white.emissiveColor=Color3.White();line.material=white;
  scene.onBeforeRenderObservable.add(()=>{for(const car of this.cars.values())car.mesh.position=this.snap?car.target.clone():Vector3.Lerp(car.mesh.position,car.target,.12);});
  const governor=new QualityGovernor(performance.now());
  scene.onAfterRenderObservable.add(()=>{
   const tier=governor.frame(performance.now());if(!tier)return;
   if(tier==='reduced'){this.engine.setHardwareScalingLevel(2);this.reducedTier=true;}
   quality(tier);
  });
  this.engine.runRenderLoop(()=>scene.render());
 }
 /** Cars jump straight to their places when on, and glide when off. */
 setReducedMotion(on:boolean){this.reducedMotion=on;}
 update(cars:readonly BoardCar[]){
  const shown=new Set<string>();
  for(const car of cars){
   if(!car.point)continue;shown.add(car.driverId);
   const target=world(car.point);target.y=.3;
   let drawn=this.cars.get(car.driverId);
   if(!drawn){
    const mesh=CreateBox('car-'+car.driverId,{width:carSize*size,height:.3,depth:carSize*size},this.scene),paint=new StandardMaterial('paint-'+car.driverId,this.scene);
    paint.diffuseColor=Color3.FromHexString(/^#[0-9a-f]{6}$/i.test(car.colour)?car.colour:'#9aa5b1');paint.emissiveColor=paint.diffuseColor.scale(.35);mesh.material=paint;mesh.position=target.clone();
    drawn={mesh,target};this.cars.set(car.driverId,drawn);
   }
   drawn.target=target;
   // A highlight raises the car rather than widening it, so marked cars on the grid still never touch.
   drawn.mesh.scaling.y=car.highlighted?2.5:1;
  }
  for(const [id,car] of this.cars)if(!shown.has(id)){car.mesh.dispose();this.cars.delete(id);}
 }
 resize(){this.engine.resize();}
 dispose(){this.engine.stopRenderLoop();this.scene.dispose();this.engine.dispose();}
}
