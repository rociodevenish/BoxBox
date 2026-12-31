import {test,expect,type Browser,type BrowserContext,type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {mkdirSync,writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {captures} from '../../playwright.runtime';
import {finishWeekend,hostApi,hostCampaign,mode,prepareOnWorkbench,raceControl,tick,weekendOf} from '../pit-wall/flow';

// Evidence run, not a gate: it records sizes, frame times and screenshots for the household-device review.
// It asserts only observable behaviour; measurements are written out, never compared with a frame-rate target.

const rendererMarker='Babylon.js v';
const sizes={phone:{width:360,height:800},tablet:{width:1180,height:820},display:{width:1920,height:1080}} as const;
type Size=keyof typeof sizes;
const board=(page:Page)=>page.getByRole('region',{name:'Race board',exact:true});
const status=(page:Page)=>board(page).getByRole('status',{name:'Race board status',exact:true});
const cars=(page:Page)=>board(page).getByRole('list',{name:'Cars on the board',exact:true}).getByRole('listitem');
const highlights=(page:Page)=>page.getByRole('region',{name:'Race highlights',exact:true});
const highlightStatus=(page:Page)=>highlights(page).getByRole('status',{name:'Highlight status',exact:true});
const items=(page:Page)=>highlights(page).getByRole('list',{name:'Highlight list',exact:true}).getByRole('listitem');
const tower=(page:Page)=>page.getByRole('region',{name:'Race timing tower',exact:true});
const detailView=(page:Page)=>page.getByRole('radiogroup',{name:'Detail view',exact:true});
const dock=(page:Page)=>page.getByRole('region',{name:'Your call',exact:true});
const fallback='Race board graphics unavailable · the car list and timing tower show the race';
const complete='Highlights complete · exact order from the timing tower';
const supported=['overtake','pit','retirement','incident','safety-car','weather'];
interface Car {name:string;position:number;pitState:string}
interface Script {url:string;bytes:number;gzip:number;renderer:boolean}

/**
 * Records each script a page downloads once, with raw and gzip sizes. The production dev server inlines source maps
 * and adds its own client, so both are left out to match what a deployed build sends.
 */
function scriptLog(page:Page){
 const scripts=new Map<string,Script>();
 page.on('response',async response=>{if(response.request().resourceType()!=='script')return;const url=new URL(response.url()).pathname;if(/^\/@(vite|fs)\//.test(url)||scripts.has(url))return;
  const text=await response.text().catch(()=>null);if(text===null)return;const code=Buffer.from(text.replace(/\n?\/\/# sourceMappingURL=data:[^\n]*\s*$/,''));
  scripts.set(url,{url,bytes:code.length,gzip:gzipSync(code).length,renderer:text.includes(rendererMarker)});});
 const total=(list:Script[])=>({files:list.length,bytes:list.reduce((s,x)=>s+x.bytes,0),gzip:list.reduce((s,x)=>s+x.gzip,0)});
 return {urls:()=>new Set(scripts.keys()),fetchedRenderer:()=>[...scripts.values()].some(s=>s.renderer),
  summary:(without:Set<string>=new Set())=>{const list=[...scripts.values()];const extra=list.filter(s=>!without.has(s.url));
   return {all:total(list),beyondController:total(extra),rendererMarked:total(list.filter(s=>s.renderer)),files:list};}};
}

/** Samples requestAnimationFrame intervals for a while, plus the JS heap through the DevTools protocol. */
async function sample(page:Page,ms=4000){
 const frames=await page.evaluate(duration=>new Promise<number[]>(done=>{const out:number[]=[];let last=0;const end=performance.now()+duration;
  const step=(t:number)=>{if(last)out.push(t-last);last=t;if(t<end)requestAnimationFrame(step);else done(out);};requestAnimationFrame(step);}),ms);
 const sorted=[...frames].sort((a,b)=>a-b),pick=(q:number)=>+(sorted[Math.min(sorted.length-1,Math.floor(q*sorted.length))]??0).toFixed(1);
 const cdp=await page.context().newCDPSession(page);await cdp.send('Performance.enable');const {metrics}=await cdp.send('Performance.getMetrics');await cdp.detach();
 const metric=(name:string)=>metrics.find(m=>m.name===name)?.value??null;
 return {frames:frames.length,medianMs:pick(.5),p95Ms:pick(.95),maxMs:pick(.999),heapUsedMB:+((metric('JSHeapUsedSize')??0)/1048576).toFixed(1),heapTotalMB:+((metric('JSHeapTotalSize')??0)/1048576).toFixed(1),
  quality:await board(page).getAttribute('data-quality').catch(()=>null)};
}

async function renderer(page:Page){
 return page.evaluate(()=>{const gl=document.createElement('canvas').getContext('webgl2')??document.createElement('canvas').getContext('webgl');if(!gl)return 'no WebGL';
  const info=gl.getExtension('WEBGL_debug_renderer_info');return info?gl.getParameter(info.UNMASKED_VENDOR_WEBGL)+' / '+gl.getParameter(info.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);});
}

async function screen(browser:Browser,origin:string,size:Size,options:{reducedMotion?:'reduce'|'no-preference'}={}){
 const context=await browser.newContext({baseURL:origin,viewport:sizes[size],reducedMotion:options.reducedMotion??'no-preference'});
 const page=await context.newPage();const writes:string[]=[];
 page.on('request',call=>{if(call.url().includes('/api/')&&call.method()!=='GET')writes.push(call.method()+' '+call.url());});
 return {page,context,writes,log:scriptLog(page)};
}

test('Race presentation evidence across phone, tablet and shared-display sizes',async({page,browser,request})=>{
 const out=captures+'/s17-05';mkdirSync(out,{recursive:true});
 const shot=(name:string)=>out+'/'+name+'.png';
 await page.setViewportSize(sizes.phone);const phoneLog=scriptLog(page);
 const email='presentation-'+Date.now()+'@example.test';
 const {campaign,origin}=await hostCampaign(page,{email,name:'Presentation evidence'});
 const evidence:Record<string,unknown>={measuredAt:new Date().toISOString(),userAgent:await page.evaluate(()=>navigator.userAgent),hardwareConcurrency:await page.evaluate(()=>navigator.hardwareConcurrency),webgl:await renderer(page),sizes};

 await raceControl(page).getByRole('button',{name:'Begin event preparation',exact:true}).click();
 await prepareOnWorkbench(page);
 await raceControl(page).getByRole('button',{name:'Start qualifying',exact:true}).click();await expect(mode(page)).toHaveText('Live');
 const weekend=await weekendOf(page);
 await finishWeekend(request,email,weekend,{lightsOut:false});
 const {post}=await hostApi(request,email);const race=async()=>(await request.get('/api/sessions/'+weekend)).json();

 const screens={display:await screen(browser,origin,'display'),tablet:await screen(browser,origin,'tablet'),phone:await screen(browser,origin,'phone'),calm:await screen(browser,origin,'display',{reducedMotion:'reduce'})};
 const all=Object.values(screens);
 try{
  for(const s of all)await s.page.goto(campaign+'/tv');
  await post('/api/lobbies/'+weekend+'/qualifying/lights-out');
  await expect.poll(async()=>{await tick(request,true);const r=await request.get('/api/sessions/'+weekend);return r.ok()?((await r.json()).opening?.cars?.length??0):0;}).toBeGreaterThan(0);

  // Representative scene: the grid after the automatic start, on every size.
  const representative:Record<string,unknown>={};
  for(const [size,s] of Object.entries(screens)){
   await expect(status(s.page)).toHaveText(/^Stylised .+ layout · not to scale · positions from the timing tower/);
   await expect(highlightStatus(s.page)).toHaveText(complete,{timeout:30000});
   await expect(tower(s.page)).toBeVisible();
   if(size==='calm')continue;
   representative[size]=await sample(s.page);
   await s.page.screenshot({path:shot('representative-tv-'+size),fullPage:false});
   await board(s.page).screenshot({path:shot('representative-board-'+size)});
  }
  evidence['representative']=representative;

  // Controller on the phone: never the renderer, and a Simple/Full switch keeps a draft call.
  await page.goto(campaign);await expect(tower(page)).toBeVisible();await expect(board(page)).toHaveCount(0);
  const opened=await race();await post('/api/lobbies/'+weekend+'/continue',{commandId:randomUUID(),phase:opened.phase,windowRevision:opened.windowRevision});
  await expect.poll(async()=>(await race()).lifecycle).toBe('awaiting-decisions');
  await page.reload();await expect(dock(page)).toBeVisible();
  await detailView(page).getByRole('radio',{name:'Full',exact:true}).check();
  const firstCar=dock(page).getByRole('listitem').first(),name=(await firstCar.getAttribute('aria-label'))!;
  const push=firstCar.getByRole('radio',{name:name+' Pace: Push',exact:true});await push.check();
  await page.screenshot({path:shot('controller-full-phone'),fullPage:true});
  await detailView(page).getByRole('radio',{name:'Simple',exact:true}).check();await expect(push).toBeChecked();
  await page.screenshot({path:shot('controller-simple-phone'),fullPage:true});
  await detailView(page).getByRole('radio',{name:'Full',exact:true}).check();await expect(push).toBeChecked();
  evidence['controllerLoad']=phoneLog.summary();
  evidence['displayLoad']=screens.display.log.summary(phoneLog.urls());
  expect(phoneLog.fetchedRenderer()).toBe(false);

  // Every race phase: bounded playback duration and highlight density; the densest phase is the dense-event capture.
  const phases:Record<string,unknown>[]=[];let densest=-1;
  for(let i=0;;i++){
   if(i===40)throw new Error('The race did not finish');
   const before=await race();if(before.lifecycle==='finished')break;
   if(before.lifecycle==='awaiting-decisions')await post('/api/lobbies/'+weekend+'/race/finish',{commandId:randomUUID(),phase:before.phase,windowRevision:before.windowRevision});
   else if(before.lifecycle==='phase-result')await post('/api/lobbies/'+weekend+'/continue',{commandId:randomUUID(),phase:before.phase,windowRevision:before.windowRevision});
   else {await tick(request,true);continue;}
   let after=await race();
   for(let wait=0;wait<20&&after.revision===before.revision;wait++){await screens.display.page.waitForTimeout(250);after=await race();}
   if(!after.timeline||after.timeline.startsAtUtc===before.timeline?.startsAtUtc){await tick(request,true);continue;}
   const timeline=after.timeline as {phase:number;laps:number[];durationMs:number;events:{kind:string}[]};
   const moments=timeline.events.filter(e=>supported.includes(e.kind)).length;
   const playing=await expect(highlightStatus(screens.display.page)).toHaveText(/^Illustrative/,{timeout:10000}).then(()=>true,()=>false);
   const frames=playing?await sample(screens.display.page,3000):null;
   phases.push({phase:timeline.phase,laps:timeline.laps,durationMs:timeline.durationMs,timelineEvents:timeline.events.length,supportedMoments:moments,lifecycle:after.lifecycle,framesDuringPlayback:frames});
   if(moments>densest){
    densest=moments;
    for(const size of ['display','tablet','phone'] as const){const s=screens[size].page;
     await s.screenshot({path:shot('dense-playing-tv-'+size)});await board(s).screenshot({path:shot('dense-playing-board-'+size)});
    }
   }
   await tick(request,true);
  }
  evidence['phases']=phases;
  evidence['presentationTotalMs']=phases.reduce((sum,p)=>sum+(p.durationMs as number),0);

  // Dense-event screen once every highlight is shown: skip, replay and reduced motion end on the same text.
  const final=((await race()).classification as Car[]).sort((a,b)=>a.position-b.position);
  for(const s of all){await tick(request,true);await s.page.reload();await expect(cars(s.page)).toHaveCount(final.length,{timeout:30000});}
  const finalText=await items(screens.display.page).allTextContents();
  await expect(highlightStatus(screens.calm.page)).toHaveText(complete);
  expect(await items(screens.calm.page).allTextContents()).toEqual(finalText);
  await highlights(screens.display.page).getByRole('button',{name:'Replay highlights',exact:true}).click();
  await expect(highlightStatus(screens.display.page)).toHaveText(/^Illustrative highlights/);
  evidence['replayFrames']=await sample(screens.display.page,2000);
  await highlights(screens.display.page).getByRole('button',{name:'Skip highlights',exact:true}).click();
  await expect(highlightStatus(screens.display.page)).toHaveText(complete);
  expect(await items(screens.display.page).allTextContents()).toEqual(finalText);
  for(const size of ['display','tablet','phone'] as const){
   await expect(cars(screens[size].page)).toHaveText(final.map(car=>new RegExp('^P'+car.position+' · '+car.name+' · '+(car.pitState==='retired'?'Retired':'Finished')+'$')));
   await screens[size].page.screenshot({path:shot('final-tv-'+size),fullPage:true});
  }

  // A lost graphics context falls back to the car list and tower.
  await board(screens.display.page).locator('canvas').evaluate((canvas:HTMLCanvasElement)=>{const gl=canvas.getContext('webgl2')??canvas.getContext('webgl');gl?.getExtension('WEBGL_lose_context')?.loseContext();});
  await expect(status(screens.display.page)).toHaveText(fallback);
  await expect(cars(screens.display.page)).toHaveCount(final.length);await expect(tower(screens.display.page)).toBeVisible();
  await screens.display.page.screenshot({path:shot('fallback-tv-display')});

  // A dropped connection recovers to the same exact order without replaying old highlights.
  await screens.tablet.context.setOffline(true);await screens.tablet.page.waitForTimeout(6000);await screens.tablet.context.setOffline(false);
  await expect(cars(screens.tablet.page)).toHaveText(final.map(car=>new RegExp('^P'+car.position+' · '+car.name+' · ')),{timeout:30000});
  await expect(highlightStatus(screens.tablet.page)).toHaveText(complete);

  // Slower devices: the same final board under DevTools CPU throttling, to see which quality tier each settles on.
  const throttled:Record<string,unknown>={};
  for(const rate of [4,6,8]){
   const s=await screen(browser,origin,'display');const cdp=await s.context.newCDPSession(s.page);await cdp.send('Emulation.setCPUThrottlingRate',{rate});
   try{await s.page.goto(campaign+'/tv');await expect(cars(s.page)).toHaveCount(final.length,{timeout:60000});await s.page.waitForTimeout(5000);
    const frames=await sample(s.page,4000);throttled['x'+rate]={status:await status(s.page).textContent(),...frames};}
   finally{await s.context.close();}
  }
  evidence['cpuThrottled']=throttled;

  for(const s of all)expect(s.writes).toEqual([]);
 }finally{
  writeFileSync(out+'/measurements.json',JSON.stringify(evidence,null,1));
  for(const s of all)await s.context.close();
 }
});
