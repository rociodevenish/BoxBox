import {Component,computed,effect,inject,input,output,signal,untracked} from '@angular/core';
import {DriverCard} from './driver-card';
import {DriverCardViewModel,driverAttributeGroups} from './driver-card.model';
import {DetailViewSetting} from './detail-view';

export interface DockOption {value:string;label:string;range?:string;risk?:string;warning?:string}
export interface DockDecision {id:string;label:string;options:DockOption[];selected:string|null}
/** {@link detail} is the owner's own driver card, shown only in Full view. */
export interface DockCar {entryId:string;name:string;card:DriverCardViewModel;decisions:DockDecision[];detail?:DriverCardViewModel}
export interface DockCall {entryId:string;decisionId:string;value:string}

/** "Your call": the player's cars with only the decisions that apply, committed together. While {@link locked}, it shrinks to one line whose Change asks the owner to reopen it. */
@Component({selector:'app-call-dock',imports:[DriverCard],templateUrl:'./call-dock.html',styleUrl:'./call-dock.css'})
export class CallDock {
 readonly cars=input.required<DockCar[]>();
 /** Identifies the decision window; a new round discards choices made for the previous one. */
 readonly round=input('');
 /** Calls are saved and not being changed; the owner clears it on {@link change} and sets it again once a lock succeeds. */
 readonly locked=input(false);
 /** False where a lock is final, such as a race window that resolves on the last lock. */
 readonly changeable=input(true);readonly busy=input(false);readonly error=input('');
 readonly full=inject(DetailViewSetting).full;readonly groups=driverAttributeGroups;
 readonly lockCalls=output<DockCall[]>();readonly change=output<void>();
 private readonly choices=signal<Record<string,string>>({});
 readonly complete=computed(()=>this.cars().every(car=>car.decisions.every(decision=>!!this.choices()[this.key(car.entryId,decision.id)])));
 constructor(){
  let round:string|null=null;
  // Unlocked edits survive reloads caused by other teams; saved calls win once locked.
  effect(()=>{const cars=this.cars(),current=this.round();untracked(()=>{
   const keep=round===current&&!this.locked()?this.choices():{};round=current;
   this.choices.set(Object.fromEntries(cars.flatMap(car=>car.decisions.map(d=>[this.key(car.entryId,d.id),keep[this.key(car.entryId,d.id)]??d.selected] as const)).filter((entry):entry is readonly [string,string]=>!!entry[1])));
  });});
 }
 /** Older saved cards carry no headline groups; Full then leads with the detailed attributes. */
 rated(card:DriverCardViewModel){return this.groups.some(group=>card.attributes[group]!==null);}
 key(entryId:string,decisionId:string){return entryId+'|'+decisionId;}
 chosen(entryId:string,decisionId:string){return this.choices()[this.key(entryId,decisionId)]??null;}
 choose(entryId:string,decisionId:string,value:string){this.choices.update(all=>({...all,[this.key(entryId,decisionId)]:value}));}
 lock(){if(!this.complete()||this.busy())return;this.lockCalls.emit(this.cars().flatMap(car=>car.decisions.map(d=>({entryId:car.entryId,decisionId:d.id,value:this.chosen(car.entryId,d.id)!}))));}
}
