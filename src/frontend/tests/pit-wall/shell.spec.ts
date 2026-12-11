import {test,expect,type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {apiPort,captures} from '../../playwright.runtime';
const weekendSteps=['Prep','Q1','Q2','Q3','Tyres','Grid','Race','Result'];
// Done steps and steps to come carry a spoken state; the current step carries its detail instead.
const tracker=(current:string|RegExp,index:number)=>weekendSteps.map((step,i)=>i<index?step+', done':i>index?step+', to come':current);
async function phone(page:Page,name:string){
 await page.setViewportSize({width:360,height:800});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
 const header=page.getByRole('region',{name:'Circuit header',exact:true});
 await expect(header.getByRole('list',{name:'Weekend tracker',exact:true}).getByRole('listitem').filter({visible:true})).toHaveCount(1);
 const small=await page.locator('.circuit-header, .pit-wall-stage').locator('button:visible, a:visible').evaluateAll(targets=>targets.filter(target=>!target.closest('p')&&target.getBoundingClientRect().height<44).map(target=>target.textContent?.trim()));
 expect(small).toEqual([]);
 await page.screenshot({path:captures+'/s21-01-pit-wall-'+name+'-360.png',fullPage:true});
 await page.setViewportSize({width:1280,height:900});
}
test('Pit Wall header and mode follow the weekend on one live connection',async({page,request})=>{
 mkdirSync(captures,{recursive:true});await page.setViewportSize({width:1280,height:900});
 const email='pit-wall-'+Date.now()+'@example.test',password='Local-test-password-123';
 await page.goto('/login?returnTo=%2Fcampaigns%2Fnew');await page.getByLabel('Your name').fill('Pit host');await page.getByLabel('Email').fill(email);await page.getByLabel('Password').fill(password);await page.getByRole('button',{name:'Create account',exact:true}).click();
 await page.getByLabel('Campaign name').fill('Pit Wall weekend');await page.getByRole('button',{name:'Create campaign',exact:true}).click();
 await page.getByRole('button',{name:'Claim McLaren',exact:true}).click();await page.getByRole('button',{name:'Begin event preparation',exact:true}).click();
 const campaign=page.url(),header=page.getByRole('region',{name:'Circuit header',exact:true}),mode=header.getByRole('status',{name:'Mode',exact:true}),now=header.getByLabel('Now',{exact:true}),steps=header.getByRole('list',{name:'Weekend tracker',exact:true}).getByRole('listitem'),traits=header.getByRole('list',{name:'Circuit traits',exact:true}).getByRole('listitem');
 await expect(mode).toHaveText('Paddock');
 await expect(header.getByText('Round 1 · Italy',{exact:true})).toBeVisible();
 await expect(header.getByRole('heading',{name:'Autodromo Nazionale Monza',exact:true})).toBeVisible();await expect(header.getByText('Autodromo Nazionale Monza')).toHaveCount(1);
 await expect.poll(()=>header.locator('img').evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth>0)).toBeTruthy();
 await expect(traits).toHaveCount(3);
 await expect(now).toHaveText(/^6 laps · (Dry|Rain|Wet track)$/);
 await expect(steps).toHaveText(tracker('Prep',0));await expect(steps.nth(0)).toHaveAttribute('aria-current','step');
 await expect(page.locator('.pit-wall-stage .stage-main')).toBeVisible();await expect(page.locator('.pit-wall-stage .stage-side')).toBeVisible();
 await phone(page,'prep');
 await page.getByRole('button',{name:'Complete weekend preparation',exact:true}).click();await expect(page.getByRole('region',{name:'Preparation summary',exact:true})).toBeVisible();await expect(page).toHaveURL(campaign);
 const sockets:string[]=[];page.on('websocket',socket=>{if(socket.url().includes('/hubs/race'))sockets.push(socket.url());});
 await page.goto(campaign);await page.getByRole('button',{name:'Start qualifying',exact:true}).click();
 await expect(mode).toHaveText('Live');await expect(steps).toHaveText(tracker('Q1',1));await expect(steps.nth(1)).toHaveAttribute('aria-current','step');await expect(now).toHaveText(/^Qualifying · (Dry|Rain|Wet track)$/);
 await expect(traits).toHaveCount(3);await phone(page,'qualifying');
 const weekend=await page.evaluate(id=>localStorage.getItem('campaign-weekend:'+id),new URL(campaign).pathname.split('/')[2]);
 const config=await(await request.get('/api/auth/config')).json();const login=await request.post(config.emulatorUrl+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+config.apiKey,{data:{email,password,returnSecureToken:true}});expect(login.ok()).toBeTruthy();const headers={Authorization:'Bearer '+(await login.json()).idToken};
 let raceSeen=false;
 for(let i=0;i<40;i++){
  expect((await request.post('http://127.0.0.1:'+apiPort+'/__test/clock',{data:{seconds:3600}})).ok()).toBeTruthy();
  const race=await request.get('/api/sessions/'+weekend);
  if(race.ok()){
   const state=await race.json();if(state.lifecycle==='finished')break;
   if(!raceSeen){raceSeen=true;await expect(mode).toHaveText('Live');await expect(steps).toHaveText(tracker(/^Race \d+\/6$/,6));await expect(now).toHaveText(/^Lap \d+ of 6 · (Dry|Rain|Wet track)$/);await phone(page,'race');}
   const action=state.lifecycle==='phase-result'?'continue':'race/finish';
   const result=await request.post('/api/lobbies/'+weekend+'/'+action,{headers,data:{commandId:randomUUID(),phase:state.phase,windowRevision:state.windowRevision}});expect(result.ok(),await result.text()).toBeTruthy();
  }else{
   await request.post('/api/lobbies/'+weekend+'/pause',{headers,data:{}});await request.post('/api/lobbies/'+weekend+'/resume',{headers,data:{}});
   const q=await(await request.get('/api/lobbies/'+weekend+'/qualifying')).json();
   if(q.lifecycle==='awaiting-decisions'&&!q.paused){const result=await request.post('/api/lobbies/'+weekend+'/qualifying/finish',{headers,data:{commandId:randomUUID(),phase:Number(q.session.substring(1)),windowRevision:q.windowRevision}});expect(result.ok(),await result.text()).toBeTruthy();}
   else if(q.lifecycle==='grid-ready'){const result=await request.post('/api/lobbies/'+weekend+'/qualifying/lights-out',{headers,data:{}});expect(result.ok(),await result.text()).toBeTruthy();}
   else if(q.lifecycle==='session-result'){const result=await request.post('/api/lobbies/'+weekend+'/qualifying/continue',{headers,data:{commandId:randomUUID(),phase:Number(q.session.substring(1)),windowRevision:q.windowRevision}});expect(result.ok(),await result.text()).toBeTruthy();}
  }
  if(i===39)throw new Error('Weekend did not finish');
 }
 expect(raceSeen).toBeTruthy();
 await expect(mode).toHaveText('Result');await expect(steps).toHaveText(tracker('Result',7));await expect(now).toHaveText('6 laps complete');
 await expect(header.getByRole('heading',{name:'Autodromo Nazionale Monza',exact:true})).toBeVisible();
 await expect(page.getByRole('region',{name:'Race Control',exact:true}).getByRole('button',{name:'Close round',exact:true})).toBeEnabled({timeout:120000});
 await phone(page,'result');
 expect(sockets).toHaveLength(1);
});
