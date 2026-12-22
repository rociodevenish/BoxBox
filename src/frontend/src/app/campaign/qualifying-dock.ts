import {Component,computed,input,signal} from '@angular/core';
import {CardImage,portraitUrl} from '../ui/content-card.model';
import {identityCard} from '../ui/driver-card.model';
import {CallDock,DockCall,DockCar} from '../ui/call-dock';
import {TeamDock} from './team-dock';
interface Driver {entryId:string;name:string;slug:string;image?:CardImage|null}
interface OptionOutlook {approach:string;bestPosition:number;likelyPosition:number;worstPosition:number;mistakePercent:number;warning?:string}
interface TeamSnapshot {teamId:string;revision:number;assignmentRevision:number;session:string;lifecycle:string;locked:boolean;eligibleDrivers:Driver[];choices:{entryId:string;approach:string}[]|null;startingCompounds?:{entryId:string;compound:string}[]|null;outlook?:{entryId:string;options:OptionOutlook[]}[]}

/** Qualifying calls, then starting tyres, for one controlled team in the Pit Wall dock. */
@Component({selector:'app-qualifying-dock',imports:[CallDock],template:`@if(team();as state){<app-call-dock [cars]="cars()" [round]="state.session" [locked]="state.locked&&!changing()" [changeable]="state.session!==startTyres" [busy]="busy()" [error]="error()" (lockCalls)="lock($event)" (change)="changing.set(true)" />}@else if(error()){<p role="alert">{{error()}}</p>}`})
export class QualifyingDock extends TeamDock<TeamSnapshot> {
 /** Each legal starting compound with how it suits the observed conditions. */
 readonly tyres=input<{compound:string;assessment:string}[]>([]);
 readonly startTyres='StartTyres';
 readonly changing=signal(false);
 protected readonly unavailable='Qualifying unavailable.';
 readonly cars=computed<DockCar[]>(()=>{const state=this.team();if(!state)return [];return state.eligibleDrivers.map(driver=>({entryId:driver.entryId,name:driver.name,card:identityCard(driver.entryId,driver.name,portraitUrl(driver.image,driver.slug),driver.image?.objectPosition,this.numbers().get(driver.entryId)),decisions:state.session===this.startTyres?[{id:'compound',label:'Starting tyre',
  selected:state.startingCompounds?.find(choice=>choice.entryId===driver.entryId)?.compound??null,options:this.tyres().map(tyre=>({value:tyre.compound,label:tyre.compound,range:tyre.assessment}))}]:[{id:'approach',label:'Approach',
  selected:state.choices?.find(choice=>choice.entryId===driver.entryId)?.approach??null,
  options:(state.outlook?.find(car=>car.entryId===driver.entryId)?.options??[]).map(option=>({value:option.approach,label:option.approach,
   range:'P'+option.bestPosition+'–P'+option.worstPosition+' · likely P'+option.likelyPosition,risk:option.mistakePercent+'% mistake risk',warning:option.warning}))}]}));});
 async lock(calls:DockCall[]){
  const team=this.team();if(!team)return;const tyres=team.session===this.startTyres;
  await this.submit(tyres?'/starting-tyres':'/choices',{commandId:crypto.randomUUID(),session:team.session,revision:team.revision,assignmentRevision:team.assignmentRevision,
   choices:calls.map(call=>tyres?{entryId:call.entryId,compound:call.value}:{entryId:call.entryId,approach:call.value})},()=>this.changing.set(false));
 }
 protected path(){return '/api/lobbies/'+this.sessionId()+'/qualifying/teams/'+this.teamId();}
 protected older(previous:TeamSnapshot,next:TeamSnapshot){return previous.session===next.session&&next.revision<previous.revision;}
 protected override reset(){this.changing.set(false);}
 protected override accepted(previous:TeamSnapshot|null,next:TeamSnapshot){if(previous?.session!==next.session)this.changing.set(false);}
}
