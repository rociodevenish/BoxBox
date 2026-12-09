import {test,expect} from '@playwright/test';
import {mkdirSync} from 'node:fs';
import {captures} from '../../playwright.runtime';
import {neutral} from './neutral';

test('The reference drawer holds calendar, standings, credits and settings, and every old route lands on the Pit Wall',async({page,browser})=>{
 mkdirSync(captures,{recursive:true});await page.setViewportSize({width:1280,height:900});
 const email='pit-reference-'+Date.now()+'@example.test',password='Local-test-password-123';
 await page.goto('/login?returnTo=%2Fcampaigns%2Fnew');await page.getByLabel('Your name',{exact:true}).fill('Reference host');await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:'Create account',exact:true}).click();
 await page.getByLabel('Campaign name').fill('Pit Wall reference');await page.getByRole('button',{name:'Create campaign',exact:true}).click();await page.getByRole('button',{name:'Claim McLaren',exact:true}).click();
 const campaign=page.url(),origin=new URL(campaign).origin,campaignId=new URL(campaign).pathname.split('/')[2];

 // The old hub sections are gone from the stage.
 for(const name of ['Season calendar','Your team','Your next step','Season credits','Development readiness'])await expect(page.getByRole('region',{name,exact:true})).toHaveCount(0);
 await expect(page.getByRole('navigation',{name:'Campaign navigation',exact:true})).toHaveCount(0);
 await expect(page.getByText('privacy ·',{exact:false})).toHaveCount(0);
 const paddock=page.getByRole('region',{name:'Event overview',exact:true});
 await expect(paddock.getByRole('article',{name:'McLaren lobby status',exact:true}).getByRole('button',{name:'Revoke McLaren selection',exact:true})).toBeEnabled();

 const drawer=page.getByRole('dialog',{name:'Reference',exact:true});await expect(drawer).toHaveCount(0);
 await page.getByRole('button',{name:'Reference',exact:true}).click();await expect(drawer).toBeVisible();
 const calendar=drawer.getByRole('region',{name:'Calendar',exact:true});
 await expect(calendar.getByRole('article')).toHaveCount(2);await expect(calendar.locator('article[aria-current="true"]')).toHaveCount(1);
 await expect(calendar.locator('.calendar-strip article>span')).toHaveText(['Italy','Monaco']);
 const standings=drawer.getByRole('region',{name:'Standings',exact:true});
 await expect(standings.getByRole('list',{name:"Constructors' Championship",exact:true})).toContainText('McLaren');
 await expect(standings.getByRole('list',{name:"Drivers' Championship",exact:true}).getByRole('listitem')).not.toHaveCount(0);
 const credits=drawer.getByRole('region',{name:'Credits',exact:true});
 await credits.getByRole('button',{name:'View credit history for McLaren',exact:true}).click();
 await expect(credits.getByRole('region',{name:'Your private credit history',exact:true})).toContainText('credits available');
 const settings=drawer.getByRole('region',{name:'Settings',exact:true});
 await expect(settings).toContainText('Privacy');await expect(settings).toContainText('Short calendar · Monza → Monaco');
 await expect(settings.getByRole('link',{name:'TV display',exact:false})).toHaveAttribute('href','/campaigns/'+campaignId+'/tv');
 await page.screenshot({path:captures+'/s21-11-reference.png'});
 await drawer.getByRole('button',{name:'Close reference',exact:true}).click();await expect(drawer).toHaveCount(0);

 // Old hub anchors open the drawer at that section.
 await page.goto(campaign+'#campaign-calendar');await expect(drawer).toBeVisible();await expect(calendar).toBeInViewport();
 await page.goto(campaign);

 await page.getByRole('region',{name:'Campaign management',exact:true}).getByRole('button',{name:'Begin event preparation',exact:true}).click();
 await expect.poll(()=>page.evaluate(id=>localStorage.getItem('campaign-weekend:'+id),campaignId)).toBeTruthy();
 const weekend=(await page.evaluate(id=>localStorage.getItem('campaign-weekend:'+id),campaignId))!;

 // Every old campaign route redirects to the Pit Wall; the shared-screen routes go to its TV view.
 for(const [route,to] of [['/preparation/'+weekend+'?team=team-01',campaign],['/preparation/'+weekend,campaign+'/tv'],['/qualifying/'+weekend+'?team=team-01',campaign],['/race/controller/'+weekend+'?team=team-01',campaign],['/race/display/'+weekend,campaign+'/tv'],['/shared/manage/'+weekend,campaign],['/campaigns/'+campaignId+'/tv',campaign+'/tv']]){
  await page.goto(route);await expect(page,route).toHaveURL(to);
 }
 const screen=await browser.newContext({baseURL:origin,viewport:{width:1920,height:1080}});const tv=await screen.newPage();
 try{await tv.goto(campaign+'/tv');await expect(tv.getByRole('region',{name:'Event overview',exact:true})).toBeVisible();await expect(tv.getByRole('dialog')).toHaveCount(0);await neutral(tv);}
 finally{await screen.close();}
});
