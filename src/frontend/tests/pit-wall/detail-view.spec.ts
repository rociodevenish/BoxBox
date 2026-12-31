import {test,expect,type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {captures} from '../../playwright.runtime';
import {finishWeekend,hostApi,hostCampaign,mode,prepareOnWorkbench,raceControl,tick,weekendOf,workbench} from './flow';

const detailView=(page:Page)=>page.getByRole('radiogroup',{name:'Detail view',exact:true});
const dock=(page:Page)=>page.getByRole('region',{name:'Your call',exact:true});
interface Car {name:string;teamId:string}

/** Collects every write the page sends, so a view switch can be shown to send none. */
function writes(page:Page){
 const sent:string[]=[];
 page.on('request',request=>{if(request.method()!=='GET')sent.push(request.method()+' '+request.url());});
 return {since:(mark:number)=>sent.slice(mark),count:()=>sent.length};
}

test('A player switches Simple and Full detail without losing a draft or changing play',async({page,request})=>{
 test.setTimeout(300000);mkdirSync(captures,{recursive:true});await page.setViewportSize({width:1280,height:900});
 const email='pit-detail-'+Date.now()+'@example.test',sent=writes(page);
 const {campaign}=await hostCampaign(page,{email,name:'Pit Wall detail'});
 await raceControl(page).getByRole('button',{name:'Begin event preparation',exact:true}).click();

 // Simple is the default and keeps the checklist short.
 await expect(detailView(page).getByRole('radio',{name:'Simple',exact:true})).toBeChecked();
 const bench=workbench(page),setup=bench.getByRole('region',{name:'Weekend Setup',exact:true});
 await expect(bench.getByRole('list',{name:'Circuit demands',exact:true})).toHaveCount(0);
 await setup.getByLabel('Aero: Downforce',{exact:true}).check();await expect(setup.getByRole('status',{name:'Setup save state',exact:true})).toHaveText('Saved');

 // Full adds the circuit's supported demand breakdown without touching the saved setup.
 let mark=sent.count();
 await detailView(page).getByRole('radio',{name:'Full',exact:true}).check();
 const demands=bench.getByRole('list',{name:'Circuit demands',exact:true});
 await expect(demands.getByRole('listitem').first()).toContainText(/ \d+(\.\d+)? \/ 100$/);
 await expect(setup.getByLabel('Aero: Downforce',{exact:true})).toBeChecked();
 expect(sent.since(mark)).toEqual([]);

 await prepareOnWorkbench(page);
 await raceControl(page).getByRole('button',{name:'Start qualifying',exact:true}).click();await expect(mode(page)).toHaveText('Live');
 const weekend=await weekendOf(page);
 await finishWeekend(request,email,weekend,{lightsOut:false});
 const {post}=await hostApi(request,email);await post('/api/lobbies/'+weekend+'/qualifying/lights-out');
 // Manual wakeups stand in for the presentation pause before the first race window opens.
 await expect.poll(async()=>{
  await tick(request,true);const response=await request.get('/api/sessions/'+weekend);if(!response.ok())return '';const state=await response.json();
  if(state.lifecycle==='phase-result')await post('/api/lobbies/'+weekend+'/continue',{commandId:randomUUID(),phase:state.phase,windowRevision:state.windowRevision});
  return state.lifecycle;
 },{timeout:60000}).toBe('awaiting-decisions');
 await page.reload();

 // Full shows each own driver's supported detailed attributes in the dock. The preset card carries no headline groups or effect scope, and says so.
 await expect(detailView(page).getByRole('radio',{name:'Full',exact:true})).toBeChecked();
 const firstCar=dock(page).getByRole('listitem').first(),name=(await firstCar.getAttribute('aria-label'))!;
 const detail=firstCar.getByRole('group',{name:name+' detail',exact:true});
 await expect(detail).toContainText('Race Pace');await expect(detail).not.toContainText('Unknown');await expect(detail).toContainText(/\d+ \/ 100/);
 await expect(detail.locator('.groups dd')).toHaveText(Array(5).fill('Not rated'));await expect(detail).toContainText('Scope not supplied');
 await page.screenshot({path:captures+'/s17-03-full-dock-1280.png',fullPage:true});

 // Full grants nothing about other teams: no rival driver appears in the private dock.
 const public_=(await(await request.get('/api/sessions/'+weekend)).json()).classification as Car[];
 const own=public_.filter(car=>car.teamId==='team-01').map(car=>car.name),rivals=public_.filter(car=>car.teamId!=='team-01').map(car=>car.name);
 expect(own).toContain(name);
 const text=(await dock(page).textContent())!;for(const rival of rivals)expect(text).not.toContain(rival);

 // A draft call survives switching both ways, and switching sends nothing, so help level and privacy stay as saved.
 const push=firstCar.getByRole('radio',{name:name+' Pace: Push',exact:true});await push.check();
 const saved=async()=>{const lobby=await(await request.get('/api/lobbies/'+weekend)).json();return {mode:lobby.mode,help:lobby.players.map((player:{assistance:unknown})=>player.assistance)};};
 const before=await saved();expect(before.mode).toBeTruthy();
 mark=sent.count();
 await detailView(page).getByRole('radio',{name:'Simple',exact:true}).check();
 await expect(detail).toHaveCount(0);await expect(push).toBeChecked();
 // Neither view shows an exact hidden fraction such as the raw tyre condition behind the rounded estimate.
 expect(await page.locator('body').innerText()).not.toMatch(/0\.\d{5,}/);
 await expect(firstCar.getByRole('article',{name:name+' — identity driver card',exact:true})).toBeVisible();
 await detailView(page).getByRole('radio',{name:'Full',exact:true}).check();
 await expect(detail).toBeVisible();await expect(push).toBeChecked();
 expect(sent.since(mark)).toEqual([]);expect(await saved()).toEqual(before);
 expect(await page.locator('body').innerText()).not.toMatch(/0\.\d{5,}/);
 await expect(dock(page).getByRole('button',{name:'Lock calls',exact:true})).toBeVisible();

 // The TV stays neutral: no detail switch on the shared screen.
 await page.goto(campaign+'/tv');await expect(page.getByRole('region',{name:'Race timing tower',exact:true})).toBeVisible();
 await expect(detailView(page)).toHaveCount(0);
});
