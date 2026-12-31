import {test,expect,type Browser,type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {finishWeekend,hostApi,hostCampaign,mode,prepareOnWorkbench,raceControl,tick,weekendOf} from './flow';

const highlights=(page:Page)=>page.getByRole('region',{name:'Race highlights',exact:true});
const status=(page:Page)=>highlights(page).getByRole('status',{name:'Highlight status',exact:true});
const items=(page:Page)=>highlights(page).getByRole('list',{name:'Highlight list',exact:true}).getByRole('listitem');
const cars=(page:Page)=>page.getByRole('region',{name:'Race board',exact:true}).getByRole('list',{name:'Cars on the board',exact:true}).getByRole('listitem');
const complete='Highlights complete · exact order from the timing tower';
const supported=['overtake','pit','retirement','incident','safety-car','weather'];
interface TimelineEvent {kind:string;text:string}

async function screen(browser:Browser,origin:string,reducedMotion:'reduce'|'no-preference'){
 const context=await browser.newContext({baseURL:origin,viewport:{width:1920,height:1080},reducedMotion});const page=await context.newPage();
 const writes:string[]=[];page.on('request',call=>{if(call.url().includes('/api/')&&call.method()!=='GET')writes.push(call.method()+' '+call.url());});
 return {page,writes};
}

test('The TV plays, skips and replays race highlights with the same text, and reconciles to the exact classification',async({page,browser,request})=>{
 test.setTimeout(300000);await page.setViewportSize({width:1280,height:900});
 const email='pit-highlights-'+Date.now()+'@example.test';
 const {campaign,origin}=await hostCampaign(page,{email,name:'Pit Wall highlights'});
 await raceControl(page).getByRole('button',{name:'Begin event preparation',exact:true}).click();
 await prepareOnWorkbench(page);
 await raceControl(page).getByRole('button',{name:'Start qualifying',exact:true}).click();await expect(mode(page)).toHaveText('Live');
 const weekend=await weekendOf(page);
 await finishWeekend(request,email,weekend,{lightsOut:false});
 const {post}=await hostApi(request,email);
 const race=async()=>(await request.get('/api/sessions/'+weekend)).json();

 const tv=await screen(browser,origin,'no-preference'),calm=await screen(browser,origin,'reduce');
 try{
  for(const device of [tv.page,calm.page])await device.goto(campaign+'/tv');
  await post('/api/lobbies/'+weekend+'/qualifying/lights-out');
  await expect.poll(async()=>{await tick(request,true);const response=await request.get('/api/sessions/'+weekend);return response.ok()?((await response.json()).opening?.cars?.length??0):0;}).toBeGreaterThan(0);

  // The automatic start is the first highlight, told from the recorded opening.
  const opening=(await race()).opening as {cars:{name:string;position:number}[]};
  const leader=[...opening.cars].sort((a,b)=>a.position-b.position)[0].name;
  for(const device of [tv.page,calm.page]){
   await expect(status(device)).toHaveText(complete,{timeout:20000});
   await expect(items(device)).toHaveText([new RegExp('^Start · Lights out · '+leader+' leads ')]);
  }

  // The host continues and has AI finish the first window, which commits a phase timeline.
  const opened=await race();await post('/api/lobbies/'+weekend+'/continue',{commandId:randomUUID(),phase:opened.phase,windowRevision:opened.windowRevision});
  await expect.poll(async()=>(await race()).lifecycle).toBe('awaiting-decisions');
  const window=await race();await post('/api/lobbies/'+weekend+'/race/finish',{commandId:randomUUID(),phase:window.phase,windowRevision:window.windowRevision});
  await expect.poll(async()=>(await race()).timeline?.startsAtUtc??'').not.toBe(opened.timeline?.startsAtUtc??'');
  const timeline=(await race()).timeline as {events:TimelineEvent[]};

  // While it plays the board says it is illustrative; skipping shows every highlight at once.
  await expect(status(tv.page)).toHaveText(/^Illustrative highlights · \d+ of \d+ shown · not exact positions$/);
  await highlights(tv.page).getByRole('button',{name:'Skip highlights',exact:true}).click();
  await expect(status(tv.page)).toHaveText(complete);
  const skipped=await items(tv.page).allTextContents();
  expect(skipped.length).toBeGreaterThan(0);
  const moments=timeline.events.filter(event=>supported.includes(event.kind));
  for(const text of skipped)expect(moments.some(event=>text.endsWith(event.text))||/^(Quiet phase|Busy phase) · /.test(text)).toBe(true);
  if(!moments.length)expect(skipped).toEqual([expect.stringMatching(/^Quiet phase · /)]);

  // Reduced motion plays the same highlights to the same end.
  await expect(status(calm.page)).toHaveText(complete,{timeout:60000});
  expect(await items(calm.page).allTextContents()).toEqual(skipped);

  // A replay runs on this screen only and ends with the same text.
  await highlights(tv.page).getByRole('button',{name:'Replay highlights',exact:true}).click();
  await expect(status(tv.page)).toHaveText(/^Illustrative highlights · \d+ of \d+ shown · not exact positions$/);
  await expect(status(tv.page)).toHaveText(complete,{timeout:60000});
  expect(await items(tv.page).allTextContents()).toEqual(skipped);

  // After playback the board shows the exact committed order; a reload does not replay old highlights.
  const exact=((await race()).classification as {name:string;position:number}[]).sort((a,b)=>a.position-b.position);
  await expect(cars(tv.page)).toHaveText(exact.map(car=>new RegExp('^P'+car.position+' · '+car.name+' · ')),{timeout:60000});
  // Move the frozen fixture clock past the playback so the reload sees it already over.
  await tick(request,true);await tv.page.reload();
  await expect(status(tv.page)).toHaveText(complete);
  expect(await items(tv.page).allTextContents()).toEqual(skipped);
  const after=((await race()).classification as {name:string;position:number}[]).sort((a,b)=>a.position-b.position);
  await expect(cars(tv.page)).toHaveText(after.map(car=>new RegExp('^P'+car.position+' · '+car.name+' · ')));

  // The TV never posts: skip and replay apply no effect and the server moved on without it.
  expect(tv.writes).toEqual([]);expect(calm.writes).toEqual([]);
 }finally{await tv.page.context().close();await calm.page.context().close();}
});
