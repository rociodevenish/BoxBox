import {test,expect,type Browser,type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {apiPort,captures} from '../../playwright.runtime';

async function joinAs(browser:Browser,origin:string,invitation:string,name:string,constructor:string){
 const context=await browser.newContext({baseURL:origin,viewport:{width:1280,height:900}});const page=await context.newPage();
 await page.goto(invitation);await page.getByLabel('Your name',{exact:true}).fill(name);await page.getByRole('button',{name:'Join as guest',exact:true}).click();
 await page.getByRole('button',{name:'Claim '+constructor,exact:true}).click();
 return page;
}
async function prepare(page:Page,campaign:string,constructor:string){
 await page.goto(campaign);const workbench=page.getByRole('region',{name:'Preparation workbench · '+constructor,exact:true});
 await workbench.getByRole('button',{name:'Complete weekend preparation',exact:true}).click();await expect(workbench.getByRole('region',{name:'Preparation summary',exact:true})).toBeVisible();
}
const dockOf=(page:Page)=>page.getByRole('region',{name:'Your call',exact:true});
const playbackOf=(page:Page)=>page.getByRole('region',{name:/^Race phase \d+ playback$/});
const feedCount=(page:Page)=>page.locator('[aria-label="Phase feed"] li').count();
const towerOf=(page:Page)=>page.getByRole('region',{name:'Race timing tower',exact:true});

test('Several players run a campaign race from the Pit Wall dock through a Safety Car, a host pause and a local replay',async({page,browser,request})=>{
 test.setTimeout(600000);mkdirSync(captures,{recursive:true});await page.setViewportSize({width:1280,height:900});
 const email='pit-race-'+Date.now()+'@example.test',password='Local-test-password-123';
 await page.goto('/login?returnTo=%2Fcampaigns%2Fnew');await page.getByLabel('Your name',{exact:true}).fill('Race host');await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:'Create account',exact:true}).click();
 await page.getByLabel('Campaign name').fill('Pit Wall race');await page.getByRole('button',{name:'Create campaign',exact:true}).click();await page.getByRole('button',{name:'Claim McLaren',exact:true}).click();
 const campaign=page.url(),origin=new URL(campaign).origin;
 const raceControl=page.getByRole('region',{name:'Race Control',exact:true});
 await raceControl.getByText('Invite players',{exact:true}).click();const invitation=(await raceControl.getByRole('link',{name:'Join link',exact:true}).getAttribute('href'))!;
 const ferrari=await joinAs(browser,origin,invitation,'Ferrari guest','Ferrari');
 const screen=await browser.newContext({baseURL:origin,viewport:{width:1920,height:1080}});const tv=await screen.newPage();
 const devices=[page,ferrari,tv];
 try{
  const management=page.getByRole('region',{name:'Race Control',exact:true});
  await management.getByRole('button',{name:'Approve Ferrari',exact:true}).click();await management.getByRole('button',{name:'Begin event preparation',exact:true}).click();
  await prepare(page,campaign,'McLaren');await prepare(ferrari,campaign,'Ferrari');
  await raceControl.getByRole('button',{name:'Start qualifying',exact:true}).click();
  const weekend=(await page.evaluate(()=>localStorage.getItem('campaign-weekend:'+location.pathname.split('/')[2])))!;
  await tv.goto(campaign+'/tv');

  // The fixture clock is frozen; each new timeline gets one server clock that runs in real time from its first calibration.
  const shared={key:'',startedAt:0};
  for(const device of devices)await device.route('**/api/lobbies/*/phase-timeline',async route=>{const response=await route.fetch();const text=await response.text();if(!response.ok()||!text)return route.fulfill({response});const body=JSON.parse(text);
   const key=body.timeline?.startsAtUtc??'';if(key!==shared.key){shared.key=key;shared.startedAt=Date.now();}
   body.serverTimeUtc=new Date(Date.parse(body.serverTimeUtc)+Date.now()-shared.startedAt).toISOString();await route.fulfill({response,json:body});});
  // Keep the team snapshots the docks load, to check battle calls against the server's options.
  const snapshots=new Map<Page,{phase:number;windowKind?:string|null;cars:{driverId:string;battleOptions:string[];safetyCar?:{status:string}|null}[]}>();
  for(const device of [page,ferrari])device.on('response',async response=>{if(/\/lobbies\/[^/]+\/teams\/team-\d+\?deviceId=/.test(response.url())&&response.request().method()==='GET'&&response.ok()){const body=await response.json().catch(()=>null);if(Array.isArray(body?.cars))snapshots.set(device,body);}});

  const config=await(await request.get('/api/auth/config')).json();const login=await request.post(config.emulatorUrl+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+config.apiKey,{data:{email,password,returnSecureToken:true}});const headers={Authorization:'Bearer '+(await login.json()).idToken};
  const tick=async(seconds:number)=>expect((await request.post('http://127.0.0.1:'+apiPort+'/__test/clock',{data:{seconds}})).ok()).toBeTruthy();
  const race=async()=>(await request.get('/api/sessions/'+weekend)).json();

  // Qualifying is not under test here: the host has AI finish each session.
  for(let i=0;;i++){
   if(i===40)throw new Error('The race never started');
   await tick(3600);if((await request.get('/api/sessions/'+weekend)).ok())break;
   const q=await(await request.get('/api/lobbies/'+weekend+'/qualifying')).json();const phase=Number(q.session.substring(1));
   if(q.lifecycle==='awaiting-decisions'&&!q.paused)expect((await request.post('/api/lobbies/'+weekend+'/qualifying/finish',{headers,data:{commandId:randomUUID(),phase,windowRevision:q.windowRevision}})).ok()).toBeTruthy();
   else if(q.lifecycle==='grid-ready')expect((await request.post('/api/lobbies/'+weekend+'/qualifying/lights-out',{headers,data:{}})).ok()).toBeTruthy();
   else if(q.lifecycle==='session-result')expect((await request.post('/api/lobbies/'+weekend+'/qualifying/continue',{headers,data:{commandId:randomUUID(),phase,windowRevision:q.windowRevision}})).ok()).toBeTruthy();
  }

  let windows=0,safetyCar=false,played=false;
  for(let i=0;;i++){
   if(i===60)throw new Error('The race did not finish');
   const state=await race();
      if(state.lifecycle==='finished')break;
   if(state.lifecycle==='phase-result'){await tick(3600);expect((await request.post('/api/lobbies/'+weekend+'/continue',{headers,data:{commandId:randomUUID(),phase:state.phase,windowRevision:state.windowRevision}})).ok()).toBeTruthy();continue;}
   if(state.lifecycle!=='awaiting-decisions'){await page.waitForTimeout(250);continue;}
   windows++;
   const awaiting=page.getByRole('region',{name:'Awaiting decisions',exact:true});
   await expect(awaiting).toContainText('McLaren');
   if(state.safetyCar||state.weatherReaction?.safetyCarActive){
    // Yellow, and also a text flag so colour is not the only signal.
    for(const device of devices){const block=device.getByRole('region',{name:'Awaiting decisions',exact:true});await expect(block).toHaveClass(/safety-car/);await expect(block.getByRole('status').filter({hasText:'Safety Car'})).toBeVisible();}
    expect(await awaiting.evaluate(block=>getComputedStyle(block).backgroundColor)).toBe('rgb(46, 40, 16)');
    if(!safetyCar)await page.screenshot({path:captures+'/s21-07-safety-car.png',fullPage:true});
    safetyCar=true;
   }else await expect(awaiting).not.toHaveClass(/safety-car/);
   await expect(dockOf(tv)).toHaveCount(0);

   // In the first window both players lock and the last lock closes it; later the host locks and lets AI finish the rest.
   for(const [n,device] of (windows===1?[page,ferrari]:[page]).entries()){
    const dock=dockOf(device);const lock=dock.getByRole('button',{name:'Lock calls',exact:true});await expect(lock).toBeEnabled();
    await expect.poll(()=>snapshots.get(device)?.phase).toBe(state.phase);const own=snapshots.get(device)!;const cars=dock.getByRole('listitem');await expect(cars).toHaveCount(own.cars.filter(car=>own.windowKind==='SafetyCar'?car.safetyCar?.status==='available':!['retired','finished'].includes(car.safetyCar?.status??'')).length);
    // Only a car with a rival in range gets a battle call; Safety Car windows have none.
    const inRange=own.windowKind==='SafetyCar'||state.weatherReaction?.safetyCarActive?0:own.cars.filter(car=>car.battleOptions.length>1).length;
    await expect(dock.getByRole('group',{name:'Battle',exact:true})).toHaveCount(inRange);
    await lock.click();
    if(n===0){await expect(dock.getByRole('status')).toContainText('Waiting for the other teams');await expect(dock.getByRole('button',{name:'Change',exact:true})).toHaveCount(0);}
   }
   if(windows>1){await expect(dockOf(ferrari).getByRole('button',{name:'Lock calls',exact:true})).toBeEnabled();await raceControl.getByRole('button',{name:'AI finishes the rest',exact:true}).click();}
   await expect.poll(async()=>{const now=await race();return now.lifecycle!=='awaiting-decisions'||now.windowRevision!==state.windowRevision||now.phase!==state.phase;}).toBeTruthy();

   if(!played){
    played=true;
    for(const device of devices)await expect(playbackOf(device)).toBeVisible();
    // The host pause holds every screen on one offset.
    await expect(ferrari.getByRole('button',{name:'Pause',exact:true})).toHaveCount(0);await expect(tv.getByRole('region',{name:'Race Control',exact:true})).toHaveCount(0);
    await raceControl.getByRole('button',{name:'Pause',exact:true}).click();
    for(const device of devices)await expect(playbackOf(device)).toHaveAttribute('data-state','paused');
    const reelStatus=tv.getByRole('region',{name:'Race highlights',exact:true}).getByRole('status',{name:'Highlight status',exact:true});
    const held=await Promise.all(devices.map(feedCount)),heldReel=await reelStatus.textContent();await page.waitForTimeout(1500);
    expect(await Promise.all(devices.map(feedCount))).toEqual(held);
    // The TV highlights hold too, and a reload while paused comes back at the same moment rather than restarting.
    expect(heldReel).toMatch(/^Illustrative highlights · \d+ of \d+ shown/);await expect(reelStatus).toHaveText(heldReel!);
    await tv.reload();await expect(playbackOf(tv)).toHaveAttribute('data-state','paused');await expect(reelStatus).toHaveText(heldReel!);
    const laps=await Promise.all(devices.map(device=>playbackOf(device).locator('.lap').allTextContents()));expect(laps[1]).toEqual(laps[0]);expect(laps[2]).toEqual(laps[0]);
    // At phone width the host control folds into More.
    await page.setViewportSize({width:390,height:844});const more=raceControl.locator('details.more');await more.getByText('More',{exact:true}).click();
    await more.getByRole('button',{name:'Resume',exact:true}).click();await page.setViewportSize({width:1280,height:900});
    for(const device of devices)await expect(playbackOf(device)).not.toHaveAttribute('data-state','paused');
    await expect.poll(()=>feedCount(page)).toBeGreaterThan(held[0]!+1);
    const [a,b,c]=await Promise.all(devices.map(feedCount));expect(Math.abs(a-b)).toBeLessThanOrEqual(1);expect(Math.abs(a-c)).toBeLessThanOrEqual(1);
    // A replay runs on this device only; Jump to live returns to the shared offset.
    await playbackOf(ferrari).getByRole('button',{name:'Replay',exact:true}).click();
    await expect(playbackOf(ferrari)).toHaveAttribute('data-state','replay');await expect(playbackOf(ferrari).getByRole('paragraph').first()).toContainText('Replay');
    expect(await feedCount(ferrari)).toBeLessThan(await feedCount(page));
    expect(await playbackOf(page).getAttribute('data-state')).not.toBe('replay');
    await playbackOf(ferrari).getByRole('button',{name:'Jump to live',exact:true}).click();
    await expect(playbackOf(ferrari)).not.toHaveAttribute('data-state','replay');
    await expect.poll(async()=>Math.abs(await feedCount(ferrari)-await feedCount(page))).toBeLessThanOrEqual(1);
    await expect(playbackOf(tv).getByRole('button')).toHaveCount(0);
    // Each device highlights its own cars only; the TV highlights none.
    for(const device of devices)await expect(towerOf(device)).toBeVisible();
    const mine=(device:Page)=>towerOf(device).locator('tr.leader').allTextContents();
    const [mclaren,scuderia,neutral]=await Promise.all(devices.map(mine));
    expect(mclaren).toHaveLength(2);expect(scuderia).toHaveLength(2);expect(neutral).toHaveLength(0);
    expect(mclaren.filter(row=>scuderia.includes(row))).toEqual([]);
    const norris=towerOf(tv).locator('tbody tr').filter({hasText:'Lando Norris'}).locator('.identity');
    await expect(norris.locator('.short-name')).toBeVisible();await expect(norris.locator('.short-name')).toHaveText('NOR');
    expect(await norris.evaluate(identity=>getComputedStyle(identity).borderLeftColor)).toBe('rgb(255, 128, 0)');
    await tv.screenshot({path:captures+'/s21-07-tv-tower-1920.png',fullPage:true});
    await ferrari.screenshot({path:captures+'/s21-07-race-playback.png',fullPage:true});
   }
  }
  expect(safetyCar).toBeTruthy();expect(windows).toBeGreaterThanOrEqual(2);

  // The board's local highlight playback is the TV's only control.
  await expect(tv.getByRole('button').filter({hasNotText:/^(Skip|Replay) highlights$/})).toHaveCount(0);

  // The old race routes send campaign devices to the Pit Wall.
  await ferrari.goto('/race/controller/'+weekend);await expect(ferrari).toHaveURL(campaign);
  await tv.goto('/race/display/'+weekend);await expect(tv).toHaveURL(campaign+'/tv');
 }finally{for(const device of devices)await device.unrouteAll({behavior:'ignoreErrors'});await screen.close();await ferrari.context().close();}
});
