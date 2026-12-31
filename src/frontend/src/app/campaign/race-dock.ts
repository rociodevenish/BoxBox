import {Component,computed,input} from '@angular/core';
import {FrozenDriver,frozenDriverCard,portraitUrl} from '../ui/content-card.model';
import {identityCard} from '../ui/driver-card.model';
import {CallDock,DockCall,DockCar,DockDecision} from '../ui/call-dock';
import {TeamDock} from './team-dock';
interface Car {driverId:string;compound:string;tyreAge:number;inPits:boolean;stopQueued:boolean;battleOptions:string[];card?:FrozenDriver|null;safetyCar?:{status:string;canPit:boolean}|null}
interface PlanCar {driverId:string;pace?:string;pit:string;compound:string|null;battle?:string}
interface TeamSnapshot {teamId:string;phase:number;revision:number;commandRevision:number;lifecycle:string;windowKind?:string|null;wetTyresEnabled?:boolean|null;controlStatus?:{mode:string}|null;cars:Car[];confirmedPlan:{cars:PlanCar[]}|null}
const stayOut='Stay out';

/** Race calls for one controlled team in the Pit Wall dock. */
@Component({selector:'app-race-dock',imports:[CallDock],template:`@if(team();as state){@if(cars().length){<app-call-dock [cars]="cars()" [round]="round()" [locked]="!!state.confirmedPlan" [changeable]="false" [busy]="busy()" [error]="error()" (lockCalls)="lock($event)" />}}@else if(error()){<p role="alert">{{error()}}</p>}`})
export class RaceDock extends TeamDock<TeamSnapshot> {
 /** Under a safety car a weather window only accepts Conserve and Neutral. */
 readonly safetyCarActive=input(false);
 protected readonly unavailable='Race unavailable.';
 readonly round=computed(()=>{const state=this.team();return state?state.phase+'|'+(state.windowKind??''):'';});
 readonly cars=computed<DockCar[]>(()=>{const state=this.team();if(!state||state.lifecycle!=='awaiting-decisions'||(state.controlStatus&&state.controlStatus.mode!=='Human'))return [];
  return this.eligible(state).map(car=>({entryId:car.driverId,name:car.card?.name??car.driverId,card:identityCard(car.driverId,car.card?.name??car.driverId,portraitUrl(car.card?.presentation?.image,car.card?.slug),car.card?.presentation?.image?.objectPosition,this.numbers().get(car.driverId)),detail:car.card?frozenDriverCard(car.card):undefined,decisions:this.decisions(state,car)}));});
 async lock(calls:DockCall[]){
  const team=this.team();if(!team)return;
  const value=(car:string,decision:string)=>calls.find(call=>call.entryId===car&&call.decisionId===decision)?.value;
  const tyres=(car:string)=>{const choice=value(car,'tyres')??stayOut;return choice===stayOut?{pit:'Stay Out',compound:null}:{pit:'Pit',compound:choice};};
  const cars=this.eligible(team).map(car=>car.driverId),command={commandId:crypto.randomUUID(),phase:team.phase,revision:team.commandRevision};
  if(team.windowKind==='SafetyCar')await this.submit('/safety-car-plans',{...command,cars:cars.map(car=>({driverId:car,...tyres(car)}))});
  else await this.submit('/plans',{...command,windowKind:team.windowKind??null,cars:cars.map(car=>({driverId:car,pace:value(car,'pace')??'Standard',...tyres(car),battle:value(car,'battle')??'Neutral'}))});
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
 protected path(){return '/api/lobbies/'+this.sessionId()+'/teams/'+this.teamId();}
 protected older(previous:TeamSnapshot,next:TeamSnapshot){return previous.phase===next.phase&&next.revision<previous.revision;}
}
