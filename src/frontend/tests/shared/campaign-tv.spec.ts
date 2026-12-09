import {test,expect} from '@playwright/test';
import {captures} from '../../playwright.runtime';

test('campaign TV is a public spectator screen with live status and follows preparation into qualifying',async({page,browser})=>{
 await page.goto('/login?returnTo=%2Fcampaigns%2Fnew');await page.getByLabel('Your name',{exact:true}).fill('TV host');await page.getByLabel('Email',{exact:true}).fill('tv-'+Date.now()+'@example.test');await page.getByLabel('Password',{exact:true}).fill('Local-test-password-123');await page.getByRole('button',{name:'Create account',exact:true}).click();
 await page.getByLabel('Campaign name',{exact:true}).fill('Friday night TV');await page.getByRole('button',{name:'Create campaign',exact:true}).click();await page.getByRole('button',{name:'Claim McLaren',exact:true}).click();
 const campaign=page.url(),tvLink=page.getByRole('navigation',{name:'Campaign navigation'}).getByRole('link',{name:'TV display ↗',exact:true});await expect(tvLink).toHaveAttribute('target','_blank');
 const url=(await tvLink.getAttribute('href'))!;const context=await browser.newContext({baseURL:new URL(page.url()).origin,viewport:{width:1920,height:1080}});const tv=await context.newPage();
 const apiRequests:{url:string;method:string}[]=[];tv.on('request',request=>{if(request.url().includes('/api/'))apiRequests.push({url:request.url(),method:request.method()});});
 try{
  await tv.goto(url);await expect(tv.getByRole('heading',{level:1,name:'Autodromo Nazionale Monza',exact:true})).toBeVisible();await expect(tv.locator('.eyebrow')).toContainText('Friday night TV');await expect(tv.getByLabel('Connection status',{exact:true})).toHaveText('Connected');
  const mclaren=tv.getByRole('article',{name:'McLaren status',exact:true});await expect(mclaren).toContainText('TV host');await expect(mclaren).toContainText('Lando Norris');await expect(mclaren.getByRole('img',{name:'Connected',exact:true})).toBeVisible();
  await expect(tv.getByRole('img',{name:'Autodromo Nazionale Monza circuit',exact:true})).toBeVisible();await expect(tv.getByRole('button',{name:'Events and results',exact:true})).toBeVisible();await expect(tv.getByRole('button',{name:/Claim|Start qualifying|Run Practice|Lock/})).toHaveCount(0);await expect(tv.locator('[aria-current="step"]')).toHaveCount(0);
  await expect(tv.getByRole('region',{name:'Season calendar',exact:true})).not.toBeVisible();await expect(tv.getByRole('link',{name:'Campaign overview',exact:true})).not.toBeVisible();
  await tv.getByRole('button',{name:'Events and results',exact:true}).click();const history=tv.getByRole('dialog',{name:'Events and results',exact:true});await expect(history).toBeVisible();await expect(history).toContainText('Upcoming');await expect(history.getByRole('region',{name:'Championship standings',exact:true})).toBeVisible();await history.getByRole('button',{name:'Close events and results',exact:true}).click();await expect(history).not.toBeVisible();
  await tv.screenshot({path:captures+'/campaign-tv-1920.png',fullPage:true});
  const lastTeam=await tv.getByRole('article',{name:'Cadillac status',exact:true}).boundingBox();expect(lastTeam!.y+lastTeam!.height).toBeLessThanOrEqual(1080);
  const campaignId=new URL(campaign).pathname.split('/')[2];const display=await(await page.request.get('/api/campaigns/'+campaignId+'/display')).json();const presence=await(await page.request.get('/api/lobbies/'+display.weekendId+'/presence')).json();expect(presence.players).toHaveLength(1);
  await page.getByRole('button',{name:'Begin event preparation',exact:true}).click();await expect(tv.locator('.stage-label')).toHaveText('Preparation',{timeout:15000});await expect(tv.locator('.event-stages [aria-current="step"]')).toHaveText('Preparation');
  await page.getByRole('button',{name:'Run Practice Session 1',exact:true}).click();await expect(mclaren).toContainText('Practice session 1 of 3');await page.getByRole('button',{name:'Complete weekend preparation',exact:true}).click();await expect(mclaren).toContainText('Preparation complete');
  await page.goto(campaign);await page.getByRole('button',{name:'Start qualifying',exact:true}).click();await expect(tv.locator('.stage-label')).toHaveText('Q1',{timeout:15000});await expect(tv.getByRole('region',{name:'Public event display',exact:true}).locator('.event-stages [aria-current="step"]')).toHaveText('Q1');await expect(tv.getByRole('link',{name:'Full qualifying display',exact:true})).toHaveCount(0);
  await tv.reload();await expect(tv.locator('.stage-label')).toHaveText('Q1');await expect(tv.getByRole('button',{name:'Events and results',exact:true})).toBeVisible();await expect(tv.getByRole('button',{name:/Claim|Start qualifying|Run Practice|Lock/})).toHaveCount(0);
  await tv.setViewportSize({width:360,height:800});expect(await tv.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);await tv.screenshot({path:captures+'/campaign-tv-360.png',fullPage:true});
  expect(apiRequests.every(request=>request.method==='GET')).toBeTruthy();expect(apiRequests.some(request=>/\/teams\/|\/controllers|\/membership|\/return/.test(request.url))).toBeFalsy();
 }finally{await context.close();}
});
