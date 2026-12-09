import {Component,computed,effect,input,signal,untracked} from '@angular/core';
import type {User} from 'firebase/auth';
import {apiUrl} from '../api-url';
import {CardImage,portraitUrl} from '../ui/content-card.model';
import {identityCard} from '../ui/driver-card.model';
import {CallDock,DockCall,DockCar} from '../ui/call-dock';
interface Driver {entryId:string;name:string;slug:string;image?:CardImage|null}
interface OptionOutlook {approach:string;bestPosition:number;likelyPosition:number;worstPosition:number;mistakePercent:number;warning?:string}
interface TeamSnapshot {teamId:string;revision:number;assignmentRevision:number;session:string;lifecycle:string;locked:boolean;eligibleDrivers:Driver[];choices:{entryId:string;approach:string}[]|null;startingCompounds?:{entryId:string;compound:string}[]|null;outlook?:{entryId:string;options:OptionOutlook[]}[]}
class Failure extends Error {constructor(readonly status:number,message:string){super(message);}}

/** Qualifying calls, then starting tyres, for one controlled team in the Pit Wall dock. */
@Component({selector:'app-qualifying-dock',imports:[CallDock],template:`@if(team();as state){<app-call-dock [cars]="cars()" [round]="state.session" [locked]="state.locked&&!changing()" [changeable]="state.session!==startTyres" [busy]="busy()" [error]="error()" (lockCalls)="lock($event)" (change)="changing.set(true)" />}@else if(error()){<p role="alert">{{error()}}</p>}`})
export class QualifyingDock {
 readonly sessionId=input.required<string>();readonly teamId=input.required<string>();readonly device=input.required<string>();readonly user=input.required<User>();
 /** Public qualifying revision; any lock or window change moves it. */
 readonly revision=input(-1);
 /** Each legal starting compound with how it suits the observed conditions. */
 readonly tyres=input<{compound:string;assessment:string}[]>([]);
 readonly startTyres='StartTyres';
 readonly team=signal<TeamSnapshot|null>(null);readonly busy=signal(false);readonly error=signal('');readonly changing=signal(false);
 readonly cars=computed<DockCar[]>(()=>{const state=this.team();if(!state)return [];return state.eligibleDrivers.map(driver=>({entryId:driver.entryId,name:driver.name,card:identityCard(driver.entryId,driver.name,portraitUrl(driver.image,driver.slug),driver.image?.objectPosition),decisions:state.session===this.startTyres?[{id:'compound',label:'Starting tyre',
  selected:state.startingCompounds?.find(choice=>choice.entryId===driver.entryId)?.compound??null,options:this.tyres().map(tyre=>({value:tyre.compound,label:tyre.compound,range:tyre.assessment}))}]:[{id:'approach',label:'Approach',
  selected:state.choices?.find(choice=>choice.entryId===driver.entryId)?.approach??null,
  options:(state.outlook?.find(car=>car.entryId===driver.entryId)?.options??[]).map(option=>({value:option.approach,label:option.approach,
   range:'P'+option.bestPosition+'–P'+option.worstPosition+' · likely P'+option.likelyPosition,risk:option.mistakePercent+'% mistake risk',warning:option.warning}))}]}));});
 private generation=0;
 constructor(){effect(()=>{this.sessionId();this.teamId();this.device();this.user();untracked(()=>{this.generation++;this.team.set(null);this.changing.set(false);this.error.set('');void this.load();});});effect(()=>{this.revision();untracked(()=>{if(this.team()&&!this.busy())void this.load();});});}
 async lock(calls:DockCall[]){
  const team=this.team();if(!team||this.busy())return;const generation=this.generation;this.busy.set(true);this.error.set('');
  try{
   const tyres=team.session===this.startTyres,command={commandId:crypto.randomUUID(),session:team.session,revision:team.revision,assignmentRevision:team.assignmentRevision};
   await this.request(this.root()+(tyres?'/starting-tyres':'/choices')+'?deviceId='+encodeURIComponent(this.device()),{...command,choices:calls.map(call=>tyres?{entryId:call.entryId,compound:call.value}:{entryId:call.entryId,approach:call.value})});
   if(generation!==this.generation)return;this.changing.set(false);await this.load(generation);
  }catch(error){if(generation!==this.generation)return;this.error.set(error instanceof Failure&&error.status<500?error.message:'Not confirmed by the server. Lock calls again.');if(error instanceof Failure&&error.status===409)await this.load(generation);}
  finally{if(generation===this.generation)this.busy.set(false);}
 }
 private async load(generation=this.generation){
  try{const state=await this.request<TeamSnapshot>(this.root()+'?deviceId='+encodeURIComponent(this.device()));if(generation!==this.generation)return;const previous=this.team();if(previous&&previous.session===state.session&&state.revision<previous.revision)return;if(previous?.session!==state.session)this.changing.set(false);this.team.set(state);}
  catch(error){if(generation===this.generation)this.error.set(error instanceof Error?error.message:'Qualifying unavailable.');}
 }
 private root(){return '/api/lobbies/'+this.sessionId()+'/qualifying/teams/'+this.teamId();}
 private async request<T>(path:string,input?:unknown):Promise<T>{const response=await fetch(apiUrl(path),{cache:'no-store',method:input===undefined?'GET':'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+await this.user().getIdToken()},body:input===undefined?undefined:JSON.stringify(input)});const result=await response.json();if(!response.ok)throw new Failure(response.status,result.message??'Qualifying unavailable.');return result;}
}
