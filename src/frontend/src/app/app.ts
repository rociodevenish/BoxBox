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
    void this.redirectToPitWall();
  }
  readonly accountView=location.pathname==='/login'||location.pathname==='/shared/create';
  readonly galleryView=location.pathname==='/dev/gallery'||(location.pathname==='/'&&['public','controller','results'].includes(new URLSearchParams(location.search).get('view')??''));
  readonly campaignView=location.pathname.startsWith('/campaigns');
  readonly qualifyingView=location.pathname.startsWith('/qualifying/');
  readonly qualifyingReady=signal(!this.qualifyingView);
  readonly preparationView=location.pathname.startsWith('/preparation/');
  readonly preparationReady=signal(!this.preparationView);
  readonly raceReady=signal(!/^\/race\/(display|controller)\/[^/]+$/.test(location.pathname));
  readonly manageView=location.pathname.startsWith('/shared/manage/');
  readonly sharedReady=signal(!this.manageView);
  // A campaign lobby plays on the Pit Wall, so these pages render only for lobbies outside a campaign.
  private async redirectToPitWall(){
    const path=location.pathname.split('/'),query=new URLSearchParams(location.search);
    const route=[
      {ready:this.qualifyingReady,lobby:path[2],tv:false},
      {ready:this.preparationReady,lobby:path[2],tv:!query.has('team')&&!query.has('open')&&query.get('shared')!=='1'},
      {ready:this.raceReady,lobby:path[3],tv:path[2]==='display'},
      {ready:this.sharedReady,lobby:path[3],tv:false},
    ].find(candidate=>!candidate.ready());
    if(!route)return;
    const campaignId=await this.campaignOf(route.lobby);
    if(campaignId){location.replace('/campaigns/'+encodeURIComponent(campaignId)+(route.tv?'/tv':''));return;}
    route.ready.set(true);
  }
  private async campaignOf(id:string){
    try{const response=await fetch(apiUrl('/api/lobbies/'+encodeURIComponent(id)),{cache:'no-store'});return response.ok?(await response.json() as {campaignId?:string|null}).campaignId??null:null;}catch{return null;}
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
