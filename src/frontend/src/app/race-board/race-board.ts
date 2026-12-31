import {Component,DestroyRef,ElementRef,afterNextRender,computed,effect,inject,input,signal,untracked,viewChild} from '@angular/core';
import {circuitLayout} from './circuit-layouts';
import {boardCars,illustrate,type RaceBoardInput} from './race-board.model';
import {highlightLine,type Highlight} from './highlights.model';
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
  <section class="highlights" aria-label="Race highlights">
   <p class="highlight-status" role="status" aria-label="Highlight status">{{highlightStatus()}}</p>
   @if(playing()){<button type="button" (click)="skip()">Skip highlights</button>}@else if(board().reel?.highlights?.length){<button type="button" (click)="replay()">Replay highlights</button>}
   <ol aria-label="Highlight list">@for(highlight of shown();track highlight.id){<li [attr.data-kind]="highlight.kind" [attr.aria-current]="highlight===current()?'true':null">{{line(highlight)}}</li>}</ol>
  </section>
  <ol class="cars" [class.visually-hidden]="state()==='live'" aria-label="Cars on the board">@for(car of cars();track car.driverId){<li [style.--team-accent]="car.colour">{{car.label}}</li>}</ol>
 </section>`,
 styles:`.race-board{margin:0 0 20px;padding:12px;border:1px solid #394559;border-radius:12px;background:#121d2c}
  .status{margin:0 0 8px;font-size:.85rem;color:#c3ced9}
  canvas{display:block;width:100%;aspect-ratio:16/9;max-height:62vh;border-radius:8px;touch-action:none}
  .highlights{margin:8px 0}.highlights button{padding:4px 12px;border-radius:6px;border:1px solid #394559;background:#1b2a3f;color:#d8e3f2;font-weight:700}
  .highlight-status{margin:0 0 6px;font-weight:700;color:#ffd166}
  .highlights ol{margin:6px 0 0;padding:0;list-style:none}.highlights li{padding:3px 0;font-size:.95rem;color:#c4d2e4}.highlights li[aria-current]{color:#fff;font-weight:700}
  .cars{margin:0;padding:0;list-style:none;display:grid;grid-template-columns:repeat(auto-fill,minmax(16rem,1fr));gap:4px}
  .cars li{padding:2px 8px;border-left:4px solid var(--team-accent);font-size:.9rem}
  .visually-hidden{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}`})
export class RaceBoard {
 readonly board=input.required<RaceBoardInput>();
 readonly layout=computed(()=>circuitLayout(this.board().trackId));
 private readonly placed=computed(()=>boardCars(this.board(),this.layout()));
 /** Local playback of the current reel. Skip, replay and reduced motion change only this, never the race. */
 private readonly playback=signal<{key:string;clock:string;startedAt:number;ended:boolean;replay:boolean}|null>(null);
 private readonly now=signal(Date.now());private timer?:ReturnType<typeof setInterval>;
 readonly playing=computed(()=>{const reel=this.board().reel,run=this.playback();if(!reel||!run||run.ended)return false;
  return this.now()-run.startedAt<reel.durationMs&&(run.replay||!reel.timelineBound||!!this.board().reelLive);});
 readonly shown=computed<readonly Highlight[]>(()=>{const reel=this.board().reel,run=this.playback();if(!reel)return [];if(!this.playing()||!run)return reel.highlights;
  const elapsed=this.now()-run.startedAt;return reel.highlights.filter(highlight=>highlight.atMs<=elapsed);});
 readonly current=computed(()=>this.playing()?this.shown().at(-1)??null:null);
 readonly highlightStatus=computed(()=>{const reel=this.board().reel;if(!reel)return 'No highlights yet';
  return this.playing()?'Illustrative highlights · '+this.shown().length+' of '+reel.highlights.length+' shown · not exact positions':'Highlights complete · exact order from the timing tower';});
 readonly cars=computed(()=>{const progress=new Map(this.board().cars.map(car=>[car.driverId,car.progress]));return illustrate(this.placed(),this.current(),this.layout(),id=>progress.get(id)??0);});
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
  effect(()=>{const reel=this.board().reel,live=!!this.board().reelLive;untracked(()=>this.follow(reel?.key??null,reel?.clock??null,live));});
  effect(()=>{if(!this.playing())untracked(()=>this.stop());});
  destroyed.onDestroy(()=>clearInterval(this.timer));
 }
 line(highlight:Highlight){return highlightLine(highlight);}
 skip(){this.playback.update(run=>run&&{...run,ended:true});}
 replay(){const run=this.playback();if(run){this.playback.set({...run,startedAt:Date.now(),ended:false,replay:true});this.tick();}}
 /**
  * A new outcome starts its reel; one already over when first seen shows complete, so a reload never replays it.
  * A queued phase extends the reel on the same playback clock.
  */
 private follow(key:string|null,clock:string|null,live:boolean){
  const run=this.playback();
  if(!key||!clock){this.playback.set(null);return;}
  if(run?.key===key)return;
  if(run?.clock===clock)this.playback.set({...run,key,ended:run.ended&&!live,replay:false});
  else this.playback.set({key,clock,startedAt:Date.now(),ended:!live,replay:false});
  this.tick();
 }
 private tick(){clearInterval(this.timer);this.now.set(Date.now());this.timer=setInterval(()=>this.now.set(Date.now()),200);}
 private stop(){clearInterval(this.timer);this.timer=undefined;const run=this.playback();if(run&&!run.ended)this.playback.set({...run,ended:true,replay:false});}
 private fail(){this.scene?.dispose();this.scene=null;this.state.set('fallback');}
}
