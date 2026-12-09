import {test,expect,type Browser,type Page} from '@playwright/test';
import {mkdirSync} from 'node:fs';
import {captures} from '../../playwright.runtime';
const feedOf=(page:Page)=>page.getByRole('log',{name:'Phase feed',exact:true}).getByRole('listitem');
const sample=(page:Page)=>page.evaluate(()=>({count:document.querySelectorAll('[aria-label="Phase feed"] li').length,at:Date.now()}));
async function joinAs(browser:Browser,origin:string,invitation:string,name:string,constructor:string){
 const context=await browser.newContext({baseURL:origin});const page=await context.newPage();await page.setViewportSize({width:1280,height:900});
 await page.goto(invitation);await page.getByLabel('Your name',{exact:true}).fill(name);await page.getByRole('button',{name:'Join as guest',exact:true}).click();
 await expect(page.getByRole('region',{name:'Event overview',exact:true})).toBeVisible();await page.getByRole('button',{name:'Claim '+constructor,exact:true}).click();
 return page;
}
// The TV is a neutral screen: nothing personal, nothing host-only and nothing it could act with.
async function neutral(tv:Page){
 await expect(tv.getByRole('button')).toHaveCount(0);
 await expect(tv.locator('.own-team')).toHaveCount(0);
 for(const name of ['Race Control','Campaign management','Your team','Your next step','Season credits','Campaign navigation','Your call'])await expect(tv.getByRole('region',{name,exact:true})).toHaveCount(0);
 await expect(tv.getByRole('navigation',{name:'Campaign navigation',exact:true})).toHaveCount(0);
 await expect(tv.getByRole('region',{name:/^Preparation workbench/})).toHaveCount(0);
 await expect(tv.getByText('Invite players',{exact:true})).toHaveCount(0);
}

test('TV view shows the shared Pit Wall beside a host and a player without the personal or host parts',async({page,browser,request})=>{
 mkdirSync(captures,{recursive:true});await page.setViewportSize({width:1280,height:900});
 const email='pit-tv-'+Date.now()+'@example.test',password='Local-test-password-123';
 await page.goto('/login?returnTo=%2Fcampaigns%2Fnew');await page.getByLabel('Your name',{exact:true}).fill('TV host');await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:'Create account',exact:true}).click();
 await page.getByLabel('Campaign name').fill('Pit Wall TV');await page.getByRole('button',{name:'Create campaign',exact:true}).click();await page.getByRole('button',{name:'Claim McLaren',exact:true}).click();
 const campaign=page.url(),origin=new URL(campaign).origin,campaignId=new URL(campaign).pathname.split('/')[2];
 const invite=page.getByRole('region',{name:'Race Control',exact:true}).locator('details.invite-players');if(await invite.getAttribute('open')===null)await invite.getByText('Invite players',{exact:true}).click();const invitation=(await invite.getByRole('link',{name:'Join link',exact:true}).getAttribute('href'))!;
 const ferrari=await joinAs(browser,origin,invitation,'Ferrari guest','Ferrari');
 const screen=await browser.newContext({baseURL:origin,viewport:{width:1920,height:1080}});const tv=await screen.newPage();
 const writes:string[]=[];tv.on('request',call=>{if(call.url().includes('/api/')&&call.method()!=='GET')writes.push(call.method()+' '+call.url());});
 try{
  await page.goto(campaign);const management=page.getByRole('region',{name:'Campaign management',exact:true});
  await management.getByRole('button',{name:'Approve Ferrari',exact:true}).click();await management.getByRole('button',{name:'Begin event preparation',exact:true}).click();
  const weekend=await page.evaluate(id=>localStorage.getItem('campaign-weekend:'+id),campaignId);

  // The campaign TV route is the Pit Wall's TV view; the old race display redirects to it.
  await tv.goto('/race/display/'+weekend);await expect(tv).toHaveURL(campaign+'/tv');
  const header=(device:Page)=>device.getByRole('region',{name:'Circuit header',exact:true});
  const mode=(device:Page)=>header(device).getByRole('status',{name:'Mode',exact:true});
  const current=(device:Page)=>header(device).getByRole('list',{name:'Weekend tracker',exact:true}).locator('[aria-current="step"]');
  const headline=(device:Page)=>device.getByRole('region',{name:'Awaiting decisions',exact:true}).getByRole('status');
  await expect(mode(tv)).toHaveText('Paddock');await expect(header(tv).getByRole('heading',{name:'Autodromo Nazionale Monza',exact:true})).toBeVisible();await expect(current(tv)).toHaveText('Prep');
  for(const device of [page,ferrari,tv])await expect(headline(device)).toHaveText('Waiting on McLaren and Ferrari');
  const board=tv.getByRole('region',{name:'Event overview',exact:true});await expect(board.getByRole('heading',{name:'Paddock board',exact:true})).toBeVisible();await expect(board.getByRole('article')).toHaveCount(11);
  await expect(board.getByRole('article',{name:'McLaren lobby status',exact:true})).toContainText('TV host');
  await expect(tv.getByRole('region',{name:"Constructors' standings",exact:true})).toBeVisible();
  await expect(page.locator('.own-team').first()).toBeVisible();
  await neutral(tv);
  await tv.screenshot({path:captures+'/s21-10-tv-paddock-1920.png',fullPage:true});

  await page.getByRole('region',{name:'Preparation workbench · McLaren',exact:true}).getByRole('button',{name:'Complete weekend preparation',exact:true}).click();
  await expect(headline(tv)).toHaveText('Waiting on Ferrari');
  await ferrari.goto(campaign);await ferrari.getByRole('region',{name:'Preparation workbench · Ferrari',exact:true}).getByRole('button',{name:'Complete weekend preparation',exact:true}).click();
  await expect(headline(tv)).toHaveText('All teams locked');

  await page.getByRole('region',{name:'Race Control',exact:true}).getByRole('button',{name:'Start qualifying',exact:true}).click();
  for(const device of [page,ferrari,tv]){await expect(mode(device)).toHaveText('Live');await expect(current(device)).toHaveText('Q1');await expect(headline(device)).toHaveText('Waiting on McLaren and Ferrari');}
  await neutral(tv);

  // The host has AI finish both teams' calls, which resolves Q1 into a shared timeline.
  let startedAt=0;
  for(const device of [page,tv])await device.route('**/api/lobbies/*/phase-timeline',async route=>{const response=await route.fetch();const body=await response.json();startedAt||=Date.now();body.serverTimeUtc=new Date(Date.parse(body.serverTimeUtc)+Date.now()-startedAt).toISOString();await route.fulfill({response,json:body});});
  const config=await(await request.get('/api/auth/config')).json();const login=await request.post(config.emulatorUrl+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+config.apiKey,{data:{email,password,returnSecureToken:true}});const headers={Authorization:'Bearer '+(await login.json()).idToken};
  const open=await(await request.get('/api/lobbies/'+weekend+'/qualifying')).json();expect((await request.post('/api/lobbies/'+weekend+'/qualifying/finish',{headers,data:{commandId:crypto.randomUUID(),phase:1,windowRevision:open.windowRevision}})).ok()).toBeTruthy();
  await expect.poll(async()=>(await request.get('/api/lobbies/'+weekend+'/phase-timeline')).status()).toBe(200);
  const position=await(await request.get('/api/lobbies/'+weekend+'/phase-timeline')).json();
  for(const device of [page,tv])await expect(device.getByRole('region',{name:'Q1 playback',exact:true})).toBeVisible();
  await expect(feedOf(tv).first()).toHaveText(position.timeline.events[0].text);
  const [a,b]=await Promise.all([sample(page),sample(tv)]);expect(Math.abs(a.count-b.count)).toBeLessThanOrEqual(1);
  await neutral(tv);
  await tv.screenshot({path:captures+'/s21-10-tv-live-1920.png',fullPage:true});

  await tv.reload();await expect(mode(tv)).toHaveText(/Live|Result/);await neutral(tv);
  await tv.setViewportSize({width:360,height:800});expect(await tv.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  expect(writes).toEqual([]);
 }finally{for(const device of [page,tv])await device.unrouteAll({behavior:'ignoreErrors'});await screen.close();await ferrari.context().close();}
});
