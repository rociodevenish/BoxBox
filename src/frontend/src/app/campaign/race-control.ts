import {Component,input,output,signal} from '@angular/core';
import {NgTemplateOutlet} from '@angular/common';
/** One host decision. The bailout lets AI complete what the waiting players have not, then proceeds; a gate without a label offers only the bailout. */
export interface RaceControlGate {label:string|null;ready:boolean;waitingOn:number;bailout:string|null;status?:string}
export interface RaceControlInvite {joinCode:string;joinUrl:string}
/** Host-only strip on the Pit Wall: the next gate, plus nudges and invites. On a phone everything except the gate folds into More. */
@Component({selector:'app-race-control',imports:[NgTemplateOutlet],templateUrl:'./race-control.html',styleUrl:'./race-control.css'})
export class RaceControl {
 readonly gate=input<RaceControlGate|null>(null);readonly idle=input<{teamId:string;name:string}[]>([]);readonly approvals=input<{teamId:string;name:string}[]>([]);readonly invite=input<RaceControlInvite|null>(null);readonly busy=input(false);
 /** Whether playback is paused; null when nothing is playing that could pause. */
 readonly paused=input<boolean|null>(null);
 readonly proceed=output<void>();readonly bailout=output<void>();readonly nudge=output<string>();readonly approve=output<string>();readonly pause=output<boolean>();
 private readonly phone=matchMedia('(max-width: 600px)');readonly compact=signal(this.phone.matches);
 constructor(){const sync=()=>this.compact.set(this.phone.matches);this.phone.addEventListener('change',sync);}
 waiting(gate:RaceControlGate){return gate.status??(gate.ready?'All players are Final-Ready':'Waiting on '+gate.waitingOn+' '+(gate.waitingOn===1?'player':'players'));}
}
