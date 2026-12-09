import {test,expect,type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {apiPort,captures} from '../../playwright.runtime';
import {neutral} from './neutral';

test('The Pit Wall holds the Grid until Lights out and the Classification until Close round',async({page,browser,request})=>{
 test.setTimeout(600000);mkdirSync(captures,{recursive:true});await page.setViewportSize({width:1280,height:900});
 const email='pit-gates-'+Date.now()+'@example.test',password='Local-test-password-123';
 await page.goto('/login?returnTo=%2Fcampaigns%2Fnew');await page.getByLabel('Your name',{exact:true}).fill('Gate host');await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:'Create account',exact:true}).click();
 await page.getByLabel('Campaign name').fill('Pit Wall gates');await page.getByRole('button',{name:'Create campaign',exact:true}).click();await page.getByRole('button',{name:'Claim McLaren',exact:true}).click();
 const campaign=page.url(),origin=new URL(campaign).origin;
 const raceControl=page.getByRole('region',{name:'Race Control',exact:true});
 await raceControl.getByText('Invite players',{exact:true}).click();const invitation=(await raceControl.getByRole('link',{name:'Join link',exact:true}).getAttribute('href'))!;
 const guestContext=await browser.newContext({baseURL:origin,viewport:{width:1280,height:900}});const ferrari=await guestContext.newPage();
 await ferrari.goto(invitation);await ferrari.getByLabel('Your name',{exact:true}).fill('Ferrari guest');await ferrari.getByRole('button',{name:'Join as guest',exact:true}).click();await ferrari.getByRole('button',{name:'Claim Ferrari',exact:true}).click();
 const screen=await browser.newContext({baseURL:origin,viewport:{width:1920,height:1080}});const tv=await screen.newPage();
 const mode=(device:Page)=>device.getByRole('region',{name:'Circuit header',exact:true}).getByRole('status',{name:'Mode',exact:true});
 const grid=(device:Page)=>device.getByRole('region',{name:'Grid',exact:true});
 const classification=(device:Page)=>device.getByRole('region',{name:'Classification',exact:true});
 try{
  const management=page.getByRole('region',{name:'Race Control',exact:true});
  await management.getByRole('button',{name:'Approve Ferrari',exact:true}).click();await management.getByRole('button',{name:'Begin event preparation',exact:true}).click();
  await raceControl.getByRole('button',{name:'Start now · AI finishes preparation',exact:true}).click();await expect(mode(page)).toHaveText('Live');
  const weekend=(await page.evaluate(()=>localStorage.getItem('campaign-weekend:'+location.pathname.split('/')[2])))!;
  await ferrari.goto(campaign);await tv.goto(campaign+'/tv');

  const config=await(await request.get('/api/auth/config')).json();const login=await request.post(config.emulatorUrl+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+config.apiKey,{data:{email,password,returnSecureToken:true}});const headers={Authorization:'Bearer '+(await login.json()).idToken};
  const tick=async()=>expect((await request.post('http://127.0.0.1:'+apiPort+'/__test/clock',{data:{seconds:3600}})).ok()).toBeTruthy();

  // Qualifying is not under test here: the host has AI finish each session.
  let pausedOnce=false;
  for(let i=0;;i++){
   if(i===30)throw new Error('The grid was never set');
   await tick();const q=await(await request.get('/api/lobbies/'+weekend+'/qualifying')).json();const phase=Number(q.session.substring(1));
   if(q.lifecycle==='grid-ready')break;
   if(q.lifecycle==='awaiting-decisions'&&!q.paused){
    expect((await request.post('/api/lobbies/'+weekend+'/qualifying/finish',{headers,data:{commandId:randomUUID(),phase,windowRevision:q.windowRevision}})).ok()).toBeTruthy();
    if(phase===1&&!pausedOnce){
     // The host pause holds qualifying playback on every screen until Resume.
     pausedOnce=true;const playback=(device:Page)=>device.getByRole('region',{name:'Q1 playback',exact:true});
     await raceControl.getByRole('button',{name:'Pause',exact:true}).click();
     for(const device of [page,ferrari])await expect(playback(device)).toHaveAttribute('data-state','paused');
     await raceControl.getByRole('button',{name:'Resume',exact:true}).click();
     for(const device of [page,ferrari])await expect(playback(device)).not.toHaveAttribute('data-state','paused');
    }
   }
   else if(q.lifecycle==='session-result')expect((await request.post('/api/lobbies/'+weekend+'/qualifying/continue',{headers,data:{commandId:randomUUID(),phase,windowRevision:q.windowRevision}})).ok()).toBeTruthy();
  }

  // The grid holds: no race exists until the host presses Lights out, however long it waits.
  await tick();expect((await request.get('/api/sessions/'+weekend)).ok()).toBeFalsy();
  // Each device holds the grid back until its own Q3 playback ends.
  for(const device of [page,ferrari,tv]){await expect(grid(device).getByRole('heading',{name:/^Pole · /})).toBeVisible({timeout:120000});await expect(mode(device)).toHaveText('Result');await expect(grid(device).getByRole('region',{name:'Revealed calls',exact:true})).toBeVisible();}
  await expect(grid(page).getByRole('region',{name:'Your grid',exact:true}).getByRole('listitem')).toHaveCount(2);
  await expect(grid(ferrari).getByRole('region',{name:'Your grid',exact:true}).getByRole('listitem')).toHaveCount(2);
  await expect(grid(page).getByRole('region',{name:'Your grid',exact:true})).toContainText(/P\d+ · /);
  const lightsOut=raceControl.getByRole('button',{name:'Lights out',exact:true});await expect(lightsOut).toBeEnabled();await expect(raceControl.getByRole('status')).toHaveText(/^Grid set · Pole /);
  await expect(ferrari.getByRole('region',{name:'Race Control',exact:true})).toHaveCount(0);await expect(grid(ferrari).getByRole('status')).toHaveText('Waiting for the host to start the race.');
  await neutral(tv);
  await page.screenshot({path:captures+'/s21-08-grid-host.png',fullPage:true});

  await lightsOut.click();
  await expect.poll(async()=>(await request.get('/api/sessions/'+weekend)).ok()).toBeTruthy();
  for(const device of [page,ferrari,tv]){await expect(grid(device)).toHaveCount(0);await expect(mode(device)).toHaveText('Live');}
  await expect(lightsOut).toHaveCount(0);

  for(let i=0;;i++){
   if(i===40)throw new Error('The race did not finish');
   await tick();const state=await(await request.get('/api/sessions/'+weekend)).json();if(state.lifecycle==='finished')break;
   if(state.lifecycle==='phase-result'||state.lifecycle==='awaiting-decisions'){const result=await request.post('/api/lobbies/'+weekend+'/'+(state.lifecycle==='phase-result'?'continue':'race/finish'),{headers,data:{commandId:randomUUID(),phase:state.phase,windowRevision:state.windowRevision}});expect(result.ok(),await result.text()).toBeTruthy();}
  }

  // The classification holds until the host closes the round.
  for(const device of [page,ferrari]){
   const held=classification(device);await expect(held.getByRole('heading',{name:/^Winner · /})).toBeVisible({timeout:120000});await expect(mode(device)).toHaveText('Result');
   await expect(held.getByRole('list',{name:'Points and strategies',exact:true}).getByRole('listitem').first()).toContainText(/^P1.*\d+ stops? · (Soft|Medium|Hard|Intermediate|Wet)\+\d+ pts$/);
   await expect(held.getByRole('list',{name:"Constructors' movement",exact:true}).getByRole('listitem')).toHaveCount(11);
   await expect(held.locator('.own-team').first()).toBeVisible();
   await expect(held.getByLabel('Recap',{exact:true})).toHaveText(/^.+ wins (by \d+\.\ds |by \d+ laps? )?from .+\. Your best: .+ in P\d+\.$/);
  }
  const closeRound=raceControl.getByRole('button',{name:'Close round',exact:true});await expect(closeRound).toBeEnabled();await expect(raceControl.getByRole('status')).toHaveText('Classification final');
  await expect(ferrari.getByRole('region',{name:'Race Control',exact:true})).toHaveCount(0);await expect(classification(ferrari).getByRole('status')).toHaveText('Waiting for the host to close the round.');
  await expect(classification(tv).getByRole('heading',{name:/^Winner · /})).toBeVisible({timeout:120000});await expect(classification(tv).getByLabel('Recap',{exact:true})).toHaveText(/^.+ wins (by \d+\.\ds |by \d+ laps? )?from .+\.$/);await expect(classification(tv).getByLabel('Recap',{exact:true})).not.toContainText('Your best');await neutral(tv);
  await page.screenshot({path:captures+'/s21-08-classification-host.png',fullPage:true});

  await closeRound.click();
  await expect(classification(page)).toHaveCount(0);await expect(closeRound).toHaveCount(0);
  await ferrari.reload();await expect(mode(ferrari)).toBeVisible();await expect(classification(ferrari)).toHaveCount(0);
 }finally{await screen.close();await guestContext.close();}
});
