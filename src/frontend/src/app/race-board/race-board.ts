import {Component,DestroyRef,ElementRef,afterNextRender,computed,effect,inject,input,signal,untracked,viewChild} from '@angular/core';
import {circuitLayout} from './circuit-layouts';
import {boardCars,illustrate,type RaceBoardInput} from './race-board.model';
import {highlightLine,type Highlight} from './highlights.model';
import type {BoardRenderer} from './board-renderer';
import type {BoardQuality} from './quality';
import {measureServerSkew,sharedOffset} from '../ui/server-clock';

function webglAvailable(){
 try{const canvas=document.createElement('canvas');return !!(canvas.getContext('webgl2')??canvas.getContext('webgl'));}catch{return false;}
}

/**
 * The shared display's stylised race board. The 3D scene is decoration over the car list, which
 * stays in the DOM so the race is still readable when graphics are unavailable.
 */
/** One screen's progress through a reel: when it started here, and whether the viewer skipped it or is replaying it. */
interface ReelPlayback {key:string;clock:string;startedAt:number;skipped:boolean;replayFrom:number|null}

@Component({selector:'app-race-board',
 template:`<section class="race-board" aria-label="Race board" [attr.data-state]="state()" [attr.data-quality]="quality()" [attr.data-motion]="reducedMotion()?'reduced':'full'">
  <p class="status" role="status" aria-label="Race board status">{{status()}}</p>
  @if(state()!=='fallback'){<canvas #canvas role="img" [attr.aria-label]="'Race board for '+board().circuit" [title]="layout().provenance"></canvas>}
  @else if(board().image&&failedImage()!==board().image){<img class="reference" [src]="board().image" [alt]="'Circuit reference image of '+board().circuit+' · not the race board'" (error)="failedImage.set(board().image??null)">}
  <section class="highlights" aria-label="Race highlights">
   <p class="highlight-status" role="status" aria-label="Highlight status">{{highlightStatus()}}</p>
   @if(playing()){<button type="button" (click)="skip()">Skip highlights</button>}@else if(board().reel?.highlights?.length){<button type="button" (click)="replay()">Replay highlights</button>}
   <ol aria-label="Highlight list">@for(highlight of shown();track highlight.id){<li [attr.data-kind]="highlight.kind" [attr.aria-current]="highlight===current()?'true':null">{{line(highlight)}}</li>}</ol>
  </section>
  <ol class="cars" [class.visually-hidden]="state()==='live'" aria-label="Cars on the board">@for(car of cars();track car.driverId){<li [style.--team-accent]="car.colour">{{car.label}}</li>}</ol>
 </section>`,
 styles:`.race-board{margin:0 0 20px;padding:12px;border:1px solid #394559;border-radius:12px;background:#121d2c}
  .status{margin:0 0 8px;font-size:.85rem;color:#c3ced9}
  .reference{display:block;max-width:min(100%,40rem);max-height:40vh;margin:0 auto 8px;border-radius:8px;object-fit:contain}
  canvas{display:block;width:100%;aspect-ratio:16/9;max-height:62vh;border-radius:8px;touch-action:none}
  .highlights{margin:8px 0}.highlights button{padding:4px 12px;border-radius:6px;border:1px solid #394559;background:#1b2a3f;color:#d8e3f2;font-weight:700}
  .highlight-status{margin:0 0 6px;font-weight:700;color:#ffd166}
  .highlights ol{margin:6px 0 0;padding:0;list-style:none}.highlights li{padding:3px 0;font-size:.95rem;color:#c4d2e4}.highlights li[aria-current]{color:#fff;font-weight:700}
  .cars{margin:0;padding:0;list-style:none;display:grid;grid-template-columns:repeat(auto-fill,minmax(16rem,1fr));gap:4px}
  .cars li{padding:2px 8px;border-left:4px solid var(--team-accent);font-size:.9rem}
  @media(min-width:1400px){
   .race-board{display:grid;grid-template-columns:minmax(0,1fr) 20rem;column-gap:16px;align-items:start}
   .status,.cars{grid-column:1/-1}canvas,.reference{grid-column:1}canvas{max-height:50vh}.highlights{grid-column:2;margin:0}
  }
  .visually-hidden{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}`})
export class RaceBoard {
 readonly board=input.required<RaceBoardInput>();
 readonly layout=computed(()=>circuitLayout(this.board().trackId));
 private readonly placed=computed(()=>boardCars(this.board(),this.layout()));
 /**
  * This screen's view of the current reel. A shared-clock reel takes its position from the server, so a reload or
  * reconnect resumes where every screen is; skip and replay change only this, never the race.
  */
 private readonly playback=signal<ReelPlayback|null>(null);
 /** The viewer's reduced-motion preference, followed live: on, cars jump to their places instead of gliding. */
 readonly reducedMotion=signal(false);
 private readonly now=signal(Date.now());private timer?:ReturnType<typeof setInterval>;
 /** Server minus device clock for the reel's shared clock; null until measured. */
 private readonly skew=signal<{clock:string;ms:number}|null>(null);
 /** True while a shared-clock reel waits for its first server clock reading, so it shows no moment yet rather than a wrong one. */
 private readonly syncing=computed(()=>{const reel=this.board().reel,run=this.playback();return !!reel?.startsAtUtc&&!reel.pausedAtUtc&&!!run&&!run.skipped&&run.replayFrom===null&&this.skew()?.clock!==reel.startsAtUtc;});
 private readonly elapsed=computed(()=>{const reel=this.board().reel,run=this.playback(),now=this.now();if(!reel||!run)return null;
  if(run.replayFrom!==null)return now-run.replayFrom;
  if(!reel.startsAtUtc)return now-run.startedAt;
  if(reel.pausedAtUtc)return sharedOffset(reel.startsAtUtc,reel.pausedAtUtc,now,0);
  const skew=this.skew();return skew?.clock===reel.startsAtUtc?sharedOffset(reel.startsAtUtc,null,now,skew.ms):null;});
 readonly playing=computed(()=>{const reel=this.board().reel,run=this.playback(),elapsed=this.elapsed();if(!reel||!run||elapsed===null||elapsed>=reel.durationMs)return false;
  return run.replayFrom!==null||(!run.skipped&&(!reel.timelineBound||!!this.board().reelLive));});
 readonly shown=computed<readonly Highlight[]>(()=>{const reel=this.board().reel,elapsed=this.elapsed();if(!reel)return [];if(this.syncing())return [];if(!this.playing())return reel.highlights;
  return reel.highlights.filter(highlight=>highlight.atMs<=elapsed!);});
 readonly current=computed(()=>this.playing()?this.shown().at(-1)??null:null);
 readonly highlightStatus=computed(()=>{const reel=this.board().reel;if(!reel)return 'No highlights yet';
  if(this.syncing())return 'Loading highlights';
  return this.playing()?'Illustrative highlights · '+this.shown().length+' of '+reel.highlights.length+' shown · not exact positions':'Highlights complete · exact order from the timing tower';});
 readonly cars=computed(()=>illustrate(this.placed(),this.current(),this.layout()));
 /** The circuit image that failed to load, so a broken picture is dropped and the car list carries on alone. */
 readonly failedImage=signal<string|null>(null);
 readonly state=signal<'loading'|'live'|'fallback'>(webglAvailable()?'loading':'fallback');
 readonly status=computed(()=>this.state()==='fallback'?'Race board graphics unavailable · the car list and timing tower show the race':this.state()==='loading'?'Loading race board':'Stylised '+this.layout().name+' layout · not to scale · positions from the timing tower'+(this.quality()==='reduced'?' · reduced graphics':''));
 private readonly tier=signal<BoardQuality>('full');
 /** The graphics tier this screen settled on; a board without its scene is always 'fallback'. */
 readonly quality=computed<BoardQuality>(()=>this.state()==='fallback'?'fallback':this.tier());
 private readonly canvas=viewChild<ElementRef<HTMLCanvasElement>>('canvas');
 private renderer:BoardRenderer|null=null;
 constructor(){
  const destroyed=inject(DestroyRef);let gone=false;
  destroyed.onDestroy(()=>{gone=true;this.renderer?.dispose();this.renderer=null;});
  const resize=()=>this.renderer?.resize();
  const motion=matchMedia('(prefers-reduced-motion: reduce)'),reduce=()=>this.reducedMotion.set(motion.matches);
  this.reducedMotion.set(motion.matches);motion.addEventListener('change',reduce);destroyed.onDestroy(()=>motion.removeEventListener('change',reduce));
  afterNextRender(async()=>{
   const canvas=this.canvas()?.nativeElement;if(!canvas)return;
   try{
    const {BoardRenderer}=await import('./board-renderer');if(gone)return;
    this.renderer=new BoardRenderer(canvas,this.layout(),this.reducedMotion(),()=>this.fail(),tier=>tier==='fallback'?this.fail():this.tier.set(tier));
    this.renderer.update(this.cars());this.state.set('live');
    addEventListener('resize',resize);destroyed.onDestroy(()=>removeEventListener('resize',resize));
   }catch{this.fail();}
  });
  effect(()=>{const cars=this.cars();this.renderer?.update(cars);});
  effect(()=>{const reduced=this.reducedMotion();this.renderer?.setReducedMotion(reduced);});
  effect(()=>{const reel=this.board().reel;untracked(()=>this.follow(reel?.key??null,reel?.clock??null,!!this.board().reelLive));});
  effect(()=>{const id=this.board().sessionId,startsAt=this.board().reel?.startsAtUtc;if(startsAt)untracked(()=>void this.calibrate(id,startsAt));});
  effect(()=>{const active=this.playing()||this.syncing();untracked(()=>active?this.tick():this.halt());});
  destroyed.onDestroy(()=>this.halt());
 }
 line(highlight:Highlight){return highlightLine(highlight);}
 skip(){this.playback.update(run=>run&&{...run,skipped:true,replayFrom:null});}
 replay(){this.now.set(Date.now());this.playback.update(run=>run&&{...run,replayFrom:Date.now()});}
 /**
  * A new outcome replaces whatever reel was queued before it. One without a shared clock that is already over when
  * first seen shows complete, so a reload never replays it. A queued phase extends the reel on the same clock.
  */
 private follow(key:string|null,clock:string|null,live:boolean){
  const run=this.playback();this.now.set(Date.now());
  if(!key||!clock){this.playback.set(null);return;}
  if(run?.key===key)return;
  if(run?.clock===clock)this.playback.set({...run,key,skipped:run.skipped&&!live,replayFrom:null});
  else this.playback.set({key,clock,startedAt:Date.now(),skipped:!live,replayFrom:null});
 }
 private async calibrate(sessionId:string,startsAtUtc:string){
  if(this.skew()?.clock===startsAtUtc)return;
  const ms=await measureServerSkew(sessionId);
  // The device clock is the fallback, as for the Phase Timeline.
  if(this.board().reel?.startsAtUtc===startsAtUtc){this.skew.set({clock:startsAtUtc,ms:ms??0});this.now.set(Date.now());}
 }
 private tick(){if(this.timer)return;this.now.set(Date.now());this.timer=setInterval(()=>{const now=Date.now();this.now.set(now);const run=this.playback();if(run?.replayFrom!=null&&now-run.replayFrom>=(this.board().reel?.durationMs??0))this.playback.set({...run,replayFrom:null});},200);}
 private halt(){clearInterval(this.timer);this.timer=undefined;}
 private fail(){this.renderer?.dispose();this.renderer=null;this.state.set('fallback');}
}
