import {Component,DestroyRef,ElementRef,afterNextRender,computed,effect,inject,input,signal,viewChild} from '@angular/core';
import {circuitLayout} from './circuit-layouts';
import {boardCars,type RaceBoardInput} from './race-board.model';
import type {RaceScene} from './race-scene';

function webglAvailable(){
 try{const canvas=document.createElement('canvas');return !!(canvas.getContext('webgl2')??canvas.getContext('webgl'));}catch{return false;}
}

/**
 * The shared display's stylised race board. The 3D scene is decoration over the car list, which
 * stays in the DOM so the race is still readable when graphics are unavailable.
 */
@Component({selector:'app-race-board',
 template:`<section class="race-board" aria-label="Race board" [attr.data-state]="state()">
  <p class="status" role="status" aria-label="Race board status">{{status()}}</p>
  @if(state()!=='fallback'){<canvas #canvas role="img" [attr.aria-label]="'Race board for '+board().circuit" [title]="layout().provenance"></canvas>}
  <ol class="cars" [class.visually-hidden]="state()==='live'" aria-label="Cars on the board">@for(car of cars();track car.driverId){<li [style.--team-accent]="car.colour">{{car.label}}</li>}</ol>
 </section>`,
 styles:`.race-board{margin:0 0 20px;padding:12px;border:1px solid #394559;border-radius:12px;background:#121d2c}
  .status{margin:0 0 8px;font-size:.85rem;color:#c3ced9}
  canvas{display:block;width:100%;aspect-ratio:16/9;max-height:62vh;border-radius:8px;touch-action:none}
  .cars{margin:0;padding:0;list-style:none;display:grid;grid-template-columns:repeat(auto-fill,minmax(16rem,1fr));gap:4px}
  .cars li{padding:2px 8px;border-left:4px solid var(--team-accent);font-size:.9rem}
  .visually-hidden{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}`})
export class RaceBoard {
 readonly board=input.required<RaceBoardInput>();
 readonly layout=computed(()=>circuitLayout(this.board().trackId));
 readonly cars=computed(()=>boardCars(this.board(),this.layout()));
 readonly state=signal<'loading'|'live'|'fallback'>(webglAvailable()?'loading':'fallback');
 readonly status=computed(()=>this.state()==='fallback'?'Race board graphics unavailable · the car list and timing tower show the race':this.state()==='loading'?'Loading race board':'Stylised '+this.layout().name+' layout · not to scale · positions from the timing tower');
 private readonly canvas=viewChild<ElementRef<HTMLCanvasElement>>('canvas');
 private scene:RaceScene|null=null;
 constructor(){
  const destroyed=inject(DestroyRef);let gone=false;
  destroyed.onDestroy(()=>{gone=true;this.scene?.dispose();this.scene=null;});
  const resize=()=>this.scene?.resize();
  afterNextRender(async()=>{
   const canvas=this.canvas()?.nativeElement;if(!canvas)return;
   try{
    const {RaceScene}=await import('./race-scene');if(gone)return;
    this.scene=new RaceScene(canvas,this.layout(),matchMedia('(prefers-reduced-motion: reduce)').matches,()=>this.fail());
    this.scene.update(this.cars());this.state.set('live');
    addEventListener('resize',resize);destroyed.onDestroy(()=>removeEventListener('resize',resize));
   }catch{this.fail();}
  });
  effect(()=>{const cars=this.cars();this.scene?.update(cars);});
 }
 private fail(){this.scene?.dispose();this.scene=null;this.state.set('fallback');}
}
