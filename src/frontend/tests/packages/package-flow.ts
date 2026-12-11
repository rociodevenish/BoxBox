import {expect,type APIRequestContext,type Locator,type Page} from '@playwright/test';
import {mkdirSync} from 'node:fs';
import {captures} from '../../playwright.runtime';
import {hostApi,hostCampaign,mode,noSideScroll,privateDevelopment,raceControl,reference,toDevelop,workbench} from '../pit-wall/flow';

/** Hosts a campaign, races round one and lands on the private development view with the package templates. */
export async function toPackageDevelopment(page:Page,request:APIRequestContext,prefix:string){
 mkdirSync(captures,{recursive:true});await page.setViewportSize({width:360,height:800});
 const email='campaign-result-'+Date.now()+'@example.test';
 const {campaign}=await hostCampaign(page,{email});const first=await toDevelop(page,request,email);
 const own=privateDevelopment(page);
 await expect(own.getByText('106 credits available',{exact:true})).toBeVisible();
 await expect(own.getByRole('heading',{name:'Low-drag package',exact:true})).toBeVisible();
 await noSideScroll(page,360);await page.screenshot({path:captures+'/'+prefix+'-development-360.png',fullPage:true});
 return {email,campaign,first,own};
}

/** Commits once, drops the first acknowledgement and retries; the retry must reuse the same command. */
export async function commitAcrossLostAcknowledgement(page:Page,own:Locator,name:string){
 const commandIds:string[]=[];
 await page.route('**/development/teams/*/commit?*',async route=>{commandIds.push(route.request().postDataJSON().commandId);if(commandIds.length===1){const result=await route.fetch();expect(result.ok()).toBeTruthy();await route.abort('failed');}else await route.continue();});
 await own.getByRole('button',{name,exact:true}).click();await expect(page.getByRole('alert')).toBeVisible();
 await own.getByRole('button',{name:'Retry same development commitment',exact:true}).click();
 await expect(own.getByText(/Investment committed/)).toBeVisible();
 expect(commandIds).toHaveLength(2);expect(commandIds[0]).toBe(commandIds[1]);
 await page.unroute('**/development/teams/*/commit?*');
}

/** Starts round two and opens the private project summary from the Reference drawer. */
export async function startRoundAndReview(page:Page,own:Locator){
 await raceControl(page).getByRole('button',{name:'Start Round 2',exact:true}).click();
 await expect(workbench(page)).toBeVisible();
 await page.reload();await expect(own).toHaveCount(0);
 await page.getByRole('button',{name:'Reference',exact:true}).click();
 await reference(page).getByRole('button',{name:'Review private project summary for McLaren',exact:true}).click();
 await expect(reference(page)).toHaveCount(0);
}

/** The round-two weekend and this browser's device in it, as the campaign page stored them. */
export async function nextWeekend(page:Page,first:string){
 const entries=await page.evaluate(()=>Object.keys(localStorage).filter(key=>key.startsWith('household-device:')).map(key=>[key.split(':')[2],localStorage.getItem(key)!]));
 const [weekend,device]=entries.find(([session])=>session!==first)!;return {weekend,device};
}

/** Practises with the selected package, completes preparation and starts qualifying; the package then locks. */
export async function raceWithPackage(page:Page,request:APIRequestContext,run:{email:string,campaign:string,first:string},selected:string,prefix:string){
 const bench=workbench(page);
 await bench.getByRole('region',{name:'Practice',exact:true}).getByRole('button',{name:'Run Practice Session 1',exact:true}).click();
 await expect(bench.getByRole('article',{name:'Practice Session 1 feedback',exact:true})).toContainText(selected);
 await bench.getByRole('region',{name:'Final-Ready',exact:true}).getByRole('button',{name:'Complete weekend preparation',exact:true}).click();
 await expect(page.getByRole('region',{name:'Preparation summary',exact:true})).toContainText(selected+' v1');
 const {weekend,device}=await nextWeekend(page,run.first);
 const display=await page.context().newPage();await display.setViewportSize({width:1920,height:1080});await display.goto(run.campaign+'/tv');
 await expect(display.getByRole('region',{name:'Circuit header',exact:true})).toBeVisible();await expect(display.getByText(selected)).toHaveCount(0);
 await display.screenshot({path:captures+'/'+prefix+'-public-display-1920.png'});await display.close();
 const started=page.waitForResponse(response=>new URL(response.url()).pathname.endsWith('/next/start')&&response.request().method()==='POST');
 await raceControl(page).getByRole('button',{name:'Start qualifying',exact:true}).click();
 const response=await started;expect(response.ok(),await response.text()).toBeTruthy();await expect(mode(page)).toHaveText('Live');
 // Once qualifying starts the workbench closes, so the lock is read from the team's preparation record.
 const {headers}=await hostApi(request,run.email);
 const team=await(await request.get('/api/lobbies/'+weekend+'/preparation/teams/team-01?deviceId='+device,{headers})).json();
 expect(team.lifecycle).toBe('locked');
 const chosen=team.preset.packageLibrary.find((entry:{packageId:string,version:number})=>entry.packageId===team.preset.selectedPackage.packageId&&entry.version===team.preset.selectedPackage.version);
 expect(chosen.name).toBe(selected);
}
