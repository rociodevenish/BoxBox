import {test,expect,type Page} from '@playwright/test';
import {apiPort} from '../../playwright.runtime';
const feedOf=(page:Page)=>page.getByRole('log',{name:'Phase feed',exact:true}).getByRole('listitem');
const sample=(page:Page)=>page.evaluate(()=>({count:document.querySelectorAll('[aria-label="Phase feed"] li').length,at:Date.now()}));
test('Qualifying playback stays in step across devices and a reconnect catches up at once',async({page,browser,request})=>{
 await page.setViewportSize({width:1280,height:900});
 const email='pit-timeline-'+Date.now()+'@example.test',password='Local-test-password-123';
 await page.goto('/login?returnTo=%2Fcampaigns%2Fnew');await page.getByLabel('Your name').fill('Pit host');await page.getByLabel('Email').fill(email);await page.getByLabel('Password').fill(password);await page.getByRole('button',{name:'Create account',exact:true}).click();
 await page.getByLabel('Campaign name').fill('Pit Wall timeline');await page.getByRole('button',{name:'Create campaign',exact:true}).click();
 await page.getByRole('button',{name:'Claim McLaren',exact:true}).click();await page.getByRole('button',{name:'Begin event preparation',exact:true}).click();
 const campaign=page.url();
 await page.getByRole('button',{name:'Complete weekend preparation',exact:true}).click();await expect(page.getByRole('region',{name:'Preparation summary',exact:true})).toBeVisible();await expect(page).toHaveURL(campaign);
 await page.getByRole('region',{name:'Race Control',exact:true}).getByRole('button',{name:'Start qualifying',exact:true}).click();
 const mode=page.getByRole('region',{name:'Circuit header',exact:true}).getByRole('status',{name:'Mode',exact:true});await expect(mode).toHaveText('Live');
 const weekend=await page.evaluate(id=>localStorage.getItem('campaign-weekend:'+id),new URL(campaign).pathname.split('/')[2]);
 const other=await browser.newContext({reducedMotion:'reduce'});const second=await other.newPage();await second.setViewportSize({width:1280,height:900});
 await second.goto('/login?returnTo='+encodeURIComponent(new URL(campaign).pathname));await second.getByLabel('Email').fill(email);await second.getByLabel('Password').fill(password);await second.getByRole('button',{name:'Sign in',exact:true}).click();await expect(second.getByRole('button',{name:'User menu',exact:true})).toBeVisible();await second.goto(campaign);
 await expect(second.getByRole('region',{name:'Circuit header',exact:true}).getByRole('status',{name:'Mode',exact:true})).toHaveText('Live');
 await expect(page.getByRole('log',{name:'Phase feed',exact:true})).toHaveCount(0);
 const config=await(await request.get('/api/auth/config')).json();const login=await request.post(config.emulatorUrl+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+config.apiKey,{data:{email,password,returnSecureToken:true}});const headers={Authorization:'Bearer '+(await login.json()).idToken};
 // Expiring the window lets temporary AI lock the open team, which resolves Q1.
 expect((await request.post('http://127.0.0.1:'+apiPort+'/__test/clock',{data:{seconds:3600}})).ok()).toBeTruthy();
 // The fixture clock is frozen; give both devices one server clock that runs in real time from the first calibration.
 let startedAt=0;
 for(const device of [page,second])await device.route('**/api/lobbies/*/phase-timeline',async route=>{const response=await route.fetch();const body=await response.json();startedAt||=Date.now();body.serverTimeUtc=new Date(Date.parse(body.serverTimeUtc)+Date.now()-startedAt).toISOString();await route.fulfill({response,json:body});});
 await request.post('/api/lobbies/'+weekend+'/pause',{headers,data:{}});await request.post('/api/lobbies/'+weekend+'/resume',{headers,data:{}});
 await expect.poll(async()=>(await request.get('/api/lobbies/'+weekend+'/phase-timeline')).status()).toBe(200);
 const position=await(await request.get('/api/lobbies/'+weekend+'/phase-timeline')).json();
 expect(position.timeline.phase).toBe('Q1');expect(position.timeline.events.length).toBeGreaterThan(22);
 for(const device of [page,second])await expect(device.getByRole('region',{name:'Q1 playback',exact:true})).toBeVisible();
 await expect(feedOf(page).first()).toHaveText(position.timeline.events[0].text);await expect(feedOf(second).first()).toHaveText(position.timeline.events[0].text);
 for(let i=0;i<3;i++){
  const [a,b]=await Promise.all([sample(page),sample(second)]);
  expect(Math.abs(a.at-b.at)).toBeLessThan(250);expect(Math.abs(a.count-b.count)).toBeLessThanOrEqual(1);expect(a.count).toBeLessThan(position.timeline.events.length);
  await page.waitForTimeout(1100);
 }
 const shown=position.timeline.events[(await sample(page)).count-1].atMs;
 const spotlight=position.timeline.events.find((event:{atMs:number;spotlight?:boolean})=>event.spotlight&&event.atMs>shown+1500);
 if(spotlight){for(const device of [page,second])await expect(device.getByRole('status',{name:'Spotlight',exact:true})).toHaveText(spotlight.text,{timeout:position.timeline.durationMs});}
 expect(await second.locator('.pulse').evaluate(pulse=>getComputedStyle(pulse).animationName)).toBe('none');
 expect(await page.locator('.pulse').evaluate(pulse=>getComputedStyle(pulse).animationName)).not.toBe('none');
 const before=(await sample(page)).count;
 await second.reload();
 await expect.poll(async()=>(await sample(second)).count,{timeout:15000}).toBeGreaterThan(0);
 expect((await sample(second)).count).toBeGreaterThanOrEqual(before);
 const [a,b]=await Promise.all([sample(page),sample(second)]);expect(Math.abs(a.count-b.count)).toBeLessThanOrEqual(1);
 for(const device of [page,second]){await expect(device.getByText('Q1 playback complete',{exact:true})).toBeVisible({timeout:position.timeline.durationMs});await expect(feedOf(device)).toHaveCount(position.timeline.events.length);}
 expect(await feedOf(second).allTextContents()).toEqual(position.timeline.events.map((event:{text:string})=>event.text));
 await other.close();
});
