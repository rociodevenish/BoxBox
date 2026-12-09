import {test,expect,type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {apiPort,captures} from '../../playwright.runtime';
import {neutral} from './neutral';

test('Develop sits between rounds on one bench and Start Round N waits for every player',async({page,browser,request})=>{
 test.setTimeout(600000);mkdirSync(captures,{recursive:true});await page.setViewportSize({width:1280,height:900});
 const email='pit-develop-'+Date.now()+'@example.test',password='Local-test-password-123';
 await page.goto('/login?returnTo=%2Fcampaigns%2Fnew');await page.getByLabel('Your name',{exact:true}).fill('Develop host');await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:'Create account',exact:true}).click();
 await page.getByLabel('Campaign name').fill('Pit Wall develop');await page.getByRole('button',{name:'Create campaign',exact:true}).click();await page.getByRole('button',{name:'Claim McLaren',exact:true}).click();
 const campaign=page.url(),origin=new URL(campaign).origin,id=new URL(campaign).pathname.split('/')[2];
 const raceControl=page.getByRole('region',{name:'Race Control',exact:true});
 await raceControl.getByText('Invite players',{exact:true}).click();const invitation=(await raceControl.getByRole('link',{name:'Join link',exact:true}).getAttribute('href'))!;
 const guestContext=await browser.newContext({baseURL:origin,viewport:{width:1280,height:900}});const ferrari=await guestContext.newPage();
 await ferrari.goto(invitation);await ferrari.getByLabel('Your name',{exact:true}).fill('Ferrari guest');await ferrari.getByRole('button',{name:'Join as guest',exact:true}).click();await ferrari.getByRole('button',{name:'Claim Ferrari',exact:true}).click();
 const screen=await browser.newContext({baseURL:origin,viewport:{width:1920,height:1080}});const tv=await screen.newPage();
 const header=(device:Page)=>device.getByRole('region',{name:'Circuit header',exact:true});
 const bench=(device:Page)=>device.getByRole('region',{name:'Develop bench',exact:true});
 try{
  const management=page.getByRole('region',{name:'Race Control',exact:true});
  await management.getByRole('button',{name:'Approve Ferrari',exact:true}).click();await management.getByRole('button',{name:'Begin event preparation',exact:true}).click();
  await raceControl.getByRole('button',{name:'Start now · AI finishes preparation',exact:true}).click();await expect(header(page).getByRole('status',{name:'Mode',exact:true})).toHaveText('Live');
  const weekend=(await page.evaluate(()=>localStorage.getItem('campaign-weekend:'+location.pathname.split('/')[2])))!;

  // The weekend itself is not under test: the host has AI finish it through the API, then closes the round.
  const config=await(await request.get('/api/auth/config')).json();const login=await request.post(config.emulatorUrl+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+config.apiKey,{data:{email,password,returnSecureToken:true}});const headers={Authorization:'Bearer '+(await login.json()).idToken};
  const tick=async()=>expect((await request.post('http://127.0.0.1:'+apiPort+'/__test/clock',{data:{seconds:3600}})).ok()).toBeTruthy();
  const ok=async(path:string,data:unknown)=>{const response=await request.post(path,{headers,data});expect(response.ok(),await response.text()).toBeTruthy();return response.json();};
  for(let i=0;;i++){
   if(i===30)throw new Error('The grid was never set');
   await tick();const q=await(await request.get('/api/lobbies/'+weekend+'/qualifying')).json();const phase=Number(q.session.substring(1));
   if(q.lifecycle==='grid-ready')break;
   if(q.lifecycle==='awaiting-decisions'&&!q.paused)await ok('/api/lobbies/'+weekend+'/qualifying/finish',{commandId:randomUUID(),phase,windowRevision:q.windowRevision});
   else if(q.lifecycle==='session-result')await ok('/api/lobbies/'+weekend+'/qualifying/continue',{commandId:randomUUID(),phase,windowRevision:q.windowRevision});
  }
  await ok('/api/lobbies/'+weekend+'/qualifying/lights-out',{});
  for(let i=0;;i++){
   if(i===40)throw new Error('The race did not finish');
   await tick();const state=await(await request.get('/api/sessions/'+weekend)).json();if(state.lifecycle==='finished')break;
   if(state.lifecycle==='phase-result'||state.lifecycle==='awaiting-decisions')await ok('/api/lobbies/'+weekend+'/'+(state.lifecycle==='phase-result'?'continue':'race/finish'),{commandId:randomUUID(),phase:state.phase,windowRevision:state.windowRevision});
  }
  await ok('/api/campaigns/'+id+'/next/prepare',{});

  await page.reload();await ferrari.goto(campaign);await tv.goto(campaign+'/tv');
  // The header leaves the circuit for the season calendar.
  for(const device of [page,ferrari]){
   const between=header(device);await expect(between.getByRole('heading',{name:'Between rounds',exact:true})).toBeVisible();await expect(between.getByRole('status',{name:'Mode',exact:true})).toHaveText('Paddock');
   const rounds=between.getByRole('list',{name:'Season rounds',exact:true}).getByRole('listitem');
   await expect(rounds.first()).toContainText(/^R1 .+, done$/);await expect(rounds.nth(1)).toHaveText('Develop');await expect(rounds.nth(1)).toHaveAttribute('aria-current','step');await expect(rounds.nth(2)).toContainText(/^R2 .+, to come$/);
   await expect(rounds.nth(2)).toHaveAttribute('title',/\S/);await expect(between.getByRole('list',{name:'Weekend tracker',exact:true})).toHaveCount(0);
   await expect(device.getByRole('region',{name:'Next circuit',exact:true}).getByRole('heading',{level:2})).toBeVisible();await expect(device.getByRole('region',{name:'Race timing tower',exact:true})).toHaveCount(0);
  }
  // Every between-round job is on one bench, with each opportunity's cost and effect.
  await expect(bench(ferrari).getByRole('group',{name:'Ferrari bench',exact:true}).getByText('Personnel',{exact:true})).toBeVisible();
  await expect(bench(ferrari).getByRole('group',{name:'Ferrari bench',exact:true}).getByText('Construction',{exact:true})).toBeVisible();
  const ferrariBench=bench(ferrari).getByRole('group',{name:'Ferrari bench',exact:true});
  await expect(ferrariBench.getByText('Credits',{exact:true})).toBeVisible();
  const option=ferrariBench.getByRole('list',{name:'Opportunities',exact:true}).getByRole('listitem').first();await expect(option).toContainText(/\d+ credits/);await expect(option).toContainText(/\+1 to \+3/);
  await expect(option.getByRole('button',{name:/^Fund .+ · \d+ credits$/})).toBeEnabled();
  await expect(ferrariBench.getByRole('button',{name:/^Skip · keep \d+ credits$/})).toBeEnabled();
  await expect(ferrari.getByRole('button',{name:/private development/})).toHaveCount(0);

  const startRound=raceControl.getByRole('button',{name:'Start Round 2',exact:true});
  await expect(startRound).toBeDisabled();await expect(raceControl.getByRole('status')).toHaveText('Waiting on 2 players');
  await expect(ferrari.getByRole('region',{name:'Race Control',exact:true})).toHaveCount(0);
  await neutral(tv);
  await page.screenshot({path:captures+'/s21-09-develop-host.png',fullPage:true});

  // One live connection: an idle bench does not poll the campaign.
  const polls:string[]=[];const count=(r:{url():string})=>{if(new URL(r.url()).pathname.startsWith('/api/campaigns/'))polls.push(r.url());};
  ferrari.on('request',count);await ferrari.waitForTimeout(7000);ferrari.off('request',count);expect(polls).toEqual([]);
  // Fund commits that opportunity, so the team is done for this round.
  await option.getByRole('button',{name:/^Fund /}).click();
  await expect(bench(ferrari).getByRole('status').filter({hasText:'Done for this round'})).toBeVisible();
  await expect(bench(ferrari).getByRole('status').filter({hasText:/^Investment committed · \d+ credits paid once/})).toBeVisible();
  // The paddock board shows who is still developing.
  await expect(page.getByRole('article',{name:'Ferrari lobby status',exact:true}).locator('.team-status')).toHaveText(/^Done for this round · Locked/);
  await expect(page.getByRole('article',{name:'McLaren lobby status',exact:true}).locator('.team-status')).toHaveText(/^Developing · /);
  await expect(raceControl.getByRole('status')).toHaveText('Waiting on 1 player');await expect(startRound).toBeDisabled();

  await raceControl.getByRole('button',{name:'Start now · AI finishes development',exact:true}).click();
  await expect(startRound).toHaveCount(0);await expect(raceControl.getByRole('button',{name:'Start qualifying',exact:true})).toBeVisible();
  await expect(header(page).getByRole('heading',{name:'Between rounds',exact:true})).toHaveCount(0);await expect(header(page).getByText(/^Round 2 · /)).toBeVisible();
  await expect(bench(page)).toHaveCount(0);await expect(bench(ferrari)).toHaveCount(0,{timeout:15000});
  // The AI Bailout stays on record in the reference drawer.
  await page.getByRole('button',{name:'Reference',exact:true}).click();const decisions=page.getByRole('dialog',{name:'Reference',exact:true}).getByRole('list',{name:'Development decisions',exact:true});
  await expect(decisions.getByText('McLaren · Decision committed · AI finished',{exact:true})).toBeVisible();await expect(decisions.getByText('Ferrari · Decision committed',{exact:true})).toBeVisible();
 }finally{await screen.close();await guestContext.close();}
});
