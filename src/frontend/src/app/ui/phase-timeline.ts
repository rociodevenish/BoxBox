import {Component,OnDestroy,computed,effect,input,output,signal} from '@angular/core';
import {apiUrl} from '../api-url';

export interface PhaseTimelineEvent {atMs:number;lap:number|null;kind:string;cars:string[];text:string;spotlight?:boolean;holdMs?:number}
export interface PhaseTimeline {phase:string;laps:number[];startsAtUtc:string;durationMs:number;events:PhaseTimelineEvent[];pausedAtUtc?:string|null;result:{classification:unknown[];revealedCalls:{teamId:string;entryId:string;call:string}[]}}

/** Plays a server phase timeline at the shared offset now − startsAt, so every screen shows the same moment. */
@Component({selector:'app-phase-timeline',template:`
 @if(timeline();as phase){<section class="phase-timeline" [attr.aria-label]="phase.phase+' playback'" [attr.data-state]="paused()?'paused':replaying()?'replay':live()?'live':'ended'">
  <p class="status">@if(paused()){<span>Paused · {{phase.phase}}</span>}@else if(replaying()){<span>Replay · {{phase.phase}}</span>}@else if(live()){<span class="pulse" aria-hidden="true"></span><span>Live · {{phase.phase}}</span>}@else{<span>{{phase.phase}} playback complete</span>}@if(lap();as current){<span class="lap" aria-label="Current lap">{{current}}</span>}</p>
  @if(synced()&&controls()){<div class="replay">@if(replaying()){<button type="button" (click)="jumpToLive()">Jump to live</button>}@else{<button type="button" (click)="replay()" [disabled]="sharedOffset()<=0">Replay</button>}</div>}
  <div class="spotlight" role="status" aria-live="assertive" aria-label="Spotlight">@if(spotlight();as moment){<strong [attr.data-kind]="moment.kind" [class.own]="mine(moment)">{{moment.text}}</strong>}</div>
  <ol class="feed" role="log" aria-label="Phase feed">@for(event of feed();track event.atMs){<li [attr.data-kind]="event.kind" [class.spotlit]="event.spotlight" [class.own]="mine(event)">{{event.text}}</li>}</ol>
 </section>}
 `,styles:[`.phase-timeline{margin:0 0 24px;padding:16px 20px;border:1px solid #394559;border-radius:12px;background:#121d2c}.status{margin:0 0 12px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;font-size:.8rem;color:#d8e3f2;display:flex;align-items:center;gap:8px}.lap{margin-left:auto;color:#ffd166}.replay{margin:0 0 8px}.replay button{padding:4px 12px;border-radius:6px;border:1px solid #394559;background:#1b2a3f;color:#d8e3f2;font-weight:700}.pulse{width:10px;height:10px;border-radius:50%;background:#ff4d5e;animation:pulse 1.2s ease-in-out infinite}.spotlight{min-height:56px;display:flex;align-items:center}.spotlight strong{display:block;width:100%;padding:12px 16px;border-radius:8px;background:#7a1f2b;color:#fff;font-size:1.15rem;animation:arrive .35s ease-out}.spotlight strong[data-kind=incident],.spotlight strong[data-kind=retirement]{background:#6b4a12}.feed{list-style:none;margin:12px 0 0;padding:0;max-height:320px;overflow-y:auto;display:flex;flex-direction:column-reverse}.feed li{padding:6px 0;border-top:1px solid #26344a;font-size:.9rem;color:#c4d2e4;overflow-wrap:anywhere}.feed li[data-kind=pace]{color:#85e3ce}.feed li.spotlit{color:#fff;font-weight:700}.feed li.own{padding-left:10px;border-left:3px solid #85e3ce;background:#183534}.spotlight strong.own{box-shadow:inset 6px 0 #85e3ce}@keyframes pulse{50%{opacity:.25}}@keyframes arrive{from{transform:translateY(-6px);opacity:0}}@media(prefers-reduced-motion:reduce){.pulse,.spotlight strong{animation:none}}`]})
export class PhaseTimelineView implements OnDestroy {
 readonly timeline=input<PhaseTimeline|null>();readonly sessionId=input<string>();
 /** A shared screen such as the TV only watches, so it gets no replay controls. */
 readonly controls=input(true);
 /** Entry ids of the viewer's own cars; a shared screen passes none. */
 readonly ownCars=input<string[]>([]);
 /** Emits the timeline's startsAtUtc once playback has ended on the shared clock. */
 readonly ended=output<string>();private endedKey='';
 private readonly now=signal(Date.now());private readonly skewMs=signal(0);private timer?:ReturnType<typeof setInterval>;private calibrated='';protected readonly synced=signal(false);
 private readonly replayFrom=signal<number|null>(null);
 // Until the server clock is known, show nothing rather than a feed at the wrong moment.
 /** The offset every device shares. A host pause freezes it at pausedAt. */
 readonly sharedOffset=computed(()=>{const phase=this.timeline();if(!phase||!this.synced())return -1;
  return phase.pausedAtUtc?Date.parse(phase.pausedAtUtc)-Date.parse(phase.startsAtUtc):this.now()+this.skewMs()-Date.parse(phase.startsAtUtc);});
 /** A local replay runs on this device only and never passes the shared offset. */
 readonly offset=computed(()=>{const shared=this.sharedOffset(),from=this.replayFrom();return from===null?shared:Math.min(shared,this.now()-from);});
 readonly replaying=computed(()=>this.replayFrom()!==null);
 readonly live=computed(()=>{const phase=this.timeline();return !!phase&&this.sharedOffset()<phase.durationMs;});
 readonly paused=computed(()=>!!this.timeline()?.pausedAtUtc&&this.live());
 readonly feed=computed(()=>(this.timeline()?.events??[]).filter(event=>event.atMs<=this.offset()));
 readonly lap=computed(()=>[...this.feed()].reverse().find(event=>event.kind==='lap')?.text??null);
 readonly spotlight=computed(()=>[...this.feed()].reverse().find(event=>event.spotlight&&this.offset()<event.atMs+(event.holdMs??0))??null);
 constructor(){effect(()=>{const phase=this.timeline(),id=this.sessionId();if(!phase||!id)return;const key=id+'|'+phase.startsAtUtc;if(key===this.calibrated)return;this.calibrated=key;this.synced.set(false);void this.calibrate(id);});
  effect(()=>{const phase=this.timeline();if(phase&&this.synced()&&!this.live()&&this.endedKey!==phase.startsAtUtc){this.endedKey=phase.startsAtUtc;this.ended.emit(phase.startsAtUtc);}});}
 mine(event:PhaseTimelineEvent){const own=this.ownCars();return event.cars.some(car=>own.includes(car));}
 ngOnDestroy(){clearInterval(this.timer);}
 replay(){this.replayFrom.set(Date.now());this.play();}
 jumpToLive(){this.replayFrom.set(null);}
 private play(){clearInterval(this.timer);this.now.set(Date.now());this.timer=setInterval(()=>{const now=Date.now();this.now.set(now);const from=this.replayFrom();
  if(from!==null&&now-from>=this.sharedOffset())this.replayFrom.set(null);if(!this.live()&&!this.replaying())clearInterval(this.timer);},200);}
 /** Device clocks drift; the server's clock is the shared reference for startsAt. */
 private async calibrate(id:string){
  try{const sent=Date.now();const response=await fetch(apiUrl('/api/lobbies/'+id+'/phase-timeline'));if(!response.ok)throw new Error();const position=await response.json() as {serverTimeUtc:string};
   const received=Date.now();this.skewMs.set(Date.parse(position.serverTimeUtc)-(sent+received)/2);}catch{/* Device clock remains the fallback. */}
  this.synced.set(true);this.play();
 }
}
