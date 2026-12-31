import {Component,effect,inject,input,signal,untracked} from '@angular/core';
import type {User} from 'firebase/auth';
import {apiUrl} from '../api-url';
import {attributeLabel} from '../ui/content-card.model';
import {DetailViewSetting} from '../ui/detail-view';
interface Setup {aero:number;mechanical:number;tyres:number}
interface Selection {packageId:string;version:number}
interface Assessment {sessionNumber?:number;package?:Selection;packageName?:string;setup:Setup;circuitFeedback:string;drivers:{driverId:string;name:string;fit:string;confidence:string;feedback:string}[]}
interface PackageVersion {packageId:string;version:number;name:string;completed:boolean;strengths:Record<string,number>;compromises:Record<string,number>}
interface TeamSnapshot {sessionId:string;teamId:string;revision:number;assignmentRevision:number;lifecycle:string;setup:Setup;practiceLimit?:number;assessment:Assessment|null;assessments?:Assessment[];preset:{circuit:{demands:Record<string,number>};packageLibrary:PackageVersion[];selectedPackage:Selection};guidance?:{recommendation?:{setup:Setup;choiceExplanation:string}|null}}
interface Command {commandId:string;revision:number;assignmentRevision:number}
type Kind='package'|'setup'|'practice'|'confirm'|'reopen';
export interface Suggestion {axis:keyof Setup;from:number;to:number;text:string}
class Failure extends Error {constructor(readonly status:number,message:string){super(message);}}
const editableStates=['provisional','assessed'];
/** Inline Pit Wall checklist for one team's private weekend preparation: Race Package, Weekend Setup, Practice, Final-Ready. */
@Component({selector:'app-preparation-workbench',templateUrl:'./preparation-workbench.html',styleUrl:'./preparation-workbench.css'})
export class PreparationWorkbench {
 readonly sessionId=input.required<string>();readonly teamId=input.required<string>();readonly device=input.required<string>();readonly user=input.required<User>();readonly teamName=input('');
 /** Public preparation revision; a change means automation or another device may have moved this team. */
 readonly revision=input(-1);
 readonly team=signal<TeamSnapshot|null>(null);readonly draft=signal<Setup|null>(null);readonly busy=signal(false);readonly error=signal('');readonly saved=signal('');
 readonly full=inject(DetailViewSetting).full;
 readonly pending=signal<{kind:Kind;command:Command&Record<string,unknown>}|null>(null);
 readonly axes=[{key:'aero' as const,name:'Aero',choices:['Speed','Speed bias','Balanced','Downforce bias','Downforce']},{key:'mechanical' as const,name:'Mechanical',choices:['Responsive','Responsive bias','Balanced','Stable bias','Stable']},{key:'tyres' as const,name:'Tyres',choices:['Warm-Up','Warm-Up bias','Balanced','Preservation bias','Preservation']}];
 private generation=0;
 constructor(){effect(()=>{this.sessionId();this.teamId();this.device();this.user();untracked(()=>{this.generation++;this.team.set(null);this.draft.set(null);this.pending.set(null);this.error.set('');void this.load();});});effect(()=>{this.revision();untracked(()=>{if(this.team()&&!this.busy()&&!this.pending())void this.load();});});}
 practiceCount(){const team=this.team();return team?.assessments?.length??(team?.assessment?1:0);}
 practices(){const team=this.team();return team?.assessments??(team?.assessment?[team.assessment]:[]);}
 editable(){const team=this.team();return !!team&&!this.busy()&&!this.pending()&&editableStates.includes(team.lifecycle);}
 dirty(){const saved=this.team()?.setup,draft=this.draft();return !!saved&&!!draft&&this.axes.some(axis=>saved[axis.key]!==draft[axis.key]);}
 selected(entry:PackageVersion){const chosen=this.team()?.preset.selectedPackage;return chosen?.packageId===entry.packageId&&chosen.version===entry.version;}
 selectedPackage(){const team=this.team();return team?.preset.packageLibrary.find(entry=>this.selected(entry));}
 entries(values:Record<string,number>){return Object.entries(values);}
 /** Simple shows the first two effects each way; Full shows them all. */
 shown(values:Record<string,number>){const all=this.entries(values);return this.full()?all:all.slice(0,2);}
 label=attributeLabel;
 setupText(setup:Setup){return this.axes.map(axis=>axis.name+': '+axis.choices[setup[axis.key]+2]).join(' · ');}
 /** One Aero step toward the circuit's heavier demand, matching the circuit read the practice feedback gives. */
 suggestion(assessment:Assessment):Suggestion|null{
  const demand=this.team()?.preset.circuit.demands;if(!demand)return null;
  const straight=(demand['topSpeed']+demand['accelerationDeployment'])/2,corner=(demand['highSpeedCornering']+demand['lowSpeedCornering']+demand['mechanicalGrip']+demand['braking']+demand['traction'])/5;
  const from=assessment.setup.aero,target=straight>corner?-2:corner>straight?2:0,to=from===target?from:from+Math.sign(target-from);
  if(to===from)return null;const axis=this.axes[0];
  return {axis:'aero',from,to,text:axis.name+': '+axis.choices[from+2]+' → '+axis.choices[to+2]};
 }
 applicable(suggestion:Suggestion){return this.editable()&&this.draft()?.[suggestion.axis]!==suggestion.to;}
 apply(suggestion:Suggestion){this.choice(suggestion.axis,suggestion.to);}
 choice(key:keyof Setup,value:number){if(!this.editable())return;this.draft.update(setup=>setup?{...setup,[key]:value}:null);void this.save();}
 useRecommendation(){const recommendation=this.team()?.guidance?.recommendation;if(this.editable()&&recommendation){this.draft.set({...recommendation.setup});void this.save();}}
 async selectPackage(entry:PackageVersion){if(!this.editable()||!entry.completed||this.selected(entry))return;await this.send('package',{selection:{packageId:entry.packageId,version:entry.version}});}
 async save(){if(this.dirty())await this.send('setup',{setup:{...this.draft()!}});}
 async practice(){const team=this.team();if(!team||this.dirty()||this.practiceCount()>=(team.practiceLimit??3))return;await this.send('practice',{});}
 async finalise(kind:'confirm'|'reopen'){if(kind==='confirm'&&this.dirty())return;await this.send(kind,{});}
 async retry(){const pending=this.pending();if(pending)await this.send(pending.kind,{});}
 private async send(kind:Kind,body:Record<string,unknown>){
  const team=this.team(),pending=this.pending();if(!team||this.busy()||(pending&&pending.kind!==kind))return;
  if(!pending&&(kind==='reopen'?team.lifecycle!=='final-ready':!editableStates.includes(team.lifecycle)))return;
  const command=pending?.command??{commandId:crypto.randomUUID(),revision:team.revision,assignmentRevision:team.assignmentRevision,...body};
  this.pending.set({kind,command});this.busy.set(true);this.error.set('');if(kind==='setup')this.saved.set('Saving…');const generation=this.generation;
  try{
   await this.request(this.root()+'/'+kind+'?deviceId='+encodeURIComponent(this.device()),command);if(generation!==this.generation)return;
   this.pending.set(null);await this.load(generation);if(kind==='setup')this.saved.set('Saved');
  }catch(error){
   if(generation!==this.generation)return;
   if(error instanceof Failure&&error.status<500){this.pending.set(null);this.saved.set('');this.error.set(error.message);if(error.status===409){this.draft.set(null);await this.load(generation);}}
   else{this.saved.set('');this.error.set('Not confirmed by the server. Retry the same change.');}
  }finally{if(generation===this.generation)this.busy.set(false);}
 }
 private async load(generation=this.generation){
  try{const state=await this.request<TeamSnapshot>(this.root()+'?deviceId='+encodeURIComponent(this.device()));if(generation!==this.generation)return;const previous=this.team();if(previous&&state.revision<previous.revision)return;this.team.set(state);if(!this.draft()||!previous||state.revision>previous.revision)this.draft.set({...state.setup});}
  catch(error){if(generation===this.generation)this.error.set(error instanceof Error?error.message:'Preparation unavailable.');}
 }
 private root(){return '/api/lobbies/'+this.sessionId()+'/preparation/teams/'+this.teamId();}
 private async request<T>(path:string,input?:unknown):Promise<T>{const response=await fetch(apiUrl(path),{cache:'no-store',method:input===undefined?'GET':'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+await this.user().getIdToken()},body:input===undefined?undefined:JSON.stringify(input)});const result=await response.json();if(!response.ok)throw new Failure(response.status,result.message??'Preparation unavailable.');return result;}
}
