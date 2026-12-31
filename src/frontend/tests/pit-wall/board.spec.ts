import {test,expect,type Browser,type Locator,type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {captures} from '../../playwright.runtime';
import {finishWeekend,hostApi,hostCampaign,mode,prepareOnWorkbench,raceControl,tick,weekendOf} from './flow';
import {neutral} from './neutral';

// A string only the renderer's engine carries, so a fetched script that holds it is the renderer.
const rendererMarker='Babylon.js v';
const board=(page:Page)=>page.getByRole('region',{name:'Race board',exact:true});
const status=(page:Page)=>board(page).getByRole('status',{name:'Race board status',exact:true});
const cars=(page:Page)=>board(page).getByRole('list',{name:'Cars on the board',exact:true}).getByRole('listitem');
const fallback='Race board graphics unavailable · the car list and timing tower show the race';
const tower=(page:Page)=>page.getByRole('region',{name:'Race timing tower',exact:true});
interface Car {name:string;position:number;pitState:string;completedLaps:number}

/** Keeps every script body a page loads, to tell whether it fetched the renderer. */
function scripts(page:Page){
 const bodies:string[]=[];
 page.on('response',async response=>{if(response.request().resourceType()==='script'){const body=await response.text().catch(()=>'');bodies.push(body);}});
 return {fetchedRenderer:()=>bodies.some(body=>body.includes(rendererMarker))};
}
/** A TV screen; `stallMs` holds every animation frame that long, standing in for a device too slow for the scene. */
async function screen(browser:Browser,origin:string,webgl:boolean,stallMs=0){
 const context=await browser.newContext({baseURL:origin,viewport:{width:1920,height:1080}});
 if(stallMs)await context.addInitScript(ms=>{const next=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=callback=>next(time=>{const end=performance.now()+ms;while(performance.now()<end);callback(time);});},stallMs);
 if(!webgl)await context.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(this:HTMLCanvasElement,kind:string,...rest:unknown[]){return /webgl/i.test(kind)?null:(original as (...args:unknown[])=>unknown).call(this,kind,...rest);} as typeof original;});
 return context.newPage();
}

test('The TV shows a stylised race board from the timing snapshot while the phone controller never loads the renderer',async({page,browser,request})=>{
 test.setTimeout(300000);mkdirSync(captures,{recursive:true});await page.setViewportSize({width:390,height:844});
 const email='pit-board-'+Date.now()+'@example.test';
 const {campaign,origin}=await hostCampaign(page,{email,name:'Pit Wall board'});
 await raceControl(page).getByRole('button',{name:'Begin event preparation',exact:true}).click();
 await prepareOnWorkbench(page);
 await raceControl(page).getByRole('button',{name:'Start qualifying',exact:true}).click();await expect(mode(page)).toHaveText('Live');
 const weekend=await weekendOf(page);
 await finishWeekend(request,email,weekend,{lightsOut:false});
 const {post}=await hostApi(request,email);await post('/api/lobbies/'+weekend+'/qualifying/lights-out');
 await expect.poll(async()=>{await tick(request,true);const response=await request.get('/api/sessions/'+weekend);return response.ok()?((await response.json()).classification?.length??0):0;}).toBeGreaterThan(0);

 const tv=await screen(browser,origin,true),plain=await screen(browser,origin,false);
 const tvScripts=scripts(tv),plainScripts=scripts(plain),phoneScripts=scripts(page);
 try{
  await tv.goto(campaign+'/tv');
  await expect(status(tv)).toHaveText('Stylised Monza layout · not to scale · positions from the timing tower');
  await expect(board(tv)).toHaveAttribute('data-quality','full');
  await expect(board(tv).getByRole('img',{name:'Race board for Autodromo Nazionale Monza',exact:true})).toBeVisible();
  await expect(tower(tv)).toBeVisible();
  // The whole board, its highlight text and the top of the exact tower fit a 1920x1080 TV without scrolling.
  await tv.waitForTimeout(500);
  expect(await tv.evaluate(()=>scrollY)).toBe(0);
  const fold=async(element:Locator)=>{const box=(await element.boundingBox())!;return {top:box.y,bottom:box.y+box.height};};
  expect((await fold(board(tv).locator('canvas'))).bottom).toBeLessThanOrEqual(1080);
  expect((await fold(board(tv).getByRole('region',{name:'Race highlights',exact:true}))).bottom).toBeLessThanOrEqual(1080);
  expect((await fold(tower(tv))).top).toBeLessThan(1080-200);
  // The board follows a change to the reduced-motion preference without a reload.
  await expect(board(tv)).toHaveAttribute('data-motion','full');
  await tv.emulateMedia({reducedMotion:'reduce'});await expect(board(tv)).toHaveAttribute('data-motion','reduced');
  await tv.emulateMedia({reducedMotion:'no-preference'});await expect(board(tv)).toHaveAttribute('data-motion','full');
  const live=(await(await request.get('/api/sessions/'+weekend)).json()).classification as Car[];
  await expect(cars(tv)).toHaveCount(live.length);
  await expect(cars(tv).first()).toContainText('P1 · '+[...live].sort((a,b)=>a.position-b.position)[0].name);
  expect(tvScripts.fetchedRenderer()).toBe(true);
  await neutral(tv);
  await board(tv).screenshot({path:captures+'/s17-01-tv-race-board-1920.png'});

  // A lost graphics context drops to the car list; highlights and the exact tower carry on.
  await board(tv).locator('canvas').evaluate((canvas:HTMLCanvasElement)=>{const gl=canvas.getContext('webgl2')??canvas.getContext('webgl');gl?.getExtension('WEBGL_lose_context')?.loseContext();});
  await expect(status(tv)).toHaveText(fallback);
  await expect(cars(tv)).toHaveCount(live.length);await expect(tower(tv)).toBeVisible();
  await expect(board(tv).getByRole('region',{name:'Race highlights',exact:true})).toBeVisible();

  // Without WebGL the board falls back to its car list beside the unchanged tower.
  await plain.goto(campaign+'/tv');
  await expect(status(plain)).toHaveText(fallback);
  await expect(board(plain).getByRole('img',{name:/^Race board for /})).toHaveCount(0);
  // The supplied circuit image stands in as a reference picture, never as the race board itself.
  const reference=board(plain).getByRole('img',{name:'Circuit reference image of Autodromo Nazionale Monza · not the race board',exact:true});
  await expect(reference).toBeVisible();await expect.poll(()=>reference.evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth>0)).toBeTruthy();
  await expect(cars(plain)).toHaveCount(live.length);await expect(tower(plain)).toBeVisible();
  expect(plainScripts.fetchedRenderer()).toBe(false);
  await board(plain).screenshot({path:captures+'/s17-01-tv-race-board-fallback-1920.png'});
  // Without the image as well, the car list and tower still show the race.
  await plain.route(/\/(tracks|content)\/[^/]+\.(webp|png)$/,route=>route.abort());await plain.reload();
  await expect(status(plain)).toHaveText(fallback);await expect(board(plain).getByRole('img')).toHaveCount(0);
  await expect(cars(plain)).toHaveCount(live.length);await expect(tower(plain)).toBeVisible();

  // A screen that cannot keep up first draws lighter graphics, then drops to the car list; the race stays readable throughout.
  const slow=await screen(browser,origin,true,40),stalled=await screen(browser,origin,true,150);
  try{
   await slow.goto(campaign+'/tv');
   await expect(board(slow)).toHaveAttribute('data-quality','reduced',{timeout:30000});
   await expect(status(slow)).toHaveText('Stylised Monza layout · not to scale · positions from the timing tower · reduced graphics');
   await expect(board(slow).getByRole('img',{name:'Race board for Autodromo Nazionale Monza',exact:true})).toBeVisible();
   await expect(cars(slow)).toHaveCount(live.length);
   await stalled.goto(campaign+'/tv');
   await expect(board(stalled)).toHaveAttribute('data-quality','fallback',{timeout:30000});
   await expect(status(stalled)).toHaveText(fallback);
   await expect(cars(stalled)).toHaveCount(live.length);await expect(tower(stalled)).toBeVisible();
  }finally{await slow.context().close();await stalled.context().close();}

  // The phone is the controller: same race, no board and no renderer download.
  await page.goto(campaign);await expect(tower(page)).toBeVisible();
  await expect(board(page)).toHaveCount(0);
  expect(phoneScripts.fetchedRenderer()).toBe(false);

  // Once the race is finished, a refreshed board reconciles to the exact final classification.
  for(let i=0;;i++){
   if(i===40)throw new Error('The race did not finish');
   await tick(request,true);const state=await(await request.get('/api/sessions/'+weekend)).json();if(state.lifecycle==='finished')break;
   if(state.lifecycle==='phase-result'||state.lifecycle==='awaiting-decisions')await post('/api/lobbies/'+weekend+'/'+(state.lifecycle==='phase-result'?'continue':'race/finish'),{commandId:randomUUID(),phase:state.phase,windowRevision:state.windowRevision});
  }
  const final=((await(await request.get('/api/sessions/'+weekend)).json()).classification as Car[]).sort((a,b)=>a.position-b.position);
  await tv.reload();
  await expect(cars(tv)).toHaveCount(final.length);
  await expect(cars(tv)).toHaveText(final.map(car=>new RegExp('^P'+car.position+' · '+car.name+' · '+(car.pitState==='retired'?'Retired':'Finished')+'$')));
  expect(phoneScripts.fetchedRenderer()).toBe(false);
 }finally{await tv.context().close();await plain.context().close();}
});
