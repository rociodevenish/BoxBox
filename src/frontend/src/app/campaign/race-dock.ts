import {Component,computed,effect,input,signal,untracked} from '@angular/core';
import type {User} from 'firebase/auth';
import {apiUrl} from '../api-url';
import {FrozenDriver,imageUrl} from '../ui/content-card.model';
import {CallDock,DockCall,DockCar,DockDecision} from '../ui/call-dock';
import portraits from '../../../public/portraits/manifest.json';
interface Car {driverId:string;compound:string;tyreAge:number;inPits:boolean;stopQueued:boolean;battleOptions:string[];card?:FrozenDriver|null;safetyCar?:{status:string;canPit:boolean}|null}
interface PlanCar {driverId:string;pace?:string;pit:string;compound:string|null;battle?:string}
interface TeamSnapshot {teamId:string;phase:number;revision:number;commandRevision:number;lifecycle:string;windowKind?:string|null;wetTyresEnabled?:boolean|null;controlStatus?:{mode:string}|null;cars:Car[];confirmedPlan:{cars:PlanCar[]}|null}
class Failure extends Error {constructor(readonly status:number,message:string){super(message);}}
const stayOut='Stay out';

/** Race calls for one controlled team in the Pit Wall dock. */
@Component({selector:'app-race-dock',imports:[CallDock],template:`@if(team();as state){@if(cars().length){<app-call-dock [cars]="cars()" [round]="round()" [locked]="!!state.confirmedPlan" [changeable]="false" [busy]="busy()" [error]="error()" (lockCalls)="lock($event)" />}}@else if(error()){<p role="alert">{{error()}}</p>}`})
export class RaceDock {
 readonly sessionId=input.required<string>();readonly teamId=input.required<string>();readonly device=input.required<string>();readonly user=input.required<User>();
 /** Public race revision; any lock or window change moves it. */
 readonly revision=input(-1);
 /** Under a safety car a weather window only accepts Conserve and Neutral. */
 readonly safetyCarActive=input(false);
 readonly team=signal<TeamSnapshot|null>(null);readonly busy=signal(false);readonly error=signal('');
 readonly round=computed(()=>{const state=this.team();return state?state.phase+'|'+(state.windowKind??''):'';});
 readonly cars=computed<DockCar[]>(()=>{const state=this.team();if(!state||state.lifecycle!=='awaiting-decisions'||(state.controlStatus&&state.controlStatus.mode!=='Human'))return [];
  return this.eligible(state).map(car=>({entryId:car.driverId,name:car.card?.name??car.driverId,portrait:this.portrait(car),decisions:this.decisions(state,car)}));});
 private generation=0;
 constructor(){effect(()=>{this.sessionId();this.teamId();this.device();this.user();untracked(()=>{this.generation++;this.team.set(null);this.error.set('');void this.load();});});effect(()=>{this.revision();untracked(()=>{if(this.team()&&!this.busy())void this.load();});});}
 async lock(calls:DockCall[]){
  const team=this.team();if(!team||this.busy())return;const generation=this.generation;this.busy.set(true);this.error.set('');
  const value=(car:string,decision:string)=>calls.find(call=>call.entryId===car&&call.decisionId===decision)?.value;
  const tyres=(car:string)=>{const choice=value(car,'tyres')??stayOut;return choice===stayOut?{pit:'Stay Out',compound:null}:{pit:'Pit',compound:choice};};
  const cars=this.eligible(team).map(car=>car.driverId);const special=team.windowKind==='SafetyCar';
  try{
   await this.request(this.root()+'/'+(special?'safety-car-plans':'plans')+'?deviceId='+encodeURIComponent(this.device()),special
    ?{commandId:crypto.randomUUID(),phase:team.phase,revision:team.commandRevision,cars:cars.map(car=>({driverId:car,...tyres(car)}))}
    :{commandId:crypto.randomUUID(),phase:team.phase,revision:team.commandRevision,windowKind:team.windowKind??null,cars:cars.map(car=>({driverId:car,pace:value(car,'pace')??'Standard',...tyres(car),battle:value(car,'battle')??'Neutral'}))});
   if(generation!==this.generation)return;await this.load(generation);
  }catch(error){if(generation!==this.generation)return;this.error.set(error instanceof Failure&&error.status<500?error.message:'Not confirmed by the server. Lock calls again.');if(error instanceof Failure&&error.status===409)await this.load(generation);}
  finally{if(generation===this.generation)this.busy.set(false);}
 }
 private eligible(state:TeamSnapshot){return state.cars.filter(car=>state.windowKind==='SafetyCar'?car.safetyCar?.status==='available':!['retired','finished'].includes(car.safetyCar?.status??''));}
 private decisions(state:TeamSnapshot,car:Car):DockDecision[]{
  const planned=state.confirmedPlan?.cars.find(item=>item.driverId===car.driverId);
  const compounds=['Soft','Medium','Hard',...(state.wetTyresEnabled?['Intermediate','Wet']:[])];
  const canPit=state.windowKind!=='SafetyCar'||car.safetyCar?.canPit!==false;
  const tyres:DockDecision={id:'tyres',label:'Tyres',selected:planned?.compound??stayOut,options:[{value:stayOut,label:'Stay out',range:car.compound+' · '+car.tyreAge+' laps'},...(canPit?compounds.map(compound=>({value:compound,label:'Pit '+compound})):[])]};
  if(state.windowKind==='SafetyCar')return [tyres];
  const neutralOnly=state.windowKind==='Weather'&&this.safetyCarActive();
  const pace:DockDecision={id:'pace',label:'Pace',selected:neutralOnly?'Conserve':planned?.pace??'Standard',options:(neutralOnly?['Conserve']:['Conserve','Standard','Push']).map(value=>({value,label:value}))};
  const battles=neutralOnly?['Neutral']:car.battleOptions;
  // Battle calls only matter when a rival is within range; the server then offers more than Neutral.
  return battles.length>1?[pace,tyres,{id:'battle',label:'Battle',selected:planned?.battle??'Neutral',options:battles.map(value=>({value,label:value}))}]:[pace,tyres];
 }
 private portrait(car:Car){const image=car.card?.presentation?.image;if(image)return imageUrl(image);const legacy=portraits.portraits.find(p=>p.driverId===car.card?.slug);return legacy?'/'+legacy.runtimeUrl.replace(/^\//,''):null;}
 private async load(generation=this.generation){
  try{const state=await this.request<TeamSnapshot>(this.root()+'?deviceId='+encodeURIComponent(this.device()));if(generation!==this.generation)return;const previous=this.team();if(previous&&previous.phase===state.phase&&state.revision<previous.revision)return;this.team.set(state);}
  catch(error){if(generation===this.generation)this.error.set(error instanceof Error?error.message:'Race unavailable.');}
 }
 private root(){return '/api/lobbies/'+this.sessionId()+'/teams/'+this.teamId();}
 private async request<T>(path:string,input?:unknown):Promise<T>{const response=await fetch(apiUrl(path),{cache:'no-store',method:input===undefined?'GET':'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+await this.user().getIdToken()},body:input===undefined?undefined:JSON.stringify(input)});const result=await response.json();if(!response.ok)throw new Failure(response.status,result.message??'Race unavailable.');return result;}
}
