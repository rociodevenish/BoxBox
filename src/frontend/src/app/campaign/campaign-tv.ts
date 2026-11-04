import {Component,signal} from '@angular/core';
import {HubConnection,HubConnectionBuilder} from '@microsoft/signalr';
import {apiUrl} from '../api-url';
import {CardImage,imageUrl,legacyCircuitImage,circuitCountry} from '../ui/content-card.model';
import {UserNavigation} from '../ui/user-navigation';
import {TimingTower} from '../ui/timing/timing-tower';
import type {PublicClassification} from '../ui/timing/public-classification.model';
import type {PublicState} from '../race/race-session';
import type {ConstructorLobby,LobbyPlayer} from '../shared/constructor-claim';
import portraits from '../../../public/portraits/manifest.json';

interface Event {sessionId:string;summary?:string;eventId:string;order:number;trackId:string;trackName:string;eventName?:string;image?:CardImage}
interface Team {teamId:string;constructorName:string;drivers:{personId:string;name:string}[]}
interface Readiness {teamId:string;finalReady:boolean;practiceSessions:number}
interface Display {campaignId:string;campaignName:string;revision:number;lifecycle:string;calendar:Event[];teams:Team[];eventIndex:number;weekendId:string;readiness:Readiness[];nextPreparation:{eventId:string;sessionId:string;readiness:Readiness[]}|null;constructionReadiness:{teamId:string;ready:boolean}[]|null;development:{status:string;readiness:{teamId:string;committed:boolean}[]}|null;rostersReady:boolean;standings:{constructors:{id:string;position:number;points:number}[]}|null}
interface Preparation {sessionId:string;revision:number;readiness:Readiness[]}
interface Qualifying {sessionId:string;revision:number;session:string;lifecycle:string;teams:{teamId:string;locked:boolean}[];drivers:{entryId:string;name:string}[];result:{ranking:{entryId:string;position:number;timeMilliseconds:number|null;advances:boolean}[]}|null}
interface Presence {sessionId:string;revision:number;players:LobbyPlayer[]}

@Component({selector:'app-campaign-tv',imports:[UserNavigation,TimingTower],templateUrl:'./campaign-tv.html',styleUrl:'./campaign-tv.css'})
export class CampaignTv {
 readonly id=location.pathname.split('/')[2];
 readonly campaign=signal<Display|null>(null);readonly lobby=signal<ConstructorLobby|null>(null);
 readonly players=signal<LobbyPlayer[]>([]);readonly preparation=signal<Preparation|null>(null);
 readonly qualifying=signal<Qualifying|null>(null);readonly race=signal<PublicState|null>(null);
 readonly connection=signal('Connecting');readonly error=signal('');
 private hub?:HubConnection;private session='';private generation=0;private presenceRevision=-1;
 private destroyed=false;private refreshing=false;private subscriptions=new Set<string>();
 private readonly timer=setInterval(()=>void this.refresh(),5000);
 constructor(){void this.refresh();}
 ngOnDestroy(){this.destroyed=true;this.generation++;clearInterval(this.timer);void this.hub?.stop();}
 private async get<T>(path:string):Promise<T>{const response=await fetch(apiUrl(path),{cache:'no-store'});if(!response.ok)throw new Error('TV display unavailable. Retrying…');return response.json();}
 async refresh(){if(this.refreshing||this.destroyed)return;this.refreshing=true;try{
  const state=await this.get<Display>('/api/campaigns/'+this.id+'/display');if(this.destroyed)return;this.campaign.set(state);this.error.set('');
  const id=state.nextPreparation?.sessionId??state.weekendId;
  if(id!==this.session||!this.hub)await this.connect(id);else{const lobby=await this.get<ConstructorLobby>('/api/lobbies/'+id);if(this.destroyed)return;if(lobby.revision>=(this.lobby()?.revision??-1))this.lobby.set(lobby);await this.watchStage();if(this.hub?.state==='Connected')this.connection.set('Connected');}
 }catch(error){if(!this.destroyed){this.error.set(error instanceof Error?error.message:'Display unavailable.');this.connection.set('Unavailable');}}finally{this.refreshing=false;}}
 private async connect(id:string){
  const generation=++this.generation;this.session=id;await this.hub?.stop();if(this.destroyed||generation!==this.generation)return;
  this.lobby.set(null);this.players.set([]);this.preparation.set(null);this.qualifying.set(null);this.race.set(null);this.presenceRevision=-1;this.subscriptions.clear();this.connection.set('Connecting');
  const hub=new HubConnectionBuilder().withUrl(apiUrl('/hubs/race')).withAutomaticReconnect().build();this.hub=hub;
  const current=()=>!this.destroyed&&generation===this.generation&&this.hub===hub;
  hub.on('lobbySnapshot',(state:ConstructorLobby)=>{if(current()&&state.sessionId===id&&state.revision>=(this.lobby()?.revision??-1)){this.lobby.set(state);void this.watchStage();}});
  hub.on('lobbyPresence',(state:Presence)=>{if(current())this.acceptPresence(state);});
  hub.on('preparationSnapshot',(state:Preparation)=>{if(current()&&state.sessionId===id&&state.revision>=(this.preparation()?.revision??-1))this.preparation.set(state);});
  hub.on('qualifyingSnapshot',(state:Qualifying)=>{if(current()&&state.sessionId===id&&state.revision>=(this.qualifying()?.revision??-1))this.qualifying.set(state);});
  hub.on('publicSnapshot',(state:PublicState)=>{if(current()&&state.sessionId===id&&state.revision>=(this.race()?.revision??-1))this.race.set(state);});
  const rejoin=async()=>{this.presenceRevision=-1;this.subscriptions.clear();const lobby=await hub.invoke<ConstructorLobby>('SubscribeLobbyDisplay',id);if(!current())return;this.lobby.set(lobby);this.acceptPresence(await this.get<Presence>('/api/lobbies/'+id+'/presence'));await this.watchStage();if(current())this.connection.set('Connected');};
  hub.onreconnecting(()=>{if(current()){this.players.set([]);this.connection.set('Reconnecting');}});
  hub.onreconnected(()=>{void rejoin().catch(()=>{if(current())this.connection.set('Unavailable');});});
  hub.onclose(()=>{if(current()){this.hub=undefined;this.players.set([]);this.connection.set('Disconnected');}});
  try{await hub.start();await rejoin();}catch(error){if(current()){this.hub=undefined;this.connection.set('Unavailable');}await hub.stop();throw error;}
 }
 private acceptPresence(state:Presence){if(state.sessionId!==this.session||state.revision<this.presenceRevision)return;this.presenceRevision=state.revision;this.players.set(state.players);}
 private async watchStage(){const hub=this.hub,lobby=this.lobby();if(!hub||hub.state!=='Connected'||!lobby)return;
  const method=lobby.lifecycle==='preparing'?'SubscribePreparation':lobby.lifecycle==='qualifying'?'SubscribeQualifying':lobby.lifecycle==='started'?'SubscribePublic':null;
  if(!method||this.subscriptions.has(method))return;this.subscriptions.add(method);const generation=this.generation;
  try{if(method==='SubscribePreparation'){const state=await hub.invoke<Preparation>(method,this.session);if(generation===this.generation)this.preparation.set(state);}else if(method==='SubscribeQualifying'){const state=await hub.invoke<Qualifying>(method,this.session);if(generation===this.generation)this.qualifying.set(state);}else{const state=await hub.invoke<PublicState>(method,this.session);if(generation===this.generation)this.race.set(state);}}
  catch{if(generation===this.generation)this.subscriptions.delete(method);}
 }
 event(){const state=this.campaign();return state?.nextPreparation?state.calendar.find(event=>event.eventId===state.nextPreparation!.eventId):state?.calendar[state.eventIndex];}
 completed(event:Event){const state=this.campaign();return !!state&&(event.order<state.eventIndex+1||event.order===state.eventIndex+1&&['event-result-committed','season-complete'].includes(state.lifecycle));}
 image(event:Event){return imageUrl(event.image??legacyCircuitImage(event.trackId));}
 eventCountry(event:Event){return circuitCountry(event.trackId)||event.eventName||event.trackName;}
 portrait(id:string){const asset=portraits.portraits.find(driver=>'driver-'+driver.driverId===id);return asset?'/'+asset.runtimeUrl:'';}
 claim(id:string){return this.lobby()?.teams.find(team=>team.teamId===id);}
 online(id:string|null){return this.connection()==='Connected'&&this.players().some(player=>player.playerId===id);}
 unassigned(){return this.players().filter(player=>!this.lobby()?.teams.some(team=>team.playerId===player.playerId));}
 stage(){const state=this.campaign();if(state?.development?.status==='open')return 'Development';if(state?.nextPreparation)return 'Preparation';if(this.race())return this.race()!.lifecycle==='finished'?'Results':'Race';if(this.qualifying())return this.qualifying()!.session==='StartTyres'?'Starting tyres':this.qualifying()!.session;if(this.lobby()?.lifecycle==='preparing')return 'Preparation';return state?.lifecycle==='acquiring'?'Personnel':state?.lifecycle==='constructing'?'Base Car':state?.lifecycle==='season-complete'?'Results':'Waiting for host';}
 stages(){return [...(this.campaign()?.lifecycle==='acquiring'?[ 'Personnel','Base Car']:this.campaign()?.lifecycle==='constructing'?['Base Car']:[]),...(this.campaign()?.development?.status==='open'?['Development']:[]),'Preparation','Q1','Q2','Q3','Starting tyres','Race','Results'];}
 status(id:string){const state=this.campaign();if(state?.development?.status==='open')return state.development.readiness.find(team=>team.teamId===id)?.committed?'Development complete':'Choosing development';
  if(this.stage()==='Preparation'){const row=(this.preparation()?.readiness??state?.nextPreparation?.readiness??state?.readiness)?.find(team=>team.teamId===id);return row?.finalReady?'Preparation complete':row?.practiceSessions?'Practice session '+row.practiceSessions+' of 3':'Not yet started';}
  if(this.race())return this.race()!.lifecycle==='finished'?'Race complete':this.race()!.readiness?.find(team=>team.teamId===id)?.locked?'Race decision locked':'Racing';
  if(this.qualifying())return this.qualifying()!.teams.find(team=>team.teamId===id)?.locked?'Qualifying locked':'Choosing qualifying';
  if(state?.lifecycle==='constructing')return state.constructionReadiness?.find(team=>team.teamId===id)?.ready?'Base Car ready':'Building Base Car';return state?.lifecycle==='acquiring'?'Choosing roster':'Not yet started';}
 tone(id:string){const status=this.status(id);return status==='Not yet started'?'waiting':/complete|ready|locked/.test(status)?'ready':'progress';}
 teamName(id:string){return this.campaign()?.teams.find(team=>team.teamId===id)?.constructorName??id;}
 driverName(id:string){return this.qualifying()?.drivers.find(driver=>driver.entryId===id)?.name??id;}
 time(milliseconds:number|null){if(milliseconds===null)return 'No time';return Math.floor(milliseconds/60000)+':'+((milliseconds%60000)/1000).toFixed(3).padStart(6,'0');}
 classification():PublicClassification {const state=this.race()!;return {phase:state.phase+1,leaderLap:state.leaderLap,totalLaps:state.totalLaps,gapReference:'ahead',compact:true,rows:state.classification.map(car=>({position:car.position,driver:{id:car.driverId,code:car.driverId.slice(-2),name:car.name,team:{name:this.teamName(car.teamId),accent:'#ff685b'}},gap:car.gapToAhead,compound:car.compound,tyreAge:car.tyreAge,completedLaps:car.completedLaps,eligibleAtFinish:car.eligibleAtFinish,completedPitStops:car.completedPitStops,isFastestLap:car.isFastestLap,stopStatus:car.pitState==='in-pit-lane'?'in-pit-lane':'on-track'}))};}
}
