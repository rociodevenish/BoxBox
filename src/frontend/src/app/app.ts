import {PlayerHome} from './home/player-home';
import {AccountPage} from './account/account-page';
import {CampaignPage} from './campaign/campaign-page';
import {PreparationPage} from './preparation/preparation-page';
import {QualifyingPage} from './qualifying/qualifying-page';
import { SharedLobby } from './shared/shared-lobby';
import {OpenDisplay} from './shared/open-display';
import { ResultsGallery } from "./gallery/results-gallery";
import { RacePage } from './race/race-page';
import { ControllerGallery } from "./gallery/controller-gallery";
import { Component, signal } from "@angular/core";
import {apiUrl} from './api-url';
import { TimingTower } from "./ui/timing/timing-tower";
import { publicRace } from "./gallery/public-race-fixtures";
import { DriverCard } from "./ui/driver-card";
import { max, lewis, unknown } from "./gallery/driver-fixtures";
@Component({
  selector: "app-root",
  imports: [AccountPage,PlayerHome,CampaignPage,QualifyingPage,PreparationPage, DriverCard, TimingTower, ControllerGallery, ResultsGallery, RacePage, SharedLobby,OpenDisplay],
  templateUrl: "./app.html",
  styleUrl: "./app.css",
})
export class App {
  constructor(){
    if(location.pathname==='/shared/create'){
      const query=new URLSearchParams(location.search);
      if(!query.has('returnTo'))query.set('returnTo','/shared/new');
      history.replaceState(null,'','/login?'+query.toString());
    }
    const view=new URLSearchParams(location.search).get('view');
    if(location.pathname==='/'&&['public','controller','results'].includes(view??''))history.replaceState(null,'','/dev/gallery'+location.search+location.hash);
    if(this.preparationView)void this.redirectPreparation();
    if(this.raceView)void this.redirectRaceDisplay();
    if(this.manageView)void this.redirectManagement();
    if(this.qualifyingView)void this.redirectQualifying();
  }
  readonly accountView=location.pathname==='/login'||location.pathname==='/shared/create';
  readonly galleryView=location.pathname==='/dev/gallery'||(location.pathname==='/'&&['public','controller','results'].includes(new URLSearchParams(location.search).get('view')??''));
  readonly campaignView=location.pathname.startsWith('/campaigns');
  readonly qualifyingView=location.pathname.startsWith('/qualifying/');
  readonly qualifyingReady=signal(!this.qualifyingView);
  // Campaign qualifying calls are made in the Pit Wall dock; starting tyres still use the old page.
  private async redirectQualifying(){
    const id=location.pathname.split('/')[2];
    const [campaignId,lifecycle]=await Promise.all([this.campaignOf(id),fetch(apiUrl('/api/lobbies/'+encodeURIComponent(id)+'/qualifying'),{cache:'no-store'}).then(async response=>response.ok?(await response.json() as {lifecycle?:string}).lifecycle:null).catch(()=>null)]);
    if(campaignId&&lifecycle!=='starting-tyres'){location.replace('/campaigns/'+encodeURIComponent(campaignId));return;}
    this.qualifyingReady.set(true);
  }
  readonly preparationView=location.pathname.startsWith('/preparation/');
  readonly preparationReady=signal(false);
  // Campaign weekends prepare on the Pit Wall; the old page stays only for lobbies outside a campaign.
  private async redirectPreparation(){
    const query=new URLSearchParams(location.search),campaignId=await this.campaignOf(location.pathname.split('/')[2]);
    if(campaignId){location.replace('/campaigns/'+encodeURIComponent(campaignId)+(!query.has('team')&&!query.has('open')&&query.get('shared')!=='1'?'/tv':''));return;}
    this.preparationReady.set(true);
  }
  private async campaignOf(id:string){
    try{const response=await fetch(apiUrl('/api/lobbies/'+encodeURIComponent(id)),{cache:'no-store'});return response.ok?(await response.json() as {campaignId?:string|null}).campaignId??null:null;}catch{return null;}
  }
  readonly raceReady=signal(!/^\/race\/(display|controller)\/[^/]+$/.test(location.pathname));
  // A campaign race plays on the Pit Wall (the TV view for the shared screen); the race pages stay for lobbies outside a campaign.
  private async redirectRaceDisplay(){
    if(this.raceReady())return;const [,,view,id]=location.pathname.split('/');const campaignId=await this.campaignOf(id);
    if(campaignId){location.replace('/campaigns/'+encodeURIComponent(campaignId)+(view==='display'?'/tv':''));return;}
    this.raceReady.set(true);
  }
  readonly manageView=location.pathname.startsWith('/shared/manage/');
  readonly sharedReady=signal(!this.manageView);
  // Campaign hosts run the weekend from Race Control on the Pit Wall.
  private async redirectManagement(){
    const campaignId=await this.campaignOf(location.pathname.split('/')[3]);
    if(campaignId){location.replace('/campaigns/'+encodeURIComponent(campaignId));return;}
    this.sharedReady.set(true);
  }
  readonly openView=location.pathname.startsWith('/shared/open/');
  readonly sharedView = location.pathname.startsWith('/shared/');
  readonly raceView = location.pathname.startsWith('/race/');
  readonly controllerView =
    new URLSearchParams(location.search).get("view") === "controller";
  readonly resultsView =
    new URLSearchParams(location.search).get("view") === "results";
  readonly leaderPortraitFailed = signal(false);
  readonly publicView =
    new URLSearchParams(location.search).get("view") === "public";
  readonly publicRace = publicRace;
  readonly max = max;
  readonly lewis = lewis;
  readonly unknown = unknown;
}
