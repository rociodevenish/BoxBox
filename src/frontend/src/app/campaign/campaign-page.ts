import {UserNavigation} from '../ui/user-navigation';
import {ContentCard} from '../ui/content-card';
import {PreparationWorkbench} from './preparation-workbench';
import {RaceControl,RaceControlGate} from './race-control';
import {HostGate,raceControlGate} from './race-control-gate';
import {PhaseTimelineView,type PhaseTimeline} from '../ui/phase-timeline';
import {QualifyingDock} from './qualifying-dock';
import {RaceDock} from './race-dock';
import {TimingTower} from '../ui/timing/timing-tower';
import type {PublicClassification,PublicGap,TyreCompound} from '../ui/timing/public-classification.model';
import {PhaseResultCard,type ResultRow} from '../ui/phase-result-card';
import {ContentCardViewModel,PersonnelPresentation,FrozenDriver,CardImage,personnelCard,imageUrl,attributeLabel,legacyCircuitImage,circuitCountry} from '../ui/content-card.model';
import portraits from '../../../public/portraits/manifest.json';
import {Component,ElementRef,computed,effect,inject,signal,untracked,viewChild} from '@angular/core';
import type {User} from 'firebase/auth';
import {apiUrl} from '../api-url';
import {HubConnection,HubConnectionBuilder} from '@microsoft/signalr';
import type {ConstructorClaim,ConstructorLobby,LobbyPlayer} from '../shared/constructor-claim';
import {noTeamColour,type PitState} from '../race/public-car';
import {RaceBoard} from '../race-board/race-board';
import {DetailViewSetting,DetailViewToggle} from '../ui/detail-view';
import type {RaceBoardInput} from '../race-board/race-board.model';
import {openingReel,timelineReel,type OpeningResult} from '../race-board/highlights.model';
interface Event {image?:CardImage;eventId:string;order:number;trackId:string;trackName:string;trackSlug:string;eventName?:string;weekendStart?:string;weekendEnd?:string;summary?:string}
interface CreditEntry {commandId:string;credits:number;reason:string;personId:string|null;version:string|null;eventId:string|null}
interface EconomyTeam {personnelNames:Record<string,string>;teamId:string;balance:number;configuration:{version:string;creditsPerEvent:number};ledger:CreditEntry[]}
interface Team {teamId:string;constructorName:string;colour?:string;drivers:{personId:string;entryId:string;name:string;slug:string;code?:string;number?:number}[]}
/** A car's authored on-screen identity; the colour is the constructor's. */
interface CarIdentity {code:string;number?:number;colour:string}
interface Standing {id:string;position:number;points:number}
interface Weather {rainIntensity:number;wetness:number}
interface CircuitBrief {sessionId:string;circuit:{name:string;demands:Record<string,number>};weather?:Weather|null;laps?:number}
interface PreparationReadiness {sessionId:string;revision:number;lifecycle:string;readiness:Campaign['readiness'];circuit?:CircuitBrief['circuit'];weather?:Weather|null;laps?:number}
interface QualifyingRank {position:number;entryId:string;teamId:string;status:string;timeMilliseconds:number|null}
interface QualifyingProgress {sessionId:string;revision:number;session:string;lifecycle:string;paused?:boolean;suitability?:{compound:string;assessment:string}[]|null;windowRevision?:number;teams:{teamId:string;locked:boolean}[];drivers?:{entryId:string;name:string;teamId:string}[];results?:{session:string;ranking:QualifyingRank[]}[];grid?:QualifyingRank[];weather?:Weather|null;timeline?:PhaseTimeline|null}
interface RaceCar {driverId:string;name:string;teamId:string;position:number;completedLaps:number;progress:number;gapToAhead:PublicGap;compound:TyreCompound;tyreAge:number;pitState:PitState;eligibleAtFinish:boolean|null;completedPitStops:number;isFastestLap:boolean}
interface RaceProgress {sessionId:string;revision:number;phase:number;lifecycle:string;readiness:{teamId:string;locked:boolean}[]|null;leaderLap:number;totalLaps:number;weather?:Weather|null;paused?:boolean;windowRevision?:number;classification?:RaceCar[];safetyCar?:{driverId:string;incident:string}|null;weatherReaction?:{safetyCarActive:boolean}|null;timeline?:PhaseTimeline|null;opening?:OpeningResult|null}
interface AwaitingTeam {teamId:string;constructorName:string;step:string;status:'Locked'|'Deciding'|'Idle';idleSeconds:number;idleSinceUtc:string|null}
interface Awaiting {sessionId:string;revision:number;stage:string;waitingOn:string[];teams:AwaitingTeam[]}
export interface PitWall {round:number;country:string;circuit:string;image:string|null;mode:'Paddock'|'Live'|'Result';step:number;detail:string;now:string;traits:string[];between?:SeasonRound[]}
/** One stop on the between-rounds calendar: a finished or coming round, or the Develop break between them. */
export interface SeasonRound {label:string;country:string;state:'done'|'develop'|'to-come'}
export const weekendSteps=['Prep','Q1','Q2','Q3','Tyres','Grid','Race','Result'];
const referenceAnchorOf=(hash:string)=>/^#(campaign-(calendar|standings|credits|settings)|report-.+)$/.test(hash)?hash.substring(1):'';
// Weekends without a weather model run dry, so a missing snapshot means dry rather than unknown.
const weatherLabel=(weather?:Weather|null)=>!weather?'Dry':weather.wetness>.25?'Wet track':weather.rainIntensity>0?'Rain':'Dry';
interface Result {eventId:string;result:{hash:string;classification:{personId:string;position:number;status:string;laps:number;eligible:boolean}[]};awards:{personId:string;points:number}[]}
interface PersonnelCard {presentation?:PersonnelPresentation;id:string;name:string;role:string;price:number;effectLabel:string;attributes:Record<string,number>|null;driver?:FrozenDriver}
interface AcquisitionTeam {advice:{version:string;personId:string;reason:string}|null;teamId:string;revision:number;balance:number;startingCredit:number;minimumCarReserve:number;slot:string|null;activeTeamId:string|null;poolVersion:string;priceVersion:string;offers:PersonnelCard[];hires:{slot:string;personId:string}[];ledger:{commandId:string;credits:number;reason:string;personId:string|null}[];requiredSlots:string[];roster:PersonnelCard[];scoutTokens:number;scoutUnavailable:string|null;cursor:number;totalPicks:number;drawCount:number;completionReserve:number;remainingSlots:string[];rosterReady:boolean;hireOptions:{personId:string;canHire:boolean;reserveAfterHire:number;unavailable:string|null}[];reserveVersion:string;constructionMapping:{version:string;sourceVersion:string;minimumBudgetUnits:number;creditsPerBudgetUnit:number}}
interface DevelopmentQuote {id:string;version:string;cost:number;option:{id:string;name:string;baseCost:number;attribute:string;minimumGain:number;maximumGain:number;stackingCap:number;compromise:string};outcomeRange:string;risk?:unknown;personnel:{rosterVersion:string;managerEfficiency:number;managerDevelopment:number;technicalEfficiency:number;technicalQuality:number}}
interface PackageSource {packageId:string;version:number;name:string;strengths:Record<string,number>;compromises:Record<string,number>;completed:boolean}
interface PackageQuote {rush?:{version:string;standardCost:number;extraCost:number;aim:string;standardDistribution:{normal:number;partial:number;breakthrough:number;compromised:number;delay:number}};sourcePackage?:PackageSource;refinement?:string;targetVersion?:number;projectBaseCost?:number;distribution?:{normal:number;partial:number;breakthrough:number;compromised:number;delay:number};id:string;version:string;cost:number;template:{id:string;name:string;baseCost:number;strengths:Record<string,number>;compromises:Record<string,number>;applicability:string};timing:string;outcomeRange:string;personnel:DevelopmentQuote["personnel"]}
interface DevelopmentRecommendation {package?:{packageId:string;version:number};refinement?:string;rush?:boolean;actionKind:string;optionId:string|null;quoteId:string|null;cost:number;remainingCredits:number;futureReserve:number;affordableAlternatives:number;explanation:string}
interface DevelopmentTeam {help:{sessionId:string;playerId:string;helpLevel:'Standard'|'Assisted'|'Guided';autoAcceptRecommendation:boolean;canChange:boolean};optionSpecialties:Record<string,string>;advice:DevelopmentRecommendation|null;policyChoices:{source:string;recommendation:DevelopmentRecommendation}[];currentEventId:string;nextEventId:string;teamId:string;opportunityId:string;revision:number;assignmentRevision:number;balance:number;packageOptions:PackageQuote[];refinementOptions:PackageQuote[];projects:{actionKind:string;projectId:string;kind:string;status:string;completionEventId:string|null;explanation:string}[];currentCar:Record<string,number>;nextCar:Record<string,number>;options:DevelopmentQuote[];draft:{revision:number;actionKind:string;optionId:string|null;quote:DevelopmentQuote|null;packageQuote:PackageQuote|null};commitment:{actionKind:string;projectId:string;intendedEventId:string;quote:DevelopmentQuote|null;packageQuote:PackageQuote|null}|null;timing:string}
interface Campaign {gate?:HostGate|null;campaignName?:string;development?:{opportunityId:string;revision:number;status:string;canClose:boolean;missingTeamPolicy:string;readiness:{teamId:string;committed:boolean;source:string}[]}|null;constructionReadiness?:{teamId:string;ready:boolean;source:string}[];constructionRequired:boolean;acquisition:{automaticEnabled:boolean;deadline:string|null;timeoutPolicy:string;version:string;activeTeamId:string|null;slot:string|null;requiredSlots:number;filledSlots:number;scheduleVersion:string;initialOrder:string[];picks:{teamId:string;slot:string}[];cursor:number;allRostersReady:boolean}|null;campaignId:string;lifecycle:string;contentVersion:string;calendarVersion:string;mode:string;calendar:Event[];teams:Team[];eventIndex:number;weekendId:string;canStart:boolean;readiness:{teamId:string;finalReady:boolean;source:string;practiceSessions?:number}[];points:{version:string;byPosition:number[]};standings:{drivers:Standing[];constructors:Standing[]};results:Result[];nextPreparation:{eventId:string;sessionId:string;trackName:string;canStart:boolean;missingTeamPolicy:string;readiness:{teamId:string;finalReady:boolean;source:string;practiceSessions?:number}[]}|null}
interface ConstructionOption {id:string;name:string;cost:number;summary:string;modifiers:Record<string,number>}
interface ConstructionRecommendation {version:string;optionIds:string[];cost:number;remainingCredits:number;explanation:string;affordableAlternatives:number}
interface ConstructionTeam {recommendation?:ConstructionRecommendation|null;confirmed:{id:string;cost:number;finalRevision:number;commandId:string}|null;teamId:string;catalogue:{version:string;sourceVersion:string;mappingVersion:string;categories:{id:string;label:string;options:ConstructionOption[]}[]};draft:{revision:number;optionIds:string[]};preview:{cost:number;balance:number;remainingCredits:number;affordable:boolean;ratings:Record<string,number>;groups:Record<string,number>;driverFits:{driverId:string;name:string;compatibility:number;description:string}[];tracks:{trackId:string;name:string;strengths:string[];compromises:string[];demandSummary:string}[];explanation:string}}
type Display=Pick<Campaign,'campaignId'|'campaignName'|'lifecycle'|'contentVersion'|'calendar'|'teams'|'eventIndex'|'weekendId'|'readiness'|'nextPreparation'|'constructionReadiness'|'development'|'results'>&{revision:number;rostersReady:boolean;standings:Campaign['standings']|null};
interface Joined {campaign:Campaign;weekend:{lobby:ConstructorLobby;membership:{deviceId:string;playerId:string;isHost:boolean}}}
@Component({selector:'app-campaign-page',imports:[UserNavigation,ContentCard,PreparationWorkbench,RaceControl,PhaseTimelineView,QualifyingDock,RaceDock,TimingTower,PhaseResultCard,RaceBoard,DetailViewToggle],templateUrl:'./campaign-page.html',styleUrl:'./campaign-page.css'})
export class CampaignPage {
 /** The shared-screen Pit Wall: anonymous, read-only, and without host controls or any device's own team. */
 readonly tv=/^\/campaigns\/[^/]+\/tv$/.test(location.pathname);
 readonly fullDetail=inject(DetailViewSetting).full;
 readonly constructorClaims=signal<ConstructorClaim[]>([]);readonly ownPlayer=signal('');readonly isHost=signal(false);readonly lobbyLifecycle=signal('lobby');readonly lobbyConnection=signal('Connecting');
 readonly qualifyingProgress=signal<QualifyingProgress|null>(null);readonly endedTimeline=signal('');private readonly keptTimeline=signal<PhaseTimeline|null>(null);readonly raceProgress=signal<RaceProgress|null>(null);
 // Keys are "Kind:sessionId" so each stream maps onto a Subscribe<Kind>/Unsubscribe<Kind> hub pair.
 private streams=new Set<string>();
 readonly circuitBrief=signal<CircuitBrief|null>(null);private circuitBriefId='';
 private applyQualifying(snapshot:QualifyingProgress){if(snapshot.sessionId!==this.campaign()?.weekendId||snapshot.revision<(this.qualifyingProgress()?.revision??-1))return;this.qualifyingProgress.set(snapshot);
  // Opening the next window clears the server timeline, but its result stays on screen until that window plays.
  if(snapshot.timeline)this.keptTimeline.set(snapshot.timeline);else if(snapshot.lifecycle!=='awaiting-decisions')this.keptTimeline.set(null);}
 private applyRace(snapshot:RaceProgress){if(snapshot.sessionId!==this.campaign()?.weekendId||snapshot.revision<(this.raceProgress()?.revision??-1))return;const was=this.raceProgress()?.lifecycle;
  // The tower keeps the order from before a playback so it does not give away the laps still to play.
  const playing=!!snapshot.timeline&&snapshot.timeline.startsAtUtc!==this.raceTimelineEnded()&&!!this.raceProgress();if(!playing)this.raceShown.set(snapshot.classification??null);this.raceProgress.set(snapshot);
  // Only a campaign read commits the finished race, and it brings the Close round gate with it.
  if(snapshot.lifecycle==='finished'&&was!=='finished'&&!this.tv)void this.reloadCampaign();}
 readonly raceShown=signal<RaceCar[]|null>(null);private readonly raceTimelineEnded=signal('');
 raceTimelineEnd(startsAtUtc:string){this.raceTimelineEnded.set(startsAtUtc);this.raceShown.set(this.raceProgress()?.classification??null);}
 private wantedStreams(){const season=this.campaign();if(!season||season.lifecycle==='season-complete')return [];const id=season.weekendId,preparation=season.nextPreparation?.sessionId??(season.lifecycle==='event-preparation'?id:null),stage=this.lobbyLifecycle(),awaiting=this.awaitingSession();return [...(preparation?['Preparation:'+preparation]:[]),...(awaiting&&awaiting!==id?['Awaiting:'+awaiting]:[]),...(stage==='qualifying'?['Qualifying:'+id]:[]),...(stage==='started'?['Public:'+id]:[])];}
 private async syncSubscriptions(){
  void this.loadCircuitBrief();void this.loadAwaiting();const hub=this.lobbyHub;if(!hub||hub.state!=='Connected')return;const wanted=this.wantedStreams();
  for(const key of [...this.streams].filter(key=>!wanted.includes(key))){this.streams.delete(key);const split=key.indexOf(':');void hub.invoke('Unsubscribe'+key.slice(0,split),key.slice(split+1)).catch(()=>undefined);}
  for(const key of wanted.filter(key=>!this.streams.has(key))){
   this.streams.add(key);const split=key.indexOf(':'),kind=key.slice(0,split);
   try{const snapshot=await hub.invoke('Subscribe'+kind,key.slice(split+1));if(kind==='Preparation')this.applyPreparationReadiness(snapshot);else if(kind==='Awaiting')this.applyAwaiting(snapshot);else if(kind==='Qualifying')this.applyQualifying(snapshot);else this.applyRace(snapshot);}catch{this.streams.delete(key);}
  }
 }
 private headerSession(){const season=this.campaign();return season?.nextPreparation?.sessionId??(season?.development?.status==='open'?null:season?.weekendId)??null;}
 private async loadCircuitBrief(){
  const id=this.headerSession();if(!id||this.circuitBriefId===id)return;this.circuitBriefId=id;
  try{const brief=await this.request<CircuitBrief>('/api/lobbies/'+id+'/preparation');if(this.circuitBriefId===id)this.circuitBrief.set(brief);}catch{if(this.circuitBriefId===id)this.circuitBriefId='';}
 }
 pitWall():PitWall|null{
  const season=this.campaign();if(!season||season.lifecycle==='season-complete')return null;
  const upcoming=!!season.nextPreparation||season.development?.status==='open',event=season.calendar[season.eventIndex+(upcoming?1:0)];if(!event)return null;
  const brief=this.circuitBrief()?.sessionId===this.headerSession()?this.circuitBrief():null,race=this.raceProgress(),qualifying=this.qualifyingProgress(),live=!upcoming&&season.lifecycle==='active-weekend';
  const view=(mode:PitWall['mode'],step:number,detail:string,now:string,weather?:Weather|null|false):PitWall=>({round:event.order,country:this.eventCountry(event),circuit:brief?.circuit.name??event.trackName,image:this.eventImage(event),mode,step,detail,now:weather===false?now:now+' · '+weatherLabel(weather),traits:Object.entries(brief?.circuit.demands??{}).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([key])=>attributeLabel(key))});
  if(season.development?.status==='open'){const next=season.eventIndex+1;return {...view('Paddock',0,'Develop','Next: Round '+event.order+' · '+event.trackName,false),between:[...season.calendar.slice(0,next).map(round=>({label:'R'+round.order,country:this.eventCountry(round),state:'done' as const})),{label:'Develop',country:'',state:'develop' as const},...season.calendar.slice(next).map(round=>({label:'R'+round.order,country:this.eventCountry(round),state:'to-come' as const}))]};}
  if(!upcoming&&(race?.lifecycle==='finished'||season.lifecycle==='event-result-committed')){const laps=race?.totalLaps??Math.max(0,...(season.results.find(result=>result.eventId===event.eventId)?.result.classification.map(car=>car.laps)??[]));return view('Result',7,'Result',laps+' laps complete',false);}
  if(live&&race)return view('Live',6,'Race '+race.leaderLap+'/'+race.totalLaps,'Lap '+race.leaderLap+' of '+race.totalLaps,race.weather??brief?.weather);
  if(live&&qualifying?.lifecycle==='grid-ready')return view('Result',5,'Grid','Waiting for lights out',qualifying.weather??brief?.weather);
  if(live&&qualifying?.lifecycle==='starting-tyres')return view('Live',4,'Tyres','Choose starting tyres',qualifying.weather??brief?.weather);
  if(live&&qualifying){const session=Number(qualifying.session.slice(1))||1;return view('Live',session,qualifying.session,'Qualifying',qualifying.weather??brief?.weather);}
  if(live)return this.lobbyLifecycle()==='qualifying'?view('Live',1,'Q1','Qualifying',brief?.weather):view('Live',6,'Race','Race',brief?.weather);
  return view('Paddock',0,'Prep',brief?.laps?brief.laps+' laps':'Set up and practise',brief?.weather);
 }
 readonly weekendSteps=weekendSteps;
 nextCircuit(){const season=this.campaign();if(season?.development?.status!=='open')return null;const event=season.calendar[season.eventIndex+1];if(!event)return null;const brief=this.circuitBrief()?.sessionId===this.headerSession()?this.circuitBrief():null;return {round:event.order,country:this.eventCountry(event),circuit:brief?.circuit.name??event.trackName,image:this.eventImage(event),laps:brief?.laps??null,weather:brief?.weather?weatherLabel(brief.weather):null,traits:Object.entries(brief?.circuit.demands??{}).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([key])=>attributeLabel(key))};}
 driverStandings(){const season=this.campaign();if(!season)return [];return season.standings.drivers.length?season.standings.drivers:season.teams.flatMap(team=>team.drivers).map((driver,index)=>({id:driver.personId,position:index+1,points:0}));}
 readonly referenceOpen=signal(false);
 private readonly referenceClose=viewChild<ElementRef<HTMLButtonElement>>('referenceClose');
 // Hub anchors from bookmarks and report links open in the reference drawer.
 private referenceAnchor=referenceAnchorOf(location.hash);
 openReference(anchor=''){this.referenceOpen.set(true);setTimeout(()=>{this.referenceClose()?.nativeElement.focus();if(anchor)document.getElementById(anchor)?.scrollIntoView({block:'start'});});}
 closeReference(){this.referenceOpen.set(false);}
 constructorStandings(){const season=this.campaign();if(!season)return [];return season.standings.constructors.length?season.standings.constructors:season.teams.map((team,index)=>({id:team.teamId,position:index+1,points:0}));}
 readonly lobbyInfo=signal<ConstructorLobby|null>(null);readonly connectedPlayers=signal<LobbyPlayer[]>([]);
 private presenceRevision=-1;
 private applyPresence(snapshot:{sessionId:string;revision:number;players:LobbyPlayer[]}){if(snapshot.sessionId!==this.campaign()?.weekendId||snapshot.revision<this.presenceRevision)return;this.presenceRevision=snapshot.revision;this.connectedPlayers.set(snapshot.players);}
 teamClaim(teamId:string){return this.constructorClaims().find(team=>team.teamId===teamId);}
 readonly awaiting=signal<Awaiting|null>(null);readonly awaitingAnnouncement=signal('');private readonly awaitingClock=signal(Date.now());private awaitingReceived=Date.now();private awaitingId='';private awaitingTimer?:ReturnType<typeof setInterval>;
 // Next-event preparation runs in its own session while the finished weekend stays the lobby.
 private awaitingSession(){const season=this.campaign();return season?.nextPreparation?.sessionId??season?.weekendId??null;}
 private applyAwaiting(snapshot:Awaiting){
  const current=this.awaiting();if(snapshot.sessionId!==this.awaitingSession()||(current?.sessionId===snapshot.sessionId&&snapshot.revision<current.revision))return;
  const changes=current?.sessionId===snapshot.sessionId?snapshot.teams.filter(team=>current.teams.find(old=>old.teamId===team.teamId)?.status!==team.status).map(team=>team.constructorName+' is '+team.status):[];
  if(changes.length)this.awaitingAnnouncement.set(changes.join('. ')+'.');
  this.awaitingReceived=Date.now();this.awaitingClock.set(this.awaitingReceived);this.awaiting.set(snapshot);
  // Develop progress, and its close, reach the bench only through this stream.
  if(!this.tv&&(snapshot.stage==='development'||current?.stage==='development')&&current?.revision!==snapshot.revision)void this.reloadCampaign();
  this.awaitingTimer??=setInterval(()=>this.awaitingClock.set(Date.now()),15000);
 }
 private async loadAwaiting(force=false){
  const id=this.awaitingSession();if(!id||(!force&&this.awaitingId===id))return;this.awaitingId=id;
  try{const snapshot=await this.request<Awaiting>('/api/lobbies/'+id+'/awaiting');if(this.awaitingId===id)this.applyAwaiting(snapshot);}catch{if(this.awaitingId===id)this.awaitingId='';}
 }
 private awaitingRow(teamId:string){return this.awaiting()?.teams.find(team=>team.teamId===teamId);}
 idleLabel(team:AwaitingTeam){const seconds=Math.max(0,Math.floor(team.idleSeconds+(this.awaitingClock()-this.awaitingReceived)/1000));return seconds<60?'under 1 min':Math.floor(seconds/60)+' min';}
 awaitingView(){
  const snapshot=this.awaiting();if(!snapshot||!snapshot.teams.length||snapshot.stage==='lobby')return null;
  const names=snapshot.waitingOn.map(id=>snapshot.teams.find(team=>team.teamId===id)?.constructorName??this.teamName(id));
  const headline=names.length?'Waiting on '+(names.length===1?names[0]:names.slice(0,-1).join(', ')+' and '+names[names.length-1]):'All teams locked';
  const own=this.myConstructor()?.teamId;return {headline,rows:snapshot.teams.map(team=>({...team,own:team.teamId===own}))};
 }
 qualifyingDocks(){const qualifying=this.qualifyingProgress();if(this.tv||this.raceProgress()||!qualifying||!['awaiting-decisions','starting-tyres'].includes(qualifying.lifecycle)||!this.user()||!this.device)return [];return this.controlledTeams().filter(id=>qualifying.teams.some(team=>team.teamId===id)).map(teamId=>({sessionId:qualifying.sessionId,teamId,device:this.device}));}
 qualifyingStalled(){const qualifying=this.qualifyingProgress();return !this.raceProgress()&&(qualifying?.lifecycle==='awaiting-decisions'||qualifying?.lifecycle==='starting-tyres')&&!qualifying.paused&&!!this.awaiting()?.waitingOn.length;}
 async finishQualifying(){const qualifying=this.qualifyingProgress();if(!qualifying)return;await this.run(async()=>{await this.request('/api/lobbies/'+qualifying.sessionId+'/qualifying/finish',{commandId:crypto.randomUUID(),phase:Number(qualifying.session.slice(1)),windowRevision:qualifying.windowRevision});});}
 raceDocks(){const race=this.raceProgress();if(this.tv||!race||race.lifecycle!=='awaiting-decisions'||!this.user()||!this.device)return [];return this.controlledTeams().filter(id=>race.readiness?.some(team=>team.teamId===id)).map(teamId=>({sessionId:race.sessionId,teamId,device:this.device}));}
 raceStalled(){const race=this.raceProgress();return race?.lifecycle==='awaiting-decisions'&&!race.paused&&!!this.awaiting()?.waitingOn.length;}
 async finishRace(){const race=this.raceProgress();if(!race)return;await this.run(async()=>{await this.request('/api/lobbies/'+race.sessionId+'/race/finish',{commandId:crypto.randomUUID(),phase:race.phase,windowRevision:race.windowRevision});});}
 playbackPaused(){const race=this.raceProgress(),qualifying=this.qualifyingProgress();if(race)return race.lifecycle!=='finished'?!!race.paused:null;return qualifying&&qualifying.lifecycle!=='grid-ready'?!!qualifying.paused:null;}
 async setPaused(paused:boolean){const race=this.raceProgress()??this.qualifyingProgress();if(race)await this.run(async()=>{await this.request('/api/lobbies/'+race.sessionId+(paused?'/pause':'/resume'),{});});}
 safetyCarActive(){const race=this.raceProgress();return !!race&&(!!race.safetyCar||!!race.weatherReaction?.safetyCarActive);}
 raceTower():PublicClassification|null{const race=this.raceProgress(),rows=this.raceShown()??race?.classification;if(!race||!rows?.length)return null;
  return {phase:race.phase+1,leaderLap:race.leaderLap,totalLaps:race.totalLaps,gapReference:'ahead',compact:true,rows:rows.map(car=>({position:car.position,driver:{id:car.driverId,code:this.car(car.driverId)?.code??car.name,name:car.name,team:{name:this.teamName(car.teamId),accent:this.car(car.driverId)?.colour??noTeamColour}},gap:car.gapToAhead,compound:car.compound,tyreAge:car.tyreAge,completedLaps:car.completedLaps,eligibleAtFinish:car.eligibleAtFinish,completedPitStops:car.completedPitStops,isFastestLap:car.isFastestLap,stopStatus:car.pitState==='in-pit-lane'?'in-pit-lane':'on-track'}))};}
 /** The shared display's board reads the same rows as the tower, so it never runs ahead of it. */
 readonly raceBoard=computed<RaceBoardInput|null>(()=>{const race=this.raceProgress(),rows=this.raceShown()??race?.classification,season=this.campaign();if(!this.tv||!race||!rows?.length||!season)return null;const event=season.calendar[season.eventIndex];
  // The start has no Phase Timeline, so its highlight plays only while the opening result is the latest outcome.
  const reel=race.timeline?timelineReel(race.sessionId,race.timeline):race.opening?openingReel(race.sessionId,race.opening):null;
  const reelLive=race.timeline?this.raceTimelineEnded()!==race.timeline.startsAtUtc:race.lifecycle==='phase-result';
  return {sessionId:race.sessionId,trackId:event?.trackId??null,image:event?this.eventImage(event):null,circuit:this.pitWall()?.circuit??event?.trackName??'',totalLaps:race.totalLaps,finished:race.lifecycle==='finished'&&rows===race.classification,reel,reelLive,cars:rows.map(car=>({driverId:car.driverId,name:car.name,code:this.car(car.driverId)?.code??car.name,colour:this.car(car.driverId)?.colour??noTeamColour,position:car.position,completedLaps:car.completedLaps,progress:car.progress,pitState:car.pitState}))};});
 timelineOwnCars(timeline:PhaseTimeline){if(this.tv)return [];const own=this.controlledTeams();return (timeline.result.classification as {entryId:string;teamId:string}[]).filter(row=>own.includes(row.teamId)).map(row=>row.entryId);}
 ownCars(){const own=this.controlledTeams();return (this.raceProgress()?.classification??[]).filter(car=>own.includes(car.teamId)).map(car=>car.driverId);}
 /** The last resolved window: kept on screen while the next one is open, and its calls arrive once playback ends. */
 qualifyingResult(){
  const qualifying=this.qualifyingProgress(),timeline=qualifying?.timeline??(qualifying?.lifecycle==='awaiting-decisions'?this.keptTimeline():null);if(this.raceProgress()||!qualifying||!timeline||this.endedTimeline()!==timeline.startsAtUtc)return null;
  const names=new Map((qualifying.drivers??[]).map(driver=>[driver.entryId,driver.name])),own=new Set(this.controlledTeams()),order=['Q1','Q2','Q3'];
  const previous=qualifying.results?.find(result=>result.session===order[order.indexOf(timeline.phase)-1])?.ranking;
  const rows:ResultRow[]=(timeline.result.classification as QualifyingRank[]).map(row=>({position:row.position,entryId:row.entryId,driverName:names.get(row.entryId)??row.entryId,teamName:this.teamName(row.teamId),own:own.has(row.teamId),code:this.car(row.entryId)?.code,colour:this.car(row.entryId)?.colour,
   detail:row.timeMilliseconds===null?'No time':Math.floor(row.timeMilliseconds/60000)+':'+String(Math.floor(row.timeMilliseconds%60000/1000)).padStart(2,'0')+'.'+String(row.timeMilliseconds%1000).padStart(3,'0'),
   previousPosition:previous?.find(rank=>rank.entryId===row.entryId)?.position??null}));
  return {phase:timeline.phase,rows,calls:timeline.result.revealedCalls.map(call=>({teamName:this.teamName(call.teamId),driverName:names.get(call.entryId)??call.entryId,call:call.call}))};
 }
 gridView(){
  const qualifying=this.qualifyingProgress();if(this.raceProgress()||qualifying?.lifecycle!=='grid-ready'||!qualifying.grid?.length)return null;
  if(qualifying.timeline&&this.endedTimeline()!==qualifying.timeline.startsAtUtc)return null;
  const names=new Map((qualifying.drivers??[]).map(driver=>[driver.entryId,driver.name])),own=new Set(this.controlledTeams());
  const row=(rank:QualifyingRank)=>({position:rank.position,entryId:rank.entryId,driverName:names.get(rank.entryId)??rank.entryId,teamName:this.teamName(rank.teamId),code:this.car(rank.entryId)?.code,colour:this.car(rank.entryId)?.colour});
  return {pole:row(qualifying.grid.find(rank=>rank.position===1)??qualifying.grid[0]),own:qualifying.grid.filter(rank=>own.has(rank.teamId)).map(row)};
 }
 classificationView(){
  const season=this.campaign(),race=this.raceProgress();if(season?.lifecycle!=='event-result-committed'||season.nextPreparation||season.development?.status==='open')return null;
  if(race?.timeline&&this.raceTimelineEnded()!==race.timeline.startsAtUtc)return null;
  const result=season.results.find(report=>report.eventId===season.calendar[season.eventIndex]?.eventId);if(!result?.result.classification.length)return null;
  const teamOf=new Map(season.teams.flatMap(team=>team.drivers.map(driver=>[driver.personId,team.teamId] as const))),own=new Set(this.controlledTeams()),cars=new Map((race?.classification??[]).map(car=>[car.position,car]));
  const rows=[...result.result.classification].sort((a,b)=>a.position-b.position).map(entry=>{const car=cars.get(entry.position),teamId=teamOf.get(entry.personId)??'';
   return {position:entry.position,personId:entry.personId,driverName:this.driverName(entry.personId),teamName:this.teamName(teamId),own:own.has(teamId),code:this.car(entry.personId)?.code,colour:this.car(entry.personId)?.colour,points:this.awarded(result,entry.personId),fastest:!!car?.isFastestLap,
    strategy:car?car.completedPitStops+(car.completedPitStops===1?' stop':' stops')+' · '+car.compound:''};});
  const earlier=season.results.filter(report=>report.eventId!==result.eventId),before=earlier.length?this.constructorOrder(earlier):null;
  const constructors=season.standings.constructors.map(standing=>{const was=before?.get(standing.id);return {teamId:standing.id,teamName:this.teamName(standing.id),position:standing.position,points:standing.points,own:own.has(standing.id),movement:was===undefined||was===standing.position?'–':was>standing.position?'up '+(was-standing.position):'down '+(standing.position-was)};});
  const fastest=rows.find(row=>row.fastest);
  const gap=cars.get(2)?.gapToAhead,margin=gap?.kind==='time'?'by '+gap.seconds.toFixed(1)+'s ':gap?.kind==='laps'?'by '+gap.laps+(gap.laps===1?' lap ':' laps '):'',best=rows.find(row=>row.own);
  const recap=rows.length<2?rows[0].driverName+' wins.':rows[0].driverName+' wins '+margin+'from '+rows[1].driverName+'.'+(best?' Your best: '+best.driverName+' in P'+best.position+'.':'');
  return {rows,constructors,winner:rows[0],recap,fastest:fastest?fastest.driverName+' · '+fastest.teamName:null};
 }
 // Standings before this round, for the movement column; ties keep the calendar's team order.
 private constructorOrder(results:Result[]){
  const season=this.campaign()!,points=new Map(season.teams.map(team=>[team.teamId,results.reduce((total,report)=>total+team.drivers.reduce((sum,driver)=>sum+this.awarded(report,driver.personId),0),0)]));
  return new Map(season.teams.map(team=>team.teamId).sort((a,b)=>points.get(b)!-points.get(a)!).map((id,index)=>[id,index+1]));
 }
 isHumanTeam(teamId:string){return !!this.teamClaim(teamId)?.playerId;}
 paddockTeams(teams:Team[]){return [...teams.filter(team=>this.isHumanTeam(team.teamId)),...teams.filter(team=>!this.isHumanTeam(team.teamId))];}
 paddockStatus(teamId:string){
  if(!this.isHumanTeam(teamId))return {label:'AI · Ready',tone:'locked'};
  const row=this.awaitingRow(teamId);if(!row||this.awaiting()?.stage==='lobby')return null;
  return {label:row.step+' · '+row.status+(row.status==='Locked'?'':' · '+this.idleLabel(row)),tone:row.status.toLowerCase()};
 }
 playerConnected(playerId:string){return this.lobbyConnection()==='Connected'&&this.connectedPlayers().some(player=>player.playerId===playerId);}
 unassignedPlayers(){return this.connectedPlayers().filter(player=>player.playerId!==this.ownPlayer()&&!this.constructorClaims().some(team=>team.playerId===player.playerId));}
 currentStage(){const season=this.campaign();if(!season)return 'waiting';if(season.development?.status==='open')return 'development';if(season.nextPreparation||season.lifecycle==='event-preparation')return 'preparation';if(season.lifecycle==='acquiring')return 'acquisition';if(season.lifecycle==='constructing')return 'construction';if(season.lifecycle==='active-weekend'){if(this.raceProgress())return this.raceProgress()!.lifecycle==='finished'?'complete':'race';return this.qualifyingProgress()?.session.toLowerCase()??(this.lobbyLifecycle()==='qualifying'?'q1':'race');}return ['event-result-committed','season-complete'].includes(season.lifecycle)?'complete':'waiting';}
 teamStageTone(teamId:string){const label=this.teamStage(teamId);return label==='Not yet started'?'waiting':label.endsWith('complete')||label.endsWith('ready')||label.endsWith('locked')?'ready':'progress';}
 teamStage(teamId:string){const season=this.campaign();if(!season)return 'Not yet started';if(season.development?.status==='open'){const row=season.development.readiness.find(team=>team.teamId===teamId);return row?.committed?'Development complete':'Awaiting development decision';}if(season.nextPreparation||season.lifecycle==='event-preparation'){const row=(season.nextPreparation?.readiness??season.readiness).find(team=>team.teamId===teamId);return row?.finalReady?'Preparation complete':row?.practiceSessions?'Practice session '+row.practiceSessions+' of 3':'Not yet started';}if(season.lifecycle==='constructing')return season.constructionReadiness?.find(team=>team.teamId===teamId)?.ready?'Base Car ready':'Awaiting construction';if(season.lifecycle==='acquiring')return season.acquisition?.allRostersReady?'Roster ready':'Roster selection in progress';if(season.lifecycle==='active-weekend'&&this.raceProgress()){const race=this.raceProgress()!;return race.lifecycle==='finished'?'Race complete':race.readiness?.find(team=>team.teamId===teamId)?.locked?'Race decision locked':'Race in progress';}if(season.lifecycle==='active-weekend'&&this.qualifyingProgress()){const qualifying=this.qualifyingProgress()!;return qualifying.session+' · '+(qualifying.teams.find(team=>team.teamId===teamId)?.locked?'Qualifying locked':'Awaiting qualifying choices');}if(season.lifecycle==='active-weekend')return this.lobbyLifecycle()==='qualifying'?'Qualifying in progress':'Weekend in progress';if(season.lifecycle==='event-result-committed'||season.lifecycle==='season-complete')return 'Event complete';return 'Not yet started';}
 private lobbyHub?:HubConnection;private lobbyHubId='';private lobbyRevision=-1;private destroyed=false;
 private preparationRevisions=new Map<string,number>();readonly preparationRevision=signal<Record<string,number>>({});
 readonly nextDevice=signal('');readonly nextTeams=signal<string[]>([]);private joiningNext=false;
 preparationTargets(){const season=this.campaign();if(!season||!this.user()||this.currentStage()!=='preparation')return [];const next=season.nextPreparation,sessionId=next?.sessionId??season.weekendId,readiness=next?.readiness??season.readiness,device=next?this.nextDevice():this.device;if(!device)return [];return (next?this.nextTeams():this.controlledTeams()).filter(id=>readiness.some(team=>team.teamId===id)).map(teamId=>({sessionId,teamId,device}));}
 // Next-event preparation runs in the next weekend's lobby, so this device joins it before the workbench can load.
 private async joinNextPreparation(){
  const season=this.campaign(),uid=this.user()?.uid,next=season?.nextPreparation;if(!season||!uid||!next||season.development?.status==='open'||(!this.controlledTeams().length&&!this.myConstructor())||this.joiningNext)return;
  const stored=localStorage.getItem('household-device:'+uid+':'+next.sessionId);if(stored){this.nextDevice.set(stored);await this.loadNextTeams(next.sessionId,stored);return;}
  this.joiningNext=true;try{const joined=await this.request<Joined['weekend']>('/api/campaigns/'+season.campaignId+'/return',{nextEvent:true});this.remember(season.campaignId,joined,false);if(this.campaign()?.nextPreparation?.sessionId===joined.lobby.sessionId){this.nextDevice.set(joined.membership.deviceId);await this.loadNextTeams(joined.lobby.sessionId,joined.membership.deviceId);}}catch(error){this.error.set(error instanceof Error?error.message:'Next-event preparation unavailable.');}finally{this.joiningNext=false;}
 }
 // A device returning after the previous weekend finished controls nothing there, so its teams come from the next weekend.
 private async loadNextTeams(sessionId:string,device:string){try{const teams=await this.request<{teamId:string}[]>('/api/lobbies/'+sessionId+'/controllers?deviceId='+encodeURIComponent(device));if(this.campaign()?.nextPreparation?.sessionId===sessionId)this.nextTeams.set(teams.map(team=>team.teamId));}catch{}}
 private authUnsubscribe?:()=>void;
 myConstructor(){return this.tv?undefined:this.constructorClaims().find(team=>team.playerId===this.ownPlayer());}
 eventCountry(event:Event){return circuitCountry(event.trackId)||event.eventName||event.trackName;}
 nextEvent(){const season=this.campaign();if(!season)return null;const upcoming=season.lifecycle==='event-result-committed';return season.calendar[season.eventIndex+(upcoming?1:0)]??null;}
 eventImage(event:Event){return imageUrl(this.calendarView(event).image);}
 readonly failedEventImage=signal('');
 private applyPreparationReadiness(snapshot:PreparationReadiness){
  const season=this.campaign();if(!season||snapshot.revision<(this.preparationRevisions.get(snapshot.sessionId)??-1))return;
  this.preparationRevisions.set(snapshot.sessionId,snapshot.revision);this.preparationRevision.update(revisions=>({...revisions,[snapshot.sessionId]:snapshot.revision}));
  if(snapshot.circuit&&snapshot.sessionId===this.headerSession()){this.circuitBriefId=snapshot.sessionId;this.circuitBrief.set({sessionId:snapshot.sessionId,circuit:snapshot.circuit,weather:snapshot.weather,laps:snapshot.laps});}
  const ready=snapshot.lifecycle==='preparing'&&snapshot.readiness.length>0&&snapshot.readiness.every(team=>team.finalReady);
  if(season.lifecycle==='event-preparation'&&snapshot.sessionId===season.weekendId)this.campaign.set({...season,readiness:snapshot.readiness,canStart:ready,gate:this.liveGate(season.gate,snapshot,false)});
  else if(season.nextPreparation?.sessionId===snapshot.sessionId)this.campaign.set({...season,nextPreparation:{...season.nextPreparation,readiness:snapshot.readiness,canStart:ready&&season.development?.status!=='open'},gate:this.liveGate(season.gate,snapshot,true)});
 }
 canClaimConstructor(team:ConstructorClaim){return !this.busy()&&this.lobbyConnection()==='Connected'&&this.lobbyLifecycle()==='lobby'&&!team.playerId&&!this.myConstructor();}
 async claimConstructor(team:ConstructorClaim){if(this.canClaimConstructor(team))await this.claim(team.teamId);}
 async relinquishConstructor(team:ConstructorClaim){await this.run(async()=>{this.applyConstructorLobby(await this.request<ConstructorLobby>('/api/lobbies/'+this.campaign()!.weekendId+'/claims/release',{teamId:team.teamId,deviceId:this.device,assignmentRevision:team.assignmentRevision}));await this.loadControllers();});}
 async approveConstructor(team:ConstructorClaim){await this.run(async()=>{this.applyConstructorLobby(await this.request<ConstructorLobby>('/api/lobbies/'+this.campaign()!.weekendId+'/assignments',{teamId:team.teamId,playerId:team.playerId,deviceId:null,control:team.control}));await this.loadControllers();});}
 private applyConstructorLobby(lobby:ConstructorLobby){if(lobby.sessionId!==this.campaign()?.weekendId||lobby.revision<this.lobbyRevision)return;this.lobbyRevision=lobby.revision;this.lobbyInfo.set(lobby);this.constructorClaims.set(lobby.teams);this.lobbyLifecycle.set(lobby.lifecycle);void this.syncSubscriptions();}
 private async connectCampaignLobby(){
  const id=this.campaign()!.weekendId;if(this.destroyed||this.lobbyHubId===id)return;const previous=this.lobbyHubId;this.lobbyHubId=id;
  try{const hub=this.lobbyHub??await this.openLobbyHub();if(previous&&previous!==id)await hub.invoke('UnsubscribeLobby',previous).catch(()=>undefined);await this.joinLobby(hub);}catch{this.lobbyHubId='';this.lobbyConnection.set('Unavailable');}
 }
 // One connection serves the page for its lifetime; weekend and stage changes swap hub groups instead of reconnecting.
 private async openLobbyHub(){
  const hub=new HubConnectionBuilder().withUrl(apiUrl('/hubs/race'),this.tv?{}:{accessTokenFactory:()=>this.user()!.getIdToken()}).withAutomaticReconnect().build();this.lobbyHub=hub;
  hub.on('qualifyingSnapshot',(snapshot:QualifyingProgress)=>this.applyQualifying(snapshot));
  hub.on('publicSnapshot',(snapshot:RaceProgress)=>this.applyRace(snapshot));
  // A host's stage change reaches other devices only as a lobby lifecycle change, so they re-read the campaign then.
  hub.on('lobbySnapshot',(lobby:ConstructorLobby)=>{const moved=lobby.sessionId===this.campaign()?.weekendId&&lobby.lifecycle!==this.lobbyLifecycle();this.applyConstructorLobby(lobby);if(this.tv)void this.loadDisplay();else{void this.reloadOwnedTeams().catch(()=>this.lobbyConnection.set('Unavailable'));if(moved)void this.reloadCampaign();}});
  hub.on('lobbyPresence',(snapshot:{sessionId:string;revision:number;players:LobbyPlayer[]})=>this.applyPresence(snapshot));
  hub.on('nudge',(nudge:{teamId:string})=>{if(this.controlledTeams().includes(nudge.teamId))this.nudged.set(this.teamName(nudge.teamId));});
  hub.on('awaitingSnapshot',(snapshot:Awaiting)=>this.applyAwaiting(snapshot));
  hub.on('preparationSnapshot',(snapshot:PreparationReadiness)=>this.applyPreparationReadiness(snapshot));
  hub.onreconnecting(()=>{this.connectedPlayers.set([]);this.lobbyConnection.set('Reconnecting');});hub.onreconnected(()=>{this.streams.clear();void this.joinLobby(hub).catch(()=>this.lobbyConnection.set('Unavailable'));});hub.onclose(()=>{if(this.lobbyHub===hub)this.lobbyHub=undefined;this.lobbyHubId='';this.streams.clear();this.connectedPlayers.set([]);this.lobbyConnection.set('Disconnected');});
  try{await hub.start();}catch(error){this.lobbyHub=undefined;throw error;}
  return hub;
 }
 private async joinLobby(hub:HubConnection){
  const id=this.lobbyHubId;this.lobbyRevision=-1;this.presenceRevision=-1;this.connectedPlayers.set([]);this.qualifyingProgress.set(null);this.keptTimeline.set(null);this.raceProgress.set(null);this.raceShown.set(null);this.preparationRevisions.clear();
  if(this.tv)this.applyConstructorLobby(await hub.invoke<ConstructorLobby>('SubscribeLobbyDisplay',id));
  else{const joined=await hub.invoke<Joined['weekend']>('SubscribeLobby',id,this.device);this.ownPlayer.set(joined.membership.playerId);this.isHost.set(joined.membership.isHost);this.applyConstructorLobby(joined.lobby);}
  this.applyPresence(await this.request<{sessionId:string;revision:number;players:LobbyPlayer[]}>('/api/lobbies/'+id+'/presence'));await this.loadAwaiting(true);await this.reloadOwnedTeams();await this.syncSubscriptions();this.lobbyConnection.set('Connected');
 }
 private async reloadCampaign(){const season=this.campaign();if(!season)return;try{const fresh=await this.request<Campaign>('/api/campaigns/'+season.campaignId+'?deviceId='+encodeURIComponent(this.device));if(this.campaign()?.campaignId===fresh.campaignId){this.campaign.set(fresh);void this.syncSubscriptions();}}catch{}}
 private async reloadOwnedTeams(){const season=this.campaign();if(!season||this.destroyed||this.tv)return;const teams=await this.request<{teamId:string}[]>('/api/lobbies/'+season.weekendId+'/controllers?deviceId='+encodeURIComponent(this.device));if(this.campaign()?.weekendId===season.weekendId){const ids=teams.map(team=>team.teamId);if(this.controlledTeams().some(id=>!ids.includes(id))){this.closeDevelopment();this.closeEconomy();this.closePersonnel();this.closeConstruction();}this.controlledTeams.set(ids);void this.joinNextPreparation();}}
 ngOnDestroy(){this.destroyed=true;clearInterval(this.awaitingTimer);clearInterval(this.displayTimer);this.authUnsubscribe?.();void this.lobbyHub?.stop();}
 // The base href would send a bare fragment link to the home page.
 readonly dockLink=location.pathname+'#your-call';
 readonly creating=location.pathname==='/campaigns/new';
 readonly draftMode=signal('Competitive');readonly draftPersonnel=signal('preset');readonly draftContent=signal('');
 readonly customCampaignName=signal<string|null>(null);
 campaignName(){return this.customCampaignName()??`${this.draftMode()} · ${this.draftContent().includes('full-circuits')||this.draftContent().includes('cards')?'2026 Championship':'Monza & Monaco'} · ${this.draftPersonnel()==='acquisition'?'Build your roster':'Preset rosters'}`;}
 playerName(){return this.user()?.displayName?.trim()||localStorage.getItem('household-player-name')?.trim()||this.user()?.email?.split('@')[0]||'';}
 calendarView(event:Event):ContentCardViewModel{return {id:event.eventId,name:event.trackName,role:'Circuit',context:event.eventName,image:event.image??(this.campaign()?.contentVersion!=='release-2026-cards-v1'?legacyCircuitImage(event.trackId):null),facts:[{label:'Event',value:String(event.order)},...(event.weekendStart?[{label:'Weekend begins',value:event.weekendStart,wide:true},{label:'Weekend ends',value:event.weekendEnd??'',wide:true}]:[])],notes:event.summary?[event.summary]:[]};}
 personnelView(card:PersonnelCard){return personnelCard(card);}
 optionView(option:ConstructionOption):ContentCardViewModel{return {id:option.id,name:option.name,role:'Car option',priceLabel:option.cost+' credits',facts:Object.entries(option.modifiers).map(([key,value])=>({label:this.attributeLabel(key),value:(value>0?'+':'')+value})),notes:[option.summary,'Changes apply through the saved bounded construction rules.']};}
 carView(own:ConstructionTeam):ContentCardViewModel{return {id:own.teamId,name:own.confirmed?'Confirmed Base Car':'Saved draft',role:'Car',priceLabel:own.preview.cost+' credits',facts:Object.entries(own.preview.groups).map(([label,value])=>({label,value:value.toFixed(1)+' / 100'})),details:Object.entries(own.preview.ratings).map(([key,value])=>({label:this.attributeLabel(key),value:value.toFixed(1)+' / 100',state:key==='reliability'?'Conditional · existing mechanical-failure policy':'Implemented'})),notes:['Both cars share this Base Car. Source attributes and displayed groups come from the saved preview.']};}
 packageView(quote:PackageQuote):ContentCardViewModel{return {id:quote.id,name:quote.template.name,role:'Race Package',priceLabel:quote.cost+' credits',facts:[...Object.entries(quote.template.strengths).map(([key,value])=>({label:this.attributeLabel(key),value:'+'+value})),...Object.entries(quote.template.compromises).map(([key,value])=>({label:this.attributeLabel(key)+' compromise',value:String(value)}))],notes:[quote.template.applicability,'Creation and refinement spend the same development opportunity; completed versions are selected separately for free.']};}
 readonly development=signal<DevelopmentTeam|null>(null);private developmentGeneration=0;private developmentDevice='';
 closeDevelopment(){this.developmentGeneration++;this.development.set(null);}
 readonly benchTeam=signal<string|null>(null);private readonly pageVisible=signal(!document.hidden);private developmentLoading='';
 benchTarget(){const teams=this.controlledTeams(),chosen=this.benchTeam();return chosen&&teams.includes(chosen)?chosen:teams.find(id=>!this.benchDone(id))??teams[0]??null;}
 async openDevelopment(teamId:string){this.closeEconomy();this.closePersonnel();this.closeConstruction();await this.loadDevelopment(teamId);}
 private async loadDevelopment(teamId:string){const generation=++this.developmentGeneration;this.development.set(null);this.developmentLoading=teamId;try{await this.run(async()=>{
  const season=this.campaign()!;const joined=await this.request<Joined['weekend']>('/api/campaigns/'+season.campaignId+'/return',{nextEvent:!!season.nextPreparation,deviceId:localStorage.getItem('household-device:'+this.user()!.uid+':'+(season.nextPreparation?.sessionId??season.weekendId))??this.device});
  this.remember(season.campaignId,joined,false);this.developmentDevice=joined.membership.deviceId;
  const own=await this.request<DevelopmentTeam>('/api/campaigns/'+season.campaignId+'/development/teams/'+teamId+'?deviceId='+encodeURIComponent(this.developmentDevice));if(generation===this.developmentGeneration)this.development.set(own);
 });}finally{if(this.developmentLoading===teamId)this.developmentLoading='';}}
 private developmentKey(kind:string){const own=this.development()!;return 'campaign-development:'+this.campaign()!.campaignId+':'+own.teamId+':'+own.opportunityId+':'+kind;}
 pendingDevelopment(kind:string){return !!this.development()&&localStorage.getItem(this.developmentKey(kind))!==null;}
 async draftDevelopment(optionId:string|null){await this.developmentCommand('draft',optionId);}
 async draftRefinement(quote:PackageQuote){await this.developmentCommand('draft',quote.template.id,quote);}
 async draftPackage(quote:PackageQuote){await this.developmentCommand('draft',quote.template.id,quote);}
 // Present saved quote wording without changing its identity, timing or outcome probabilities.
 developmentExplanation(text:string){return text
  .replaceAll('The same project class draw supplies every outcome.',"The displayed probabilities describe this project's one outcome.")
  .replaceAll('No second staff discount or independent risk draw is added.',"The staff discount is already included; the displayed probabilities describe this project's one outcome.")
  .replaceAll('no extra hazard draw',"these probabilities describe the project's one outcome")
  .replaceAll('This frozen scenario','This quoted scenario')
  .replaceAll('This creates a new immutable version and never edits a frozen weekend.','This creates a new version and keeps any weekend already locked for qualifying unchanged.');}
 packageQuotes(){return this.development()?.packageOptions.filter(quote=>!quote.rush)??[];}
 refinementQuotes(){return this.development()?.refinementOptions.filter(quote=>!quote.rush)??[];}
 rushFor(quote:PackageQuote){const own=this.development();return [...own?.packageOptions??[],...own?.refinementOptions??[]].find(candidate=>!!candidate.rush&&candidate.template.id===quote.template.id&&candidate.sourcePackage?.packageId===quote.sourcePackage?.packageId&&candidate.sourcePackage?.version===quote.sourcePackage?.version&&candidate.refinement===quote.refinement&&candidate.targetVersion===quote.targetVersion);}
 refinementName(kind:string){return ({strengthen:'Strengthen',"reduce-compromise":'Reduce compromise',"broaden-usefulness":'Broaden usefulness'} as Record<string,string>)[kind]??kind;}
 async setDevelopmentHelp(helpLevel:string){const own=this.development();if(!own||!own.help.canChange||this.busy())return;const generation=this.developmentGeneration;await this.run(async()=>{try{await this.request('/api/lobbies/'+own.help.sessionId+'/players/'+own.help.playerId+'/assistance',{helpLevel,autoAcceptRecommendation:own.help.autoAcceptRecommendation});const updated=await this.request<DevelopmentTeam>('/api/campaigns/'+this.campaign()!.campaignId+'/development/teams/'+own.teamId+'?deviceId='+encodeURIComponent(this.developmentDevice));if(generation===this.developmentGeneration)this.development.set(updated);}catch(error){if((error as {status?:number}).status===403)this.closeDevelopment();throw error;}});}
 async recommendDevelopment(){await this.developmentCommand('recommend');}
 async commitDevelopment(){await this.developmentCommand('commit');}
 async fund(optionId:string|null,quote?:PackageQuote){await this.developmentCommand('draft',optionId,quote);if(this.development()?.draft.revision&&!this.development()?.commitment)await this.commitDevelopment();}
 benchPersonnel(teamId:string){return this.campaign()?.teams.find(team=>team.teamId===teamId)?.drivers.map(driver=>driver.name).join(' · ')||'No drivers';}
 benchConstruction(teamId:string){const row=this.campaign()?.constructionReadiness?.find(team=>team.teamId===teamId);return row?(row.ready?'Base Car ready':'Base Car pending'):'Preset car';}
 benchDone(teamId:string){return !!this.campaign()?.development?.readiness.find(team=>team.teamId===teamId)?.committed;}
 async doneForRound(teamId:string){if(this.development()?.teamId!==teamId)await this.openDevelopment(teamId);const own=this.development();if(!own||own.commitment)return;if(!own.draft.revision&&!this.pendingDevelopment('commit'))await this.draftDevelopment(null);await this.commitDevelopment();await this.reloadCampaign();}
 private async developmentCommand(kind:'draft'|'commit'|'recommend',optionId?:string|null,packageChoice?:PackageQuote){if(this.busy()||!this.development())return;await this.run(async()=>{
  const own=this.development()!;const generation=this.developmentGeneration;const key=this.developmentKey(kind);let saved=localStorage.getItem(key);
  if(!saved){const quote=own.options.find(q=>q.option.id===optionId),packageQuote=packageChoice??own.packageOptions?.find(q=>q.template.id===optionId);saved=JSON.stringify({commandId:crypto.randomUUID(),opportunityId:own.opportunityId,revision:own.revision,assignmentRevision:own.assignmentRevision,...(kind==='recommend'?{}:kind==='commit'?{draftRevision:own.draft.revision,quoteId:own.draft.quote?.id??own.draft.packageQuote?.id??null}:{actionKind:packageQuote?.sourcePackage?'PackageRefinement':packageQuote?'PackageCreation':optionId?'PermanentRefinement':'Save',optionId:optionId??null,quoteId:packageChoice?.id??quote?.id??packageQuote?.id??null,...(packageQuote?.sourcePackage?{package:{packageId:packageQuote.sourcePackage.packageId,version:packageQuote.sourcePackage.version},refinement:packageQuote.refinement}:{}),...(packageQuote?.rush?{rush:true}:{})})});localStorage.setItem(key,saved);}
  try{const updated=await this.request<DevelopmentTeam>('/api/campaigns/'+this.campaign()!.campaignId+'/development/teams/'+own.teamId+'/'+kind+'?deviceId='+encodeURIComponent(this.developmentDevice),JSON.parse(saved));if(generation===this.developmentGeneration)this.development.set(updated);}
  catch(error){const status=(error as {status?:number}).status;if(status&&status>=400&&status<500){localStorage.removeItem(key);if(status===403)this.closeDevelopment();}throw error;}
  localStorage.removeItem(key);this.campaign.set(await this.request<Campaign>('/api/campaigns/'+this.campaign()!.campaignId+'?deviceId='+encodeURIComponent(this.device)));
 });}
 readonly economy=signal<EconomyTeam|null>(null);private economyGeneration=0;
 async openEconomy(teamId:string){this.closePersonnel();this.closeConstruction();const generation=++this.economyGeneration;this.economy.set(null);await this.run(async()=>{const own=await this.request<EconomyTeam>('/api/campaigns/'+this.campaign()!.campaignId+'/economy/teams/'+teamId+'?deviceId='+encodeURIComponent(this.device));if(generation===this.economyGeneration)this.economy.set(own);});}
 closeEconomy(){this.economyGeneration++;this.economy.set(null);}
 creditLabel(entry:CreditEntry){return entry.reason==='starting-credit'?'Starting credit':entry.reason==='base-car-construction'?'Base Car construction':entry.reason==='event-income'?'Event income · '+this.reportName(entry.eventId!):entry.reason==='permanent-development'?'Permanent refinement':entry.reason==='personnel-hire'?'Personnel hire · '+(this.economy()?.personnelNames[entry.personId!]??entry.personId):entry.reason;}
 creditBalance(index:number){return this.economy()!.ledger.slice(0,index+1).reduce((balance,entry)=>balance+entry.credits,0);}
 driverName(id:string){return this.campaign()?.teams.flatMap(t=>t.drivers).find(d=>d.personId===id)?.name??id;}
 teamName(id:string){return this.campaign()?.teams.find(t=>t.teamId===id)?.constructorName??id;}
 teamColour(id:string){return this.campaign()?.teams.find(t=>t.teamId===id)?.colour??noTeamColour;}
 private readonly identities=computed(()=>{const cars=new Map<string,CarIdentity>();
  for(const team of this.campaign()?.teams??[])for(const driver of team.drivers){const car={code:driver.code??driver.name,number:driver.number,colour:team.colour??noTeamColour};cars.set(driver.entryId,car);cars.set(driver.personId,car);}
  return cars;});
 /** Looks a car up by entry id or by the driver's person id. */
 car(id:string){return this.identities().get(id);}
 /** Race numbers by entry id, for the dock driver cards. */
 readonly numbers=computed(()=>new Map([...this.identities()].flatMap(([id,car])=>car.number===undefined?[]:[[id,car.number] as const])));
 awarded(result:Result,id:string){return result.awards.find(a=>a.personId===id)?.points??0;}
 reportName(id:string){return this.campaign()?.calendar.find(e=>e.eventId===id)?.trackName??id;}
 hasReport(id:string){return this.campaign()?.results.some(r=>r.eventId===id);}
 previousPoints(result:Result,id:string){let total=0;for(const report of this.campaign()?.results??[]){if(report.eventId===result.eventId)break;total+=this.awarded(report,id);}return total;}
 readonly failedTrackAssets=signal<string[]>([]);
 trackAssetFailed(id:string){this.failedTrackAssets.update(ids=>ids.includes(id)?ids:[...ids,id]);}
 trackImage(id:string){return legacyCircuitImage(id)?.url??'';}
 portrait(id:string){const asset=portraits.portraits.find(driver=>'driver-'+driver.driverId===id);return asset?'/'+asset.runtimeUrl:'';}
 readonly failedConstructionAssets=signal<string[]>([]);
 constructionAssetFailed(id:string){this.failedConstructionAssets.update(ids=>ids.includes(id)?ids:[...ids,id]);}
 readonly constructionHelp=signal<'Assisted'|'Guided'>('Assisted');readonly construction=signal<ConstructionTeam|null>(null);readonly constructionSelections=signal<string[]>([]);private constructionGeneration=0;
 readonly personnel=signal<AcquisitionTeam|null>(null);readonly controlledTeams=signal<string[]>([]);
 readonly campaign=signal<Campaign|null>(null);readonly user=signal<User|null>(null);readonly error=signal('');readonly busy=signal(false);readonly ready=signal(false);
 private device='';private personnelGeneration=0;private creation=localStorage.getItem('campaign-create-command')??crypto.randomUUID();private start=crypto.randomUUID();
 constructor(){effect(()=>{if(this.campaign()&&this.referenceAnchor&&!this.tv){const anchor=this.referenceAnchor;this.referenceAnchor='';untracked(()=>this.openReference(anchor));}});addEventListener('hashchange',()=>{const anchor=referenceAnchorOf(location.hash);if(anchor&&this.campaign()&&!this.tv)this.openReference(anchor);});effect(()=>{const team=this.benchTarget(),loaded=this.development()?.teamId;if(this.tv||this.campaign()?.development?.status!=='open'||!team||!this.user()||!this.pageVisible()||loaded===team||this.developmentLoading===team)return;untracked(()=>void this.loadDevelopment(team));});document.addEventListener('visibilitychange',()=>{this.pageVisible.set(!document.hidden);if(document.hidden){this.closeDevelopment();this.closeEconomy();this.closePersonnel();this.closeConstruction();}});void this.run(async()=>{
  if(this.tv){await this.loadDisplay();this.displayTimer=setInterval(()=>void this.loadDisplay(),5000);return;}
  const config=await this.request<{projectId:string;apiKey:string;emulatorUrl:string|null}>('/api/auth/config');
  const {initializeApp}=await import('firebase/app');const sdk=await import('firebase/auth');const auth=sdk.getAuth(initializeApp({projectId:config.projectId,apiKey:config.apiKey}));
  if(config.emulatorUrl)sdk.connectAuthEmulator(auth,config.emulatorUrl,{disableWarnings:true});
  await new Promise<void>(resolve=>{this.authUnsubscribe=sdk.onAuthStateChanged(auth,user=>{if(this.user()?.uid!==user?.uid){this.controlledTeams.set([]);this.closeDevelopment();this.closeEconomy();this.closePersonnel();this.closeConstruction();void this.lobbyHub?.stop();}this.user.set(user);resolve();});});this.ready.set(true);
  const id=location.pathname.split('/')[2];if(id&&id!=='new'&&this.user()){
   const weekend=localStorage.getItem('campaign-weekend:'+id);this.device=weekend?localStorage.getItem('household-device:'+this.user()!.uid+':'+weekend)??'':'';
   const joined=await this.request<Joined['weekend']>('/api/campaigns/'+id+'/return',{deviceId:this.device||null});this.remember(id,joined);
   this.campaign.set(await this.request<Campaign>('/api/campaigns/'+id+'?deviceId='+encodeURIComponent(this.device)));await this.loadControllers();
  }
 });}
 private displayRevision=-1;private displayLoading?:Promise<void>;private displayAgain=false;private displayTimer?:ReturnType<typeof setInterval>;
 // Campaign lifecycle changes have no hub event, so the TV re-reads the public display on lobby changes and on a slow poll.
 private async loadDisplay():Promise<void>{
  if(this.displayLoading){this.displayAgain=true;return this.displayLoading;}
  this.displayLoading=(async()=>{try{do{this.displayAgain=false;
   const display=await this.request<Display>('/api/campaigns/'+location.pathname.split('/')[2]+'/display'),previous=this.campaign();
   if(this.destroyed)return;this.error.set('');if(display.revision===this.displayRevision)continue;this.displayRevision=display.revision;
   this.campaign.set({...display,mode:'',calendarVersion:'',canStart:false,constructionRequired:false,points:{version:'',byPosition:[]},standings:display.standings??{drivers:[],constructors:[]},acquisition:display.rostersReady?null:{allRostersReady:false} as Campaign['acquisition']});
   if(previous?.weekendId!==display.weekendId||previous.lifecycle!==display.lifecycle)await this.loadControllers();else await this.syncSubscriptions();
  }while(this.displayAgain&&!this.destroyed);}catch(error){this.error.set(error instanceof Error?error.message:'TV display unavailable.');}finally{this.displayLoading=undefined;}})();
  return this.displayLoading;
 }
 private async request<T>(path:string,input?:unknown):Promise<T>{const token=await this.user()?.getIdToken();const response=await fetch(apiUrl(path),{method:input===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:input===undefined?undefined:JSON.stringify(input)});const result=await response.json();if(!response.ok)throw Object.assign(new Error(result.message??'Campaign unavailable. Retry.'),{status:response.status});return result;}
 private async run(action:()=>Promise<void>){this.busy.set(true);this.error.set('');try{await action();}catch(error){this.error.set(error instanceof Error?error.message:'Campaign unavailable.');}finally{this.busy.set(false);}}
 async create(name:string,mode:string,personnelMode="preset",contentVersion="",campaignName=this.campaignName()){await this.run(async()=>{
  localStorage.setItem('campaign-create-command',this.creation);
  const joined=await this.request<Joined>('/api/campaigns',{commandId:this.creation,name,campaignName:campaignName.trim(),mode,personnelMode,...(contentVersion?{contentVersion}:{}),calendar:(contentVersion==='release-2026-full-circuits-v1'||contentVersion==='release-2026-cards-v1')?'full':'short',seed:123,laps:6});
  this.device=joined.weekend.membership.deviceId;localStorage.setItem('household-device:'+this.user()!.uid+':'+joined.weekend.lobby.sessionId,this.device);
  localStorage.setItem('campaign-weekend:'+joined.campaign.campaignId,joined.weekend.lobby.sessionId);localStorage.removeItem('campaign-create-command');
  history.replaceState(null,'','/campaigns/'+joined.campaign.campaignId);this.campaign.set(joined.campaign);await this.loadControllers();
 });}
 async claim(teamId:string){await this.run(async()=>{this.applyConstructorLobby(await this.request<ConstructorLobby>('/api/lobbies/'+this.campaign()!.weekendId+'/claims',{teamId,deviceId:this.device}));await this.loadControllers();});}
 private async loadControllers(){const season=this.campaign();if(!season)return;if(season.lifecycle==='season-complete'){this.closeDevelopment();this.closeEconomy();this.closePersonnel();this.closeConstruction();this.controlledTeams.set([]);void this.lobbyHub?.stop();return;}this.applyConstructorLobby(await this.request<ConstructorLobby>('/api/lobbies/'+season.weekendId));await this.reloadOwnedTeams();await this.connectCampaignLobby();}
 async openPersonnel(teamId:string){const generation=++this.personnelGeneration;this.personnel.set(null);await this.run(async()=>{const own=await this.request<AcquisitionTeam>('/api/campaigns/'+this.campaign()!.campaignId+'/acquisition/teams/'+teamId+'?deviceId='+encodeURIComponent(this.device));if(generation===this.personnelGeneration)this.personnel.set(own);});}
 closePersonnel(){this.personnelGeneration++;this.personnel.set(null);}
 carAttributes(car:Record<string,number>){return Object.entries(car);}
 attributes(card:PersonnelCard){return Object.entries(card.driver?.ratings??card.attributes??{});}
 developmentText(text:string){return text.replace(/[a-z]+(?:[A-Z][a-z]+)+/g,key=>this.attributeLabel(key));}
 changedDevelopmentAttributes(){const own=this.development();return Object.entries(own?.currentCar??{}).filter(([key,value])=>value!==own?.nextCar[key]);}
 attributeLabel=attributeLabel;
 hireOption(id:string){return this.personnel()?.hireOptions.find(option=>option.personId===id);}
 rosterSlot(id:string){return this.slotLabel(this.personnel()?.hires.find(h=>h.personId===id)?.slot??'');}
 filledSlot(slot:string){return this.personnel()?.hires.some(h=>h.slot===slot)??false;}
 slotLabel(slot:string){return slot.replaceAll('-',' ');}
 private hireKey(){return 'campaign-hire:'+this.campaign()!.campaignId+':'+this.personnel()!.teamId;}
 pendingHire(){return this.personnel()?localStorage.getItem(this.hireKey())!==null:false;}
 async hire(personId?:string){await this.run(async()=>{
  if(await this.personnelCommand('hire',personId?{personId}:undefined))this.campaign.set(await this.request<Campaign>('/api/campaigns/'+this.campaign()!.campaignId+'?deviceId='+encodeURIComponent(this.device)));
 });}
 private scoutKey(){return 'campaign-scout:'+this.campaign()!.campaignId+':'+this.personnel()!.teamId;}
 pendingScout(){return this.personnel()?localStorage.getItem(this.scoutKey())!==null:false;}
 async scout(){await this.run(async()=>{await this.personnelCommand('scout',{});});}
 private async personnelCommand(kind:'hire'|'scout',input?:{personId?:string}):Promise<boolean>{
  const own=this.personnel()!;const generation=this.personnelGeneration;const key=kind==='hire'?this.hireKey():this.scoutKey();let saved=localStorage.getItem(key);
  if(!saved){if(!input)return false;saved=JSON.stringify({commandId:crypto.randomUUID(),revision:own.revision,teamId:own.teamId,...input});localStorage.setItem(key,saved);}
  try{const updated=await this.request<AcquisitionTeam>('/api/campaigns/'+this.campaign()!.campaignId+'/acquisition/teams/'+own.teamId+'/'+kind+'?deviceId='+encodeURIComponent(this.device),JSON.parse(saved));if(generation===this.personnelGeneration)this.personnel.set(updated);}catch(error){const status=(error as {status?:number}).status;if(status&&status>=400&&status<500)localStorage.removeItem(key);throw error;}
  localStorage.removeItem(key);return true;
 }
 baseCarReady(teamId:string){return this.campaign()?.constructionReadiness?.some(team=>team.teamId===teamId&&team.ready)??false;}
 async activatePersonnel(){await this.change('/acquisition/activate',{});}
 pendingAutomaticConstruction(){return !!this.campaign()&&localStorage.getItem('campaign-car-automatic:'+this.campaign()!.campaignId)!==null;}
 async automaticConstruction(){if(this.busy())return;this.closeConstruction();await this.run(async()=>{const key='campaign-car-automatic:'+this.campaign()!.campaignId;const commandId=localStorage.getItem(key)??crypto.randomUUID();localStorage.setItem(key,commandId);try{this.campaign.set(await this.request<Campaign>('/api/campaigns/'+this.campaign()!.campaignId+'/construction/automatic',{commandId}));localStorage.removeItem(key);}catch(error){const status=(error as {status?:number}).status;if(status&&status>=400&&status<500)localStorage.removeItem(key);throw error;}});}
 async prepare(){await this.change('/prepare',{});}
 async refresh(){this.closeDevelopment();this.closeEconomy();this.closePersonnel();this.closeConstruction();await this.run(async()=>{this.campaign.set(await this.request<Campaign>('/api/campaigns/'+this.campaign()!.campaignId+'?deviceId='+encodeURIComponent(this.device)));await this.loadControllers();});}
 async begin(){await this.change('/start',{commandId:this.start});}
 readonly nudged=signal('');
 private liveGate(gate:HostGate|null|undefined,snapshot:PreparationReadiness,nextEvent:boolean){if(gate?.kind!=='start-qualifying'||gate.nextEvent!==nextEvent)return gate;const waitingOn=snapshot.readiness.filter(team=>!team.finalReady).map(team=>team.teamId);return {...gate,waitingOn,ready:snapshot.readiness.length>0&&!waitingOn.length};}
 raceControlGate():RaceControlGate|null{
  const season=this.campaign(),gate=season?.gate;
  return raceControlGate({lifecycle:season?.lifecycle,stalledOn:this.raceStalled()||this.qualifyingStalled()?this.awaiting()!.waitingOn.length:null,
   manualAcquisition:!!season?.acquisition&&!season.acquisition.automaticEnabled,pendingAutomaticConstruction:season?.lifecycle==='constructing'&&this.pendingAutomaticConstruction(),
   pole:this.gridView()?.pole.driverName??null,classificationHeld:gate?.kind==='close-round'&&!!this.classificationView(),gate,
   developmentWaiting:gate?.kind==='start-round'?this.developmentWaiting(gate):0,nextRound:this.nextEvent()?.order});
 }
 async passGate(aiFinishes=false){const lifecycle=this.campaign()?.lifecycle;if(lifecycle==='created')return this.prepare();if(lifecycle==='acquiring')return this.activatePersonnel();if(lifecycle==='constructing')return this.automaticConstruction();if(aiFinishes&&this.raceStalled())return this.finishRace();if(aiFinishes&&this.qualifyingStalled())return this.finishQualifying();if(this.gridView())return this.lightsOut();const gate=this.campaign()?.gate;if(gate?.kind==='close-round')return this.prepareNext();if(gate?.kind==='start-round')return this.startRound(aiFinishes);if(gate?.kind!=='start-qualifying')return;if(gate.nextEvent)await this.startNext(aiFinishes);else await this.change('/start',{commandId:this.start,aiFinishes});}
 async lightsOut(){const qualifying=this.qualifyingProgress();if(qualifying)await this.run(async()=>{this.applyQualifying(await this.request<QualifyingProgress>('/api/lobbies/'+qualifying.sessionId+'/qualifying/lights-out',{}));});}
 approvals(){const lifecycle=this.campaign()?.lifecycle;return this.lobbyConnection()!=='Connected'||!(this.myConstructor()||lifecycle==='created'||lifecycle==='acquiring'||lifecycle==='constructing')?[]:this.constructorClaims().filter(team=>team.playerId&&!team.approved).map(team=>({teamId:team.teamId,name:team.constructorName}));}
 async approve(teamId:string){const team=this.teamClaim(teamId);if(team)await this.approveConstructor(team);}
 idleTeams(){const own=this.controlledTeams();return (this.awaiting()?.teams??[]).filter(team=>team.status==='Idle'&&!own.includes(team.teamId)).map(team=>({teamId:team.teamId,name:team.constructorName}));}
 async nudge(teamId:string){const id=this.awaitingSession();if(id)await this.run(async()=>{await this.request('/api/lobbies/'+id+'/nudge',{teamId});});}
 private remember(id:string,joined:Joined['weekend'],current=true){if(current){this.ownPlayer.set(joined.membership.playerId);this.isHost.set(joined.membership.isHost);this.device=joined.membership.deviceId;localStorage.setItem('campaign-weekend:'+id,joined.lobby.sessionId);}localStorage.setItem('household-device:'+this.user()!.uid+':'+joined.lobby.sessionId,joined.membership.deviceId);localStorage.setItem('weekend-campaign:'+joined.lobby.sessionId,id);}
 async prepareNext(){await this.change('/next/prepare',{});}
 async startRound(aiFinishes=false){await this.change('/next/round',{commandId:crypto.randomUUID(),aiFinishes});}
 // The live board can be ahead of the campaign read; whichever says fewer teams are still developing wins.
 private developmentWaiting(gate:HostGate){const live=this.awaiting();return live?.stage==='development'?Math.min(live.waitingOn.length,gate.waitingOn.length):gate.waitingOn.length;}
 async startNext(aiFinishes=false){await this.change('/next/start',{commandId:this.start,aiFinishes});const season=this.campaign();if(season){const device=localStorage.getItem('household-device:'+this.user()!.uid+':'+season.weekendId);if(device){this.device=device;localStorage.setItem('campaign-weekend:'+season.campaignId,season.weekendId);}await this.loadControllers();}}
 private async change(path:string,input:unknown){await this.run(async()=>{const previousWeekend=this.campaign()!.weekendId;this.campaign.set(await this.request<Campaign>('/api/campaigns/'+this.campaign()!.campaignId+path,input));if(this.campaign()!.weekendId===previousWeekend)await this.loadControllers();await this.syncSubscriptions();void this.joinNextPreparation();});}
 async openConstruction(teamId:string){this.closePersonnel();const generation=++this.constructionGeneration;this.construction.set(null);await this.run(async()=>{const own=await this.request<ConstructionTeam>('/api/campaigns/'+this.campaign()!.campaignId+'/construction/teams/'+teamId+'?deviceId='+encodeURIComponent(this.device));if(generation===this.constructionGeneration){this.construction.set(own);this.constructionSelections.set(own.draft.optionIds);}});}
 closeConstruction(){this.constructionGeneration++;this.construction.set(null);this.constructionSelections.set([]);}
 constructionOption(index:number){const own=this.construction();return own?.catalogue.categories[index].options.find(o=>o.id===this.constructionSelections()[index]);}
 chooseConstruction(index:number,id:string){if(this.busy()||this.pendingDraft()||this.pendingConfirmation()||this.pendingRecommendation()||this.construction()?.confirmed)return;this.constructionSelections.update(values=>values.map((value,i)=>i===index?id:value));}
 constructionCost(){return this.constructionSelections().reduce((cost,_,i)=>cost+(this.constructionOption(i)?.cost??0),0);}
 constructionAttributes(values:Record<string,number>){return Object.entries(values);}
 private draftKey(){return 'campaign-car-draft:'+this.campaign()!.campaignId+':'+this.construction()!.teamId;}
 pendingDraft(){return this.construction()?localStorage.getItem(this.draftKey())!==null:false;}
 pendingConfirmation(){return this.construction()?localStorage.getItem(this.draftKey()+':confirm')!==null:false;}
 pendingRecommendation(){return this.construction()?localStorage.getItem(this.draftKey()+':recommend')!==null:false;}
 recommendedChoice(index:number){const own=this.construction();return own?.catalogue.categories[index].options.find(option=>option.id===own.recommendation?.optionIds[index])?.name??'No recommendation';}
 async recommendConstruction(){if(!this.construction()||this.busy()||this.construction()!.confirmed||this.pendingDraft()||this.pendingConfirmation())return;await this.run(async()=>{
  const own=this.construction()!;const generation=this.constructionGeneration;const key=this.draftKey()+':recommend';let saved=localStorage.getItem(key);
  if(!saved){saved=JSON.stringify({commandId:crypto.randomUUID(),revision:own.draft.revision,teamId:own.teamId,catalogueVersion:own.catalogue.version});localStorage.setItem(key,saved);}
  try{const next=await this.request<ConstructionTeam>('/api/campaigns/'+this.campaign()!.campaignId+'/construction/teams/'+own.teamId+'/recommend?deviceId='+encodeURIComponent(this.device),JSON.parse(saved));if(generation===this.constructionGeneration){this.construction.set(next);this.constructionSelections.set(next.draft.optionIds);}}
  catch(error){const status=(error as {status?:number}).status;if(status&&status>=400&&status<500){localStorage.removeItem(key);if(status===403&&generation===this.constructionGeneration)this.closeConstruction();}throw error;}
  localStorage.removeItem(key);
 });}
 constructionChanged(){return this.constructionSelections().some((id,index)=>id!==this.construction()?.draft.optionIds[index]);}
 async confirmConstruction(){await this.run(async()=>{
  const own=this.construction()!;const generation=this.constructionGeneration;const key=this.draftKey()+':confirm';let saved=localStorage.getItem(key);
  if(!saved){saved=JSON.stringify({commandId:crypto.randomUUID(),revision:own.draft.revision,teamId:own.teamId,catalogueVersion:own.catalogue.version});localStorage.setItem(key,saved);}
  try{const next=await this.request<ConstructionTeam>('/api/campaigns/'+this.campaign()!.campaignId+'/construction/teams/'+own.teamId+'/confirm?deviceId='+encodeURIComponent(this.device),JSON.parse(saved));if(generation===this.constructionGeneration){this.construction.set(next);this.constructionSelections.set(next.draft.optionIds);}}
  catch(error){const status=(error as {status?:number}).status;if(status&&status>=400&&status<500)localStorage.removeItem(key);throw error;}
  localStorage.removeItem(key);
  this.campaign.set(await this.request<Campaign>('/api/campaigns/'+this.campaign()!.campaignId+'?deviceId='+encodeURIComponent(this.device)));
 });} async saveConstruction(){await this.run(async()=>{
  const own=this.construction()!;const generation=this.constructionGeneration;const key=this.draftKey();let saved=localStorage.getItem(key);
  if(!saved){saved=JSON.stringify({commandId:crypto.randomUUID(),revision:own.draft.revision,teamId:own.teamId,catalogueVersion:own.catalogue.version,optionIds:this.constructionSelections()});localStorage.setItem(key,saved);}
  try{const next=await this.request<ConstructionTeam>('/api/campaigns/'+this.campaign()!.campaignId+'/construction/teams/'+own.teamId+'/draft?deviceId='+encodeURIComponent(this.device),JSON.parse(saved));if(generation===this.constructionGeneration){this.construction.set(next);this.constructionSelections.set(next.draft.optionIds);}}
  catch(error){const status=(error as {status?:number}).status;if(status&&status>=400&&status<500)localStorage.removeItem(key);throw error;}
  localStorage.removeItem(key);
 });}}
