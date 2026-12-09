import {CampaignTv} from './campaign/campaign-tv';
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
  imports: [CampaignTv,AccountPage,PlayerHome,CampaignPage,QualifyingPage,PreparationPage, DriverCard, TimingTower, ControllerGallery, ResultsGallery, RacePage, SharedLobby,OpenDisplay],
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
  }
  readonly accountView=location.pathname==='/login'||location.pathname==='/shared/create';
  readonly galleryView=location.pathname==='/dev/gallery'||(location.pathname==='/'&&['public','controller','results'].includes(new URLSearchParams(location.search).get('view')??''));
  readonly campaignTvView=/^\/campaigns\/[^/]+\/tv$/.test(location.pathname);
  readonly campaignView=location.pathname.startsWith('/campaigns');
  readonly qualifyingView=location.pathname.startsWith('/qualifying/');
  readonly preparationView=location.pathname.startsWith('/preparation/');
  readonly preparationReady=signal(false);
  // Campaign weekends prepare on the Pit Wall; the old page stays only for lobbies outside a campaign.
  private async redirectPreparation(){
    const id=location.pathname.split('/')[2],query=new URLSearchParams(location.search);
    try{
      const response=await fetch(apiUrl('/api/lobbies/'+encodeURIComponent(id)),{cache:'no-store'});const lobby=response.ok?await response.json() as {campaignId?:string|null}:null;
      if(lobby?.campaignId){location.replace('/campaigns/'+encodeURIComponent(lobby.campaignId)+(!query.has('team')&&!query.has('open')&&query.get('shared')!=='1'?'/tv':''));return;}
    }catch{}
    this.preparationReady.set(true);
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
