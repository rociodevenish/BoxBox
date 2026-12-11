import {test,expect} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {apiPort} from '../../playwright.runtime';

test('Each team chooses its starting tyres in the Pit Wall dock and the lock is final',async({page,request})=>{
 test.setTimeout(600000);await page.setViewportSize({width:1280,height:900});
 const email='pit-tyres-'+Date.now()+'@example.test',password='Local-test-password-123';
 await page.goto('/login?returnTo=%2Fcampaigns%2Fnew');await page.getByLabel('Your name',{exact:true}).fill('Tyre host');await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:'Create account',exact:true}).click();
 await page.getByLabel('Campaign name').fill('Pit Wall tyres');await page.getByRole('button',{name:'Create campaign',exact:true}).click();await page.getByRole('button',{name:'Claim McLaren',exact:true}).click();
 const raceControl=page.getByRole('region',{name:'Race Control',exact:true});
 await raceControl.getByRole('button',{name:'Begin event preparation',exact:true}).click();
 await raceControl.getByRole('button',{name:'Start now · AI finishes preparation',exact:true}).click();
 await expect(page.getByRole('region',{name:'Circuit header',exact:true}).getByRole('status',{name:'Mode',exact:true})).toHaveText('Live');
 const weekend=(await page.evaluate(()=>localStorage.getItem('campaign-weekend:'+location.pathname.split('/')[2])))!;
 const config=await(await request.get('/api/auth/config')).json();const login=await request.post(config.emulatorUrl+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+config.apiKey,{data:{email,password,returnSecureToken:true}});const headers={Authorization:'Bearer '+(await login.json()).idToken};
 const tick=async()=>expect((await request.post('http://127.0.0.1:'+apiPort+'/__test/clock',{data:{seconds:3600}})).ok()).toBeTruthy();
 const read=async()=>await(await request.get('/api/lobbies/'+weekend+'/qualifying')).json();

 // AI finishes each session. The window is read before any tick so the clock does not settle starting tyres first.
 let q=await read();
 for(let i=0;q.lifecycle!=='starting-tyres';i++){
  if(i===30)throw new Error('Starting tyres never opened');
  const phase=Number(q.session.substring(1));
  if(q.lifecycle==='awaiting-decisions'&&!q.paused)expect((await request.post('/api/lobbies/'+weekend+'/qualifying/finish',{headers,data:{commandId:randomUUID(),phase,windowRevision:q.windowRevision}})).ok()).toBeTruthy();
  else if(q.lifecycle==='session-result')expect((await request.post('/api/lobbies/'+weekend+'/qualifying/continue',{headers,data:{commandId:randomUUID(),phase,windowRevision:q.windowRevision}})).ok()).toBeTruthy();
  else await tick();
  q=await read();
 }

 const dock=page.getByRole('region',{name:'Your call',exact:true}),tyre=/ Starting tyre: /;
 await expect(dock.getByRole('radio',{name:tyre}).first()).toBeVisible({timeout:120000});
 await expect(page.getByRole('link',{name:/^Choose starting tyres/})).toHaveCount(0);
 const cars=dock.getByRole('listitem').filter({has:page.getByRole('radio',{name:tyre})});await expect(cars).toHaveCount(2);
 for(const car of await cars.all())await car.getByRole('radio',{name:/ Starting tyre: Wet$/}).check();
 await dock.getByRole('button',{name:'Lock calls',exact:true}).click();
 // The only human team has locked, so the window settles without a tick and the grid is set.
 await expect.poll(async()=>(await read()).lifecycle).toBe('grid-ready');
 await expect(page.getByRole('region',{name:'Grid',exact:true}).getByRole('heading',{name:/^Pole · /})).toBeVisible({timeout:120000});
 await expect(dock).toHaveCount(0);
});
