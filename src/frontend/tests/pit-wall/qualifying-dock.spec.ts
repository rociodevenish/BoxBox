import {test,expect,type Browser,type Page} from '@playwright/test';
import {mkdirSync} from 'node:fs';
import {apiPort,captures} from '../../playwright.runtime';

async function joinAs(browser:Browser,origin:string,invitation:string,name:string,constructor:string){
 const context=await browser.newContext({baseURL:origin,viewport:{width:390,height:844}});const page=await context.newPage();
 await page.goto(invitation);await page.getByLabel('Your name',{exact:true}).fill(name);await page.getByRole('button',{name:'Join as guest',exact:true}).click();
 await page.getByRole('button',{name:'Claim '+constructor,exact:true}).click();
 return page;
}
async function prepare(page:Page,campaign:string,constructor:string){
 await page.goto(campaign);const workbench=page.getByRole('region',{name:'Preparation workbench · '+constructor,exact:true});
 await workbench.getByRole('button',{name:'Complete weekend preparation',exact:true}).click();await expect(workbench.getByRole('region',{name:'Preparation summary',exact:true})).toBeVisible();
}
const dockOf=(page:Page)=>page.getByRole('region',{name:'Your call',exact:true});
async function call(page:Page,car:number,approach:string){
 const radio=dockOf(page).getByRole('listitem').nth(car).getByRole('radio',{name:new RegExp('Approach: '+approach+'$')});await radio.check();
}

test('Several players lock qualifying calls in the dock and see them revealed after playback',async({page,browser,request})=>{
 test.setTimeout(420000);mkdirSync(captures,{recursive:true});await page.setViewportSize({width:1280,height:900});
 const email='qualifying-dock-'+Date.now()+'@example.test',password='Local-test-password-123';
 await page.goto('/login?returnTo=%2Fcampaigns%2Fnew');await page.getByLabel('Your name',{exact:true}).fill('Dock host');await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:'Create account',exact:true}).click();
 await page.getByLabel('Campaign name').fill('Qualifying dock');await page.getByRole('button',{name:'Create campaign',exact:true}).click();await page.getByRole('button',{name:'Claim McLaren',exact:true}).click();const campaign=page.url();
 const raceControl=page.getByRole('region',{name:'Race Control',exact:true});
 await raceControl.getByText('Invite players',{exact:true}).click();const invitation=(await raceControl.getByRole('link',{name:'Join link',exact:true}).getAttribute('href'))!;
 const ferrari=await joinAs(browser,new URL(campaign).origin,invitation,'Ferrari guest','Ferrari');
 try{
  const management=page.getByRole('region',{name:'Race Control',exact:true});
  await management.getByRole('button',{name:'Approve Ferrari',exact:true}).click();await management.getByRole('button',{name:'Begin event preparation',exact:true}).click();
  await prepare(page,campaign,'McLaren');await prepare(ferrari,campaign,'Ferrari');
  await expect(dockOf(page)).toHaveCount(0);
  await raceControl.getByRole('button',{name:'Start qualifying',exact:true}).click();
  const weekend=(await page.evaluate(()=>localStorage.getItem('campaign-weekend:'+location.pathname.split('/')[2])))!;

  // The dock leads the stage on a phone and each car shows its options with outlook and risk.
  const guestDock=dockOf(ferrari);await expect(guestDock).toBeVisible();
  const stage=ferrari.locator('.stage-main');await expect(stage.locator(':scope > *').first()).toHaveAttribute('id','your-call');
  expect(await ferrari.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await ferrari.screenshot({path:captures+'/s21-06-dock-390.png',fullPage:true});
  const hostDock=dockOf(page);await expect(hostDock.getByRole('listitem')).toHaveCount(2);
  const firstCar=hostDock.getByRole('listitem').first();await expect(firstCar.getByRole('radio')).toHaveCount(3);
  await expect(firstCar.getByRole('article',{name:/ — identity driver card$/})).toBeVisible();
  // Each card carries the driver's race number.
  await expect(firstCar.getByRole('article',{name:'Lando Norris — identity driver card',exact:true}).locator('.race-number')).toHaveText('Car number 1');
  await expect(hostDock.getByRole('listitem').nth(1).locator('.race-number')).toHaveText('Car number 81');
  await expect(firstCar.locator('.range').first()).toHaveText(/^P\d+–P\d+ · likely P\d+$/);await expect(firstCar.locator('.risk').first()).toHaveText(/^\d+% mistake risk$/);
  const lock=hostDock.getByRole('button',{name:'Lock calls',exact:true});await expect(lock).toBeDisabled();

  // The own Awaiting decisions row jumps to the dock.
  const awaiting=page.getByRole('region',{name:'Awaiting decisions',exact:true});
  await awaiting.getByRole('link',{name:'McLaren',exact:true}).click();await expect(page).toHaveURL(campaign+'#your-call');await expect(hostDock).toBeInViewport();

  await call(page,0,'Safe');await call(page,1,'Push');await lock.click();
  await expect(hostDock.getByRole('status')).toContainText('Change until it plays out');await expect(hostDock.getByRole('listitem')).toHaveCount(0);
  await hostDock.getByRole('button',{name:'Change',exact:true}).click();
  await expect(hostDock.getByRole('listitem').nth(1).getByRole('radio',{name:/Approach: Push$/})).toBeChecked();
  await call(page,0,'All-Out');await hostDock.getByRole('button',{name:'Lock calls',exact:true}).click();await expect(hostDock.getByRole('status')).toContainText('Change until it plays out');

  // Calls stay out of public payloads while the window is open.
  const open=await(await request.get('/api/lobbies/'+weekend+'/qualifying')).text();
  expect(open).not.toMatch(/"(approach|choices|call)"/);expect(open).not.toContain('revealedCalls');
  await expect(raceControl.getByRole('button',{name:'AI finishes the rest',exact:true})).toBeVisible();

  // The last human lock closes the window without the host.
  await call(ferrari,0,'Push');await call(ferrari,1,'Push');await guestDock.getByRole('button',{name:'Lock calls',exact:true}).click();
  for(const device of [page,ferrari]){await expect(device.getByRole('region',{name:'Q1 playback',exact:true})).toBeVisible();await expect(dockOf(device)).toHaveCount(0);}
  const position=await(await request.get('/api/lobbies/'+weekend+'/phase-timeline')).json();
  expect(position.timeline.result.revealedCalls).toEqual([]);
  await expect(page.getByRole('log',{name:'Phase feed',exact:true}).getByRole('listitem').first()).toBeVisible();
  await expect(ferrari.getByRole('log',{name:'Phase feed',exact:true}).getByRole('listitem').first()).toBeVisible();

  // The server clock is frozen; move it past playback so the reveal is pushed to both devices.
  expect((await request.post('http://127.0.0.1:'+apiPort+'/__test/clock',{data:{seconds:Math.ceil(position.timeline.durationMs/1000)+1}})).ok()).toBeTruthy();
  for(const device of [page,ferrari]){
   const calls=device.getByRole('region',{name:'Revealed calls',exact:true});
   await expect(calls).toContainText('McLaren',{timeout:position.timeline.durationMs+20000});await expect(calls).toContainText('Ferrari');await expect(calls).toContainText('All-Out');
  }
  const result=page.getByRole('region',{name:'Q1 result',exact:true});
  await expect(result.getByRole('list',{name:'Your position changes',exact:true}).getByRole('listitem')).toHaveCount(2);
  // Each classified car shows its driver code beside its team colour.
  const norris=result.getByRole('list',{name:'Classification',exact:true}).getByRole('listitem').filter({hasText:'Lando Norris'});
  await expect(norris.locator('.code')).toHaveText('NOR');await expect(norris).toContainText('McLaren');
  expect(await norris.evaluate(row=>getComputedStyle(row).borderLeftColor)).toBe('rgb(255, 128, 0)');
  await page.screenshot({path:captures+'/s21-06-q1-revealed.png',fullPage:true});

  // Manual wakeups stand in for the presentation pause before Q2 opens.
  const config=await(await request.get('/api/auth/config')).json();const login=await request.post(config.emulatorUrl+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+config.apiKey,{data:{email,password,returnSecureToken:true}});const headers={Authorization:'Bearer '+(await login.json()).idToken};
  const resolved=await(await request.get('/api/lobbies/'+weekend+'/qualifying')).json();
  expect((await request.post('/api/lobbies/'+weekend+'/qualifying/continue',{headers,data:{commandId:crypto.randomUUID(),phase:1,windowRevision:resolved.windowRevision}})).ok()).toBeTruthy();
  await expect(page.getByRole('region',{name:'Awaiting decisions',exact:true}).getByRole('listitem').first()).toContainText('Q2');
  await expect(result).toBeVisible();

  // The host has AI finish every stalled team's calls.
  await raceControl.getByRole('button',{name:'AI finishes the rest',exact:true}).click();
  await expect(page.getByRole('region',{name:'Q2 playback',exact:true})).toBeVisible();await expect(dockOf(page)).toHaveCount(0);

  // The old qualifying page sends campaign players to the Pit Wall.
  await ferrari.goto('/qualifying/'+weekend+'?team=team-02');await expect(ferrari).toHaveURL(campaign);
 }finally{await ferrari.context().close();}
});
