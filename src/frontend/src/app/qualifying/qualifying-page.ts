import {UserNavigation} from '../ui/user-navigation';
import {CardImage,imageUrl,portraitUrl} from '../ui/content-card.model';
import tracks from '../../../public/tracks/manifest.json';
import {OpeningHandoff} from '../opening/opening-handoff';
import {Component,signal} from '@angular/core';
import {HubConnection,HubConnectionBuilder} from '@microsoft/signalr';
import type {User} from 'firebase/auth';
import {apiUrl} from '../api-url';

interface CurrentWeather {time:number;rainIntensity:number;wetness:number}
interface TeamWeatherForecast {confidence:string;explanation:string;observedAt:number;refreshAt:number;horizons:{toSeconds:number;fromSeconds:number;rainProbability:number;rainLower:number;rainUpper:number}[]}
interface Driver {image?:CardImage|null;entryId:string;driverId:string;name:string;slug:string;teamId:string}
interface Choice {entryId:string;approach:string}
interface AdviceCar {choice:Choice;reasons:string[];uncertainty:string;legalApproaches:string[]}
interface Assistance {helpLevel:string;autoAcceptRecommendation:boolean;session:string;windowRevision:number;policyVersion:string;cars:AdviceCar[]|null}
interface Rank {position:number;entryId:string;driverId:string;teamId:string;status:string;timeMilliseconds:number|null;advances:boolean}
interface Result {session:string;ranking:Rank[]}
interface PublicSnapshot {circuitImage?:CardImage|null;weather?:CurrentWeather;compounds?:string[];suitability?:{compound:string;assessment:string}[];sessionId:string;revision:number;session:string;lifecycle:string;paused:boolean;circuitId:string;circuitName:string;circuitSlug:string;drivers:Driver[];teams:{teamId:string;locked:boolean;source:string|null}[];result:{session:string;ranking:Rank[]}|null;rulesVersion:string;retain:number;baselinePolicy:string;results:Result[];grid:Rank[];windowRevision:number;presentationDeadlineUtc:string|null}
interface TeamSnapshot {draftChoices?:Choice[];draftRevision?:number;startingGuidance?:{helpLevel:string;explanation:string;suggested?:{entryId:string;compound:string}[];options:string[]};forecast?:TeamWeatherForecast;startingCompounds?:{entryId:string;compound:string}[];startingFallback?:{entryId:string;compound:string}[];sessionId:string;teamId:string;revision:number;assignmentRevision:number;session:string;lifecycle:string;locked:boolean;eligibleDrivers:Driver[];choices:Choice[]|null;assistance?:Assistance}
interface Assignment {teamId:string;constructorName:string;control:string;assignmentRevision:number}
interface Command {commandId:string;session:string;revision:number;assignmentRevision:number;choices:Choice[]}
interface DraftCommand {commandId:string;session:string;revision:number;assignmentRevision:number;draftRevision:number;choices:Choice[]}
class Failure extends Error {constructor(readonly status:number,message:string){super(message);}}

@Component({selector:'app-qualifying-page',imports:[UserNavigation,OpeningHandoff],templateUrl:'./qualifying-page.html',styleUrl:'./qualifying-page.css'})
export class QualifyingPage {
 readonly account=signal<User|null>(null);readonly connection=signal('Connecting');
 readonly id=location.pathname.split('/')[2];readonly params=new URL(location.href).searchParams;
 readonly shared=this.params.get('shared')==='1';readonly openTeam=this.params.get('open')??'';readonly display=!this.params.has('team')&&!this.shared;
 readonly publicState=signal<PublicSnapshot|null>(null);readonly team=signal<TeamSnapshot|null>(null);readonly assignments=signal<Assignment[]>([]);readonly selected=signal(this.params.get('team')??'');readonly nextTeam=signal('');readonly draft=signal<Record<string,string>>({});readonly pending=signal<Command|null>(null);readonly status=signal('Connecting');readonly error=signal('');readonly busy=signal(false);readonly trackFailed=signal(false);readonly failedPortraits=signal<string[]>([]);
 readonly saving=signal(false);readonly draftStatus=signal('');readonly pendingDraft=signal<{command:DraftCommand;version:number}|null>(null);
 private draftVersion=0;private savedDraftVersion=0;private draftEpoch=0;
 private resetDraft(){this.draftEpoch++;this.draftVersion=0;this.savedDraftVersion=0;this.pendingDraft.set(null);this.saving.set(false);this.draftStatus.set('');}
 private savedChoices(state:TeamSnapshot){return Object.fromEntries(state.session==='StartTyres'?(state.startingCompounds??[]).map(choice=>[choice.entryId,choice.compound]):(state.locked?state.choices??[]:state.draftChoices??state.choices??[]).map(choice=>[choice.entryId,choice.approach]));}
 async saveDraft(){
  if(this.saving()||!this.team()||this.team()!.session==='StartTyres'||this.team()!.locked||this.openTeam)return;
  const generation=this.generation,epoch=this.draftEpoch;this.saving.set(true);this.error.set('');this.draftStatus.set('Saving choices…');
  try{while(generation===this.generation&&epoch===this.draftEpoch&&this.savedDraftVersion<this.draftVersion){
   const team=this.team();if(!team||team.locked)break;
   const write=this.pendingDraft()??{version:this.draftVersion,command:{commandId:crypto.randomUUID(),session:team.session,revision:team.revision,assignmentRevision:team.assignmentRevision,draftRevision:team.draftRevision??0,choices:team.eligibleDrivers.filter(driver=>!!this.draft()[driver.entryId]).map(driver=>({entryId:driver.entryId,approach:this.draft()[driver.entryId]}))}};
   this.pendingDraft.set(write);await this.request(this.root()+'/teams/'+encodeURIComponent(team.teamId)+'/draft?deviceId='+encodeURIComponent(this.device),write.command,true);
   if(generation!==this.generation||epoch!==this.draftEpoch)return;
   this.accept(await this.request<TeamSnapshot>(this.teamPath(),undefined,true),generation);
   if(generation!==this.generation||epoch!==this.draftEpoch)return;
   this.savedDraftVersion=write.version;this.pendingDraft.set(null);
  }if(generation===this.generation&&epoch===this.draftEpoch)this.draftStatus.set('Choices saved');
  }catch(error){if(generation!==this.generation||epoch!==this.draftEpoch)return;this.draftStatus.set('Choices not saved');this.error.set(error instanceof Error?error.message:'Saving choices unavailable.');if(error instanceof Failure&&error.status<500){this.pendingDraft.set(null);if(error.status===403)this.clear();else{this.resetDraft();await this.refresh();}}}
  finally{if(generation===this.generation&&epoch===this.draftEpoch)this.saving.set(false);}
 }
 readonly shown=signal('');readonly host=signal(false);private pendingContinue?:{commandId:string;phase:number;windowRevision:number};
 readonly approaches=[{name:'Safe',description:'Lower ceiling and lower error exposure.'},{name:'Push',description:'Normal maximum effort, with moderate variation and error exposure.'},{name:'All-Out',description:'Higher potential, wider variation and greater error exposure.'}];
 private user?:User;private device='';private hub?:HubConnection;private generation=0;private check=0;private lobbyRevision=-1;private authUnsubscribe?:()=>void;
 constructor(){void this.connect();}ngOnDestroy(){this.authUnsubscribe?.();this.clear();void this.hub?.stop();}
 private clear(){this.generation++;this.check++;this.resetDraft();this.team.set(null);this.draft.set({});this.pending.set(null);this.busy.set(false);}
 private root(){return '/api/lobbies/'+this.id+'/qualifying';}
 private teamPath(){return this.root()+'/teams/'+encodeURIComponent(this.selected())+'?deviceId='+encodeURIComponent(this.device);}
 private async request<T>(path:string,input?:unknown,auth=false):Promise<T>{const response=await fetch(apiUrl(path),{cache:'no-store',method:input===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(auth?{Authorization:'Bearer '+await this.user!.getIdToken()}: {})},body:input===undefined?undefined:JSON.stringify(input)});const result=await response.json();if(!response.ok)throw new Failure(response.status,result.message??'Request unavailable.');return result;}
 private acceptPublic(state:PublicSnapshot){if(state.sessionId!==this.id||state.revision<(this.publicState()?.revision??-1))return;this.publicState.set(state);}
 private accept(state:TeamSnapshot,generation:number){
  if(generation!==this.generation||state.sessionId!==this.id||state.teamId!==(this.openTeam||this.selected()))return;
  const previous=this.team();if(previous&&state.revision<previous.revision)return;
  if(previous&&state.assignmentRevision!==previous.assignmentRevision){this.clear();this.status.set('Assignment changed. Private view cleared. Refresh to check authority.');void this.hub?.stop();return;}
  const sameWindow=previous?.session===state.session&&previous?.revision===state.revision;
  if(sameWindow&&((previous.locked&&!state.locked)||(state.draftRevision??0)<(previous.draftRevision??0)))return;
  this.team.set(state);
  if(state.locked||!sameWindow){this.resetDraft();this.draft.set(this.savedChoices(state));this.pending.set(null);if(!state.locked&&state.draftChoices?.length)this.draftStatus.set('Choices saved');}
  else if(!this.saving()&&!this.pendingDraft()&&this.savedDraftVersion===this.draftVersion){this.draft.set(this.savedChoices(state));if(state.draftChoices?.length)this.draftStatus.set('Choices saved');}
 }
 private async authority(){const generation=this.generation;const assignments=await this.request<Assignment[]>('/api/lobbies/'+this.id+'/controllers?deviceId='+encodeURIComponent(this.device),undefined,true);if(generation!==this.generation)return;this.assignments.set(this.shared?assignments.filter(item=>item.control==='SharedTablet'):assignments);if(this.selected()&&!this.assignments().some(item=>item.teamId===this.selected()))throw new Error('This device is no longer authorised for that team.');this.nextTeam.set(this.assignments()[0]?.teamId??'');}
 async connect(){this.clear();this.error.set('');this.status.set('Connecting');this.connection.set('Connecting');await this.hub?.stop();try{
  if(!this.display){const config=await this.request<{projectId:string;apiKey:string;emulatorUrl:string|null}>('/api/auth/config');const {initializeApp,getApps}=await import('firebase/app');const sdk=await import('firebase/auth');const auth=sdk.getAuth(getApps()[0]??initializeApp({projectId:config.projectId,apiKey:config.apiKey}));if(config.emulatorUrl&&!auth.emulatorConfig)sdk.connectAuthEmulator(auth,config.emulatorUrl,{disableWarnings:true});await auth.authStateReady();this.user=auth.currentUser??undefined;this.account.set(this.user??null);this.authUnsubscribe?.();this.authUnsubscribe=sdk.onAuthStateChanged(auth,user=>{if(user?.uid!==this.user?.uid){this.clear();this.user=undefined;this.account.set(null);this.connection.set('Disconnected');this.status.set('Signed out. Private view cleared.');void this.hub?.stop();}});if(!this.user)throw new Error('Sign in and join this household on this device first.');this.device=localStorage.getItem('household-device:'+this.user.uid+':'+this.id)??'';this.host.set((await this.request<{membership:{isHost:boolean}}>('/api/lobbies/'+this.id+'/membership?deviceId='+encodeURIComponent(this.device),undefined,true)).membership.isHost);await this.authority();}
  const hub=new HubConnectionBuilder().withUrl(apiUrl('/hubs/race'),this.user?{accessTokenFactory:()=>this.user!.getIdToken()}:{}).withAutomaticReconnect().build();this.hub=hub;const generation=this.generation;
  hub.on('qualifyingSnapshot',(state:PublicSnapshot)=>this.acceptPublic(state));hub.on('qualifyingTeamSnapshot',(state:TeamSnapshot)=>this.accept(state,generation));
  hub.on('lobbySnapshot',(snapshot:{revision:number;teams:{teamId:string;approved:boolean;assignmentRevision:number}[]})=>{if(snapshot.revision<this.lobbyRevision)return;this.lobbyRevision=snapshot.revision;const current=this.team(),assignment=snapshot.teams.find(item=>item.teamId===current?.teamId);if(current&&(!assignment||!assignment.approved||assignment.assignmentRevision!==current.assignmentRevision)){this.clear();this.status.set('Assignment changed. Private view cleared. Refresh to check authority.');void hub.stop();return;}void this.revalidate(generation);});hub.on('lobbyRevision',()=>{void this.revalidate(generation);});
  hub.onreconnecting(()=>{this.connection.set('Reconnecting');this.clear();this.status.set('Connection lost. Private view cleared while authority is checked.');});hub.onreconnected(()=>{void this.connect();});hub.onclose(()=>{if(this.hub===hub){this.connection.set('Disconnected');this.status.set('Disconnected. Refresh to recover.');}});await hub.start();if(this.user)await hub.invoke('SubscribeLobby',this.id,this.device);this.acceptPublic(await hub.invoke<PublicSnapshot>('SubscribeQualifying',this.id));
  if(this.openTeam)this.accept(await hub.invoke<TeamSnapshot>('SubscribeOpenQualifying',this.id,this.openTeam),generation);else if(this.selected()&&!this.shared)this.accept(await hub.invoke<TeamSnapshot>('SubscribeHouseholdQualifying',this.id,this.device,this.selected()),generation);
  this.connection.set('Connected');this.status.set(this.shared?'Private view cleared. Hand over the tablet, choose your team and press Ready.':this.openTeam?'Open family view · read only':'Connected');
 }catch(error){this.clear();this.error.set(error instanceof Error?error.message:'Connection unavailable.');this.connection.set('Unavailable');this.status.set('Unavailable');}}
 private async revalidate(generation:number){const check=++this.check;if(generation!==this.generation||!this.user)return;try{await this.authority();if(generation!==this.generation||check!==this.check)return;if(this.selected()&&!this.openTeam)this.accept(await this.request<TeamSnapshot>(this.teamPath(),undefined,true),generation);}catch(error){if(generation!==this.generation||check!==this.check)return;this.clear();this.status.set('Authority unavailable. Private view cleared. Refresh to recover.');this.error.set(error instanceof Error?error.message:'Authority unavailable.');void this.hub?.stop();}}
 async ready(){if(!this.nextTeam()||this.busy())return;this.clear();this.selected.set(this.nextTeam());this.busy.set(true);const generation=this.generation;try{await this.authority();if(generation!==this.generation)return;this.hub!.on('qualifyingTeamSnapshot',(state:TeamSnapshot)=>this.accept(state,generation));this.accept(await this.hub!.invoke<TeamSnapshot>('SubscribeHouseholdQualifying',this.id,this.device,this.selected()),generation);this.status.set('Connected');}catch(error){if(generation===this.generation){this.clear();this.error.set(error instanceof Error?error.message:'Authority unavailable.');}}finally{if(generation===this.generation)this.busy.set(false);}}
 async pass(){this.clear();this.selected.set('');await this.hub?.stop();await this.connect();}
 async refresh(){if(this.hub?.state!=='Connected'){await this.connect();return;}if(this.user)await this.revalidate(this.generation);try{this.acceptPublic(await this.request<PublicSnapshot>(this.root()));if(this.openTeam)this.accept(await this.request<TeamSnapshot>(this.root()+'/open/'+encodeURIComponent(this.openTeam)),this.generation);}catch(error){this.error.set(error instanceof Error?error.message:'Refresh unavailable.');}}
 async continueSession(){const state=this.publicState();if(!state||!this.host()||this.busy()||state.paused)return;this.pendingContinue??={commandId:crypto.randomUUID(),phase:Number(state.session.slice(1)),windowRevision:state.windowRevision};this.busy.set(true);try{this.acceptPublic(await this.request<PublicSnapshot>(this.root()+'/continue',this.pendingContinue,true));this.pendingContinue=undefined;this.shown.set('');}catch(error){this.error.set(error instanceof Error?error.message:'Continue unavailable. Retry the same command.');}finally{this.busy.set(false);}}
 async finishWindow(){const state=this.publicState();if(!state||!this.host()||this.busy()||state.paused)return;this.busy.set(true);try{this.acceptPublic(await this.request<PublicSnapshot>(this.root()+'/finish',{commandId:crypto.randomUUID(),phase:Number(state.session.slice(1)),windowRevision:state.windowRevision},true));}catch(error){this.error.set(error instanceof Error?error.message:'AI finish unavailable. Retry.');}finally{this.busy.set(false);}}
 eliminated(){const eligible=new Set(this.team()?.eligibleDrivers.map(d=>d.entryId)??[]);return this.publicState()?.drivers.filter(d=>d.teamId===this.team()?.teamId&&!eligible.has(d.entryId))??[];}
 rows(){const state=this.publicState();return this.shown()?state?.results.find(r=>r.session===this.shown())?.ranking??[]:state?.grid.length?state.grid:state?.result?.ranking??[];}
 resultTitle(){return this.shown()?this.shown()+" recorded results":this.publicState()?.grid.length?"Final grid · all 22 drivers":this.publicState()?.result?.session+" results · "+this.publicState()?.retain+" advance";}
 options(){return this.team()?.session==='StartTyres'?(this.publicState()?.compounds??[]).map(name=>({name,description:this.publicState()?.suitability?.find(s=>s.compound===name)?.assessment??'Starting compound'})):this.approaches;}
 fallback(entry:string){return this.team()?.startingFallback?.find(c=>c.entryId===entry)?.compound;}
 editable(){return !!this.team()&&!this.openTeam&&!this.team()!.locked&&!this.publicState()?.paused&&(!this.publicState()?.result||this.team()?.session==='StartTyres')&&!this.busy()&&!this.pending();}
 choose(entry:string,approach:string){if(!this.editable())return;this.draft.update(draft=>({...draft,[entry]:approach}));if(this.team()?.session!=='StartTyres'){this.draftVersion++;void this.saveDraft();}}
 advice(entry:string){return this.team()?.assistance?.cars?.find(car=>car.choice.entryId===entry);}
 useAdvice(entry:string){const advice=this.advice(entry);if(advice&&this.editable()&&!this.draft()[entry])this.choose(entry,advice.choice.approach);}
 complete(){const team=this.team();return !!team&&team.eligibleDrivers.length>0&&team.eligibleDrivers.every(driver=>this.options().some(approach=>approach.name===this.draft()[driver.entryId]));}
 async lock(){const team=this.team();if(!team||this.openTeam||team.locked||this.busy()||this.saving()||this.pendingDraft()||this.savedDraftVersion!==this.draftVersion||this.publicState()?.paused||(!this.pending()&&!this.complete()))return;const command=this.pending()??{commandId:crypto.randomUUID(),session:team.session,revision:team.revision,assignmentRevision:team.assignmentRevision,choices:team.eligibleDrivers.map(driver=>({entryId:driver.entryId,approach:this.draft()[driver.entryId]}))};this.pending.set(command);this.busy.set(true);this.error.set('');const generation=this.generation;try{await this.request(this.root()+'/teams/'+encodeURIComponent(team.teamId)+(team.session==='StartTyres'?'/starting-tyres':'/choices')+'?deviceId='+encodeURIComponent(this.device),team.session==='StartTyres'?{commandId:command.commandId,revision:command.revision,assignmentRevision:command.assignmentRevision,choices:command.choices.map(c=>({entryId:c.entryId,compound:c.approach}))}:command,true);if(generation!==this.generation)return;this.accept(await this.request<TeamSnapshot>(this.teamPath(),undefined,true),generation);if(this.shared){await this.pass();this.status.set('Team choices locked. Private view cleared. Hand over the tablet.');}else this.status.set('Team choices locked. Waiting for the other teams.');}catch(error){if(generation!==this.generation)return;if(error instanceof Failure&&error.status<500){this.pending.set(null);if(error.status===403)this.clear();else if(error.status===409)await this.refresh();this.error.set(error.message);}else this.error.set('Confirmation unavailable. Refresh to check your lock, then retry the same submission.');}finally{if(generation===this.generation)this.busy.set(false);}}
 driver(entryId:string){return this.publicState()?.drivers.find(driver=>driver.entryId===entryId);}
 time(row:Rank){if(row.status!=='valid'||row.timeMilliseconds===null)return 'No time';const minutes=Math.floor(row.timeMilliseconds/60000),seconds=Math.floor(row.timeMilliseconds%60000/1000),milliseconds=row.timeMilliseconds%1000;return minutes+':'+String(seconds).padStart(2,'0')+'.'+String(milliseconds).padStart(3,'0');}
 portrait(driver:Driver){return portraitUrl(driver.image,driver.slug);}
 circuitImage(state:PublicSnapshot){return state.circuitImage?imageUrl(state.circuitImage):tracks.tracks.find(t=>t.id===state.circuitId)?.url??null;}
 portraitFailed(entryId:string){this.failedPortraits.update(ids=>[...ids,entryId]);}
 lockedCount(state:PublicSnapshot){return state.teams.filter(team=>team.locked).length;}
}
