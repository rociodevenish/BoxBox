import {test,expect} from '@playwright/test';
import {captures} from '../../playwright.runtime';
import {hostCampaign} from '../pit-wall/flow';
test('personnel candidate presents fictional staff and implemented development effects through a complete phone hire',async({page,request})=>{
 let authorization='';page.on('request',req=>{if(req.url().includes('/api/campaigns')&&req.headers()['authorization'])authorization=req.headers()['authorization'];});
 await page.setViewportSize({width:360,height:800});
 await hostCampaign(page,{host:'Roster host',email:'roster-'+Date.now()+'@example.test',personnel:'acquisition',content:'release-2026-personnel-rc1',claim:null});
 await expect(page.getByRole('region',{name:'Acquisition progress',exact:true}).getByRole('heading',{name:'Build your roster',exact:true})).toBeVisible();const picker=(await page.getByText(/^Current picker:/).textContent())!.split(': ')[1].split(' · ')[0];
 await page.getByRole('button',{name:'Claim '+picker,exact:true}).click();await page.getByRole('button',{name:'Open personnel for '+picker,exact:true}).click();
 const cards=page.getByRole('region',{name:'Reserved personnel offers'});await expect(cards.getByRole('article')).toHaveCount(3);await expect(cards.locator('.staff-fallback')).toHaveCount(3);
 await expect(cards.getByText('Future economy effects',{exact:false})).toHaveCount(0);await expect(cards.getByText(/Efficiency contributes once to the bounded development discount/)).toHaveCount(3);
 await cards.getByRole('article').first().getByText('Detailed attributes and effect scope',{exact:true}).click();await expect(cards.getByText('Leadership',{exact:true}).first()).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);await cards.scrollIntoViewIfNeeded();await page.screenshot({path:captures+'/s16-23-manager-360.png',fullPage:true});
 const person=(await cards.getByRole('heading').first().textContent())!;await cards.getByRole('button',{name:'Hire '+person,exact:false}).click();await expect(cards.getByRole('article')).toHaveCount(0);await page.reload();await page.getByRole('button',{name:'Open personnel for '+picker,exact:true}).click();await expect(page.getByRole('region',{name:'Your personnel roster',exact:true}).getByText(person,{exact:false})).toBeVisible();
 await page.getByRole('button',{name:'Hide private personnel',exact:true}).click();
 const campaignId=new URL(page.url()).pathname.split('/')[2];
 const device=await page.evaluate(id=>{const weekend=localStorage.getItem('campaign-weekend:'+id)!;return localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('household-device:')&&k.endsWith(':'+weekend))!)!;},campaignId);
 const headers={Authorization:authorization};const get=async(path:string)=>(await request.get(path,{headers})).json();const post=async(path:string,data:unknown)=>{const response=await request.post(path,{headers,data});expect(response.ok(),await response.text()).toBeTruthy();return response.json();};
 const season=await get('/api/campaigns/'+campaignId+'?deviceId='+device);
 for(const team of season.teams){const name='Shared '+team.teamId;const lobby=await post('/api/lobbies/'+season.weekendId+'/participants',{name,deviceId:device});const playerId=lobby.players.find((p:{name:string})=>p.name===name).playerId;await post('/api/lobbies/'+season.weekendId+'/assignments',{teamId:team.teamId,playerId,deviceId:device,control:'SharedTablet'});}
 for(let pick=1;pick<11;pick++){const campaign=await get('/api/campaigns/'+campaignId+'?deviceId='+device);const team=campaign.acquisition.activeTeamId;const path='/api/campaigns/'+campaignId+'/acquisition/teams/'+team+'?deviceId='+device;const own=await get(path);const personId=own.hireOptions.find((o:{canHire:boolean})=>o.canHire).personId;await post(path.replace('?','/hire?'),{commandId:crypto.randomUUID(),revision:own.revision,teamId:team,personId});}
 const driverCampaign=await get('/api/campaigns/'+campaignId+'?deviceId='+device);const driverTeam=driverCampaign.teams.find((t:{teamId:string})=>t.teamId===driverCampaign.acquisition.activeTeamId);
 await page.reload();await page.getByRole('button',{name:'Open personnel for '+driverTeam.constructorName,exact:true}).click();
 await expect(cards.getByText('Preferences describe compatibility, separately from quality.',{exact:true})).toHaveCount(3);await expect(cards.getByText(/Starts applies to the automatic standing start/)).toHaveCount(3);
 for(const image of await cards.locator('img').all())await expect.poll(()=>image.evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth>0)).toBeTruthy();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);await cards.scrollIntoViewIfNeeded();await page.screenshot({path:captures+'/s16-23-drivers-360.png',fullPage:true});
 await page.getByRole('button',{name:'Hide private personnel',exact:true}).click();await page.setViewportSize({width:1920,height:1080});await page.evaluate(()=>window.scrollTo(0,0));await expect(page.getByRole('region',{name:'Your private personnel'})).toHaveCount(0);await page.screenshot({path:captures+'/s16-23-acquisition-public-1920.png'});
});
