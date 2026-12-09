import {test,expect} from '@playwright/test';
import {apiPort,captures} from '../../playwright.runtime';

test('the final campaign event replaces all progression controls with final results',async({page,request})=>{
 const email='final-results-'+Date.now()+'@example.test',password='Local-test-password-123';
 await page.goto('/login?returnTo=%2Fcampaigns%2Fnew');await page.getByLabel('Your name',{exact:true}).fill('Final host');await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:'Create account',exact:true}).click();await expect(page.getByRole('button',{name:'Create campaign',exact:true})).toBeVisible();
 const config=await(await request.get('/api/auth/config')).json();const login=await request.post(config.emulatorUrl+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+config.apiKey,{data:{email,password,returnSecureToken:true}});expect(login.ok()).toBeTruthy();const headers={Authorization:'Bearer '+(await login.json()).idToken};
 const post=async(path:string,data:object={})=>{const response=await request.post(path,{headers,data});expect(response.ok(),await response.text()).toBeTruthy();return response.json();};
 const joined=await post('/api/campaigns',{commandId:crypto.randomUUID(),name:'Final host',campaignName:'Final results test',mode:'Competitive',calendar:'short',personnelMode:'preset',seed:123,laps:6});
 const id=joined.campaign.campaignId,device=joined.weekend.membership.deviceId,campaign='/campaigns/'+id;
 const snapshot=async()=>{const response=await request.get('/api/campaigns/'+id+'?deviceId='+device,{headers});expect(response.ok(),await response.text()).toBeTruthy();return response.json();};
 const finish=async(session:string)=>{
  for(let step=0;step<30;step++){
   await post('http://127.0.0.1:'+apiPort+'/__test/clock',{seconds:3600});const race=await request.get('/api/sessions/'+session);
   if(race.ok()){const state=await race.json();if(state.lifecycle==='finished')return;await post('/api/lobbies/'+session+'/'+(state.lifecycle==='phase-result'?'continue':'race/finish'),{commandId:crypto.randomUUID(),phase:state.phase,windowRevision:state.windowRevision});}
   else{await post('/api/lobbies/'+session+'/pause');await post('/api/lobbies/'+session+'/resume');const qualifying=await(await request.get('/api/lobbies/'+session+'/qualifying')).json();if(qualifying.lifecycle==='awaiting-decisions'&&!qualifying.paused)await post('/api/lobbies/'+session+'/qualifying/finish',{commandId:crypto.randomUUID(),phase:Number(qualifying.session.substring(1)),windowRevision:qualifying.windowRevision});else if(qualifying.lifecycle==='grid-ready')await post('/api/lobbies/'+session+'/qualifying/lights-out');else if(qualifying.lifecycle==='session-result')await post('/api/lobbies/'+session+'/qualifying/continue',{commandId:crypto.randomUUID(),phase:Number(qualifying.session.substring(1)),windowRevision:qualifying.windowRevision});}
  }throw new Error('Weekend did not finish');
 };
 await post('/api/lobbies/'+joined.campaign.weekendId+'/claims',{teamId:'team-01',deviceId:device});await post('/api/campaigns/'+id+'/prepare');await post('/api/campaigns/'+id+'/absent/prepare',{teamId:'team-01',nextEvent:false});await post('/api/campaigns/'+id+'/start',{commandId:crypto.randomUUID()});await finish(joined.campaign.weekendId);
 let state=await snapshot();expect(state.lifecycle).toBe('event-result-committed');await page.goto(campaign);await expect(page.getByRole('region',{name:'Race Control',exact:true}).getByRole('button',{name:'Close round',exact:true})).toBeEnabled();await expect(page.getByText('1 event remaining · Next: Circuit de Monaco',{exact:true})).toBeVisible();
 state=await post('/api/campaigns/'+id+'/next/prepare');if(state.development?.status==='open')state=await post('/api/campaigns/'+id+'/development/close',{commandId:crypto.randomUUID(),opportunityId:state.development.opportunityId,revision:state.development.revision,applyMissingSave:true});
 await post('/api/campaigns/'+id+'/absent/prepare',{teamId:'team-01',nextEvent:true});state=await post('/api/campaigns/'+id+'/next/start',{commandId:crypto.randomUUID()});await finish(state.weekendId);state=await snapshot();expect(state.lifecycle).toBe('season-complete');expect(state.results).toHaveLength(2);
 await page.goto(campaign);
 const completed=async()=>{
  await expect(page.getByRole('heading',{name:'Season complete',exact:true})).toBeVisible();await expect(page.getByRole('region',{name:'Season champions',exact:true})).toBeVisible();await expect(page.getByRole('heading',{name:'Championship standings',exact:true})).toBeVisible();await expect(page.getByRole('heading',{name:'Event report',exact:true})).toHaveCount(2);
  for(const name of ['Campaign management','Your team','Your next step','Event overview','Season credits'])await expect(page.getByRole('region',{name,exact:true})).toHaveCount(0);
  await expect(page.getByRole('link',{name:'Player and team settings',exact:true})).toHaveCount(0);await expect(page.getByRole('button',{name:'Refresh campaign',exact:true})).toHaveCount(0);await expect(page.getByRole('button')).toHaveCount(1);await expect(page.getByRole('button',{name:'User menu',exact:true})).toBeVisible();await expect(page.locator('#campaign-calendar .event-stages')).toHaveCount(0);
 };
 await completed();const reports=await page.locator('section[id^="report-"]').allTextContents();await page.reload();await completed();expect(await page.locator('section[id^="report-"]').allTextContents()).toEqual(reports);
 for(const width of [360,1920]){await page.setViewportSize({width,height:1080});expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);await page.screenshot({path:captures+'/campaign-final-results-'+width+'.png',fullPage:true});}
});
