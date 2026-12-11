import type {RaceControlGate} from './race-control';

export type HostGateKind='start-qualifying'|'lights-out'|'close-round'|'start-round';
export interface HostGate {kind:HostGateKind;ready:boolean;waitingOn:string[];nextEvent:boolean}

/** What the host's Race Control needs to know about the page to pick the next step. */
export interface RaceControlState {
 lifecycle:string|undefined;
 /** Teams an open qualifying or race window still waits on, or null when no window is stalled. */
 stalledOn:number|null;
 manualAcquisition:boolean;
 pendingAutomaticConstruction:boolean;
 pole:string|null;
 classificationHeld:boolean;
 gate:HostGate|null|undefined;
 developmentWaiting:number;
 nextRound:number|undefined;
}

export function raceControlGate(state:RaceControlState):RaceControlGate|null{
 if(state.stalledOn!==null)return {label:null,ready:false,waitingOn:state.stalledOn,bailout:'AI finishes the rest'};
 if(state.lifecycle==='created')return {label:'Begin event preparation',ready:true,waitingOn:0,bailout:null,status:'Lobby open'};
 if(state.lifecycle==='acquiring'&&state.manualAcquisition)return {label:'Activate AI and pick deadlines',ready:true,waitingOn:0,bailout:null,status:'Claim and assign human teams first'};
 if(state.lifecycle==='constructing')return {label:state.pendingAutomaticConstruction?'Retry automatic construction':'Build untouched unclaimed teams automatically',ready:true,waitingOn:0,bailout:null,status:'Manual drafts and confirmed cars are kept'};
 if(state.pole!==null)return {label:'Lights out',ready:true,waitingOn:0,bailout:null,status:'Grid set · Pole '+state.pole};
 const gate=state.gate;
 switch(gate?.kind){
  case 'close-round':return state.classificationHeld?{label:'Close round',ready:true,waitingOn:0,bailout:null,status:'Classification final'}:null;
  case 'start-round':{const waiting=state.developmentWaiting;return {label:'Start Round '+(state.nextRound??''),ready:!waiting,waitingOn:waiting,bailout:'Start now · AI finishes development',status:waiting?undefined:'All players are done developing'};}
  case 'start-qualifying':return {label:'Start qualifying',ready:gate.ready,waitingOn:gate.waitingOn.length,bailout:'Start now · AI finishes preparation'};
  default:return null;
 }
}
