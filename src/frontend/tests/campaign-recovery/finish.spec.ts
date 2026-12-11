import {test,expect,type Page} from '@playwright/test';
import {mkdirSync} from 'node:fs';
import {captures} from '../../playwright.runtime';
import {bench,finishWeekend,hostCampaign,mode,noSideScroll,prepareOnWorkbench,raceControl,reference,signIn,weekendOf,workbench} from '../pit-wall/flow';

test('returning host finishes two events and preserves final champions and history',async({page:initialPage,request,browser})=>{
 let page=initialPage;
 mkdirSync(captures,{recursive:true});await page.setViewportSize({width:360,height:800});
 const email='campaign-result-'+Date.now()+'@example.test';
 const {campaign}=await hostCampaign(page,{email});
 await raceControl(page).getByRole('button',{name:'Begin event preparation',exact:true}).click();await page.reload();
 await prepareOnWorkbench(page);
 await raceControl(page).getByRole('button',{name:'Start qualifying',exact:true}).click();await expect(mode(page)).toHaveText('Live');
 const weekend=await weekendOf(page);
 await finishWeekend(request,email,weekend);

 await page.reload();
 await expect(page.getByRole('region',{name:'Classification',exact:true}).getByRole('heading',{name:/^Winner · /})).toBeVisible({timeout:120000});
 await page.getByRole('button',{name:'Reference',exact:true}).click();
 const standings=reference(page).getByRole('region',{name:'Standings',exact:true});
 await expect(standings.getByRole('list',{name:"Drivers' Championship",exact:true})).toContainText('Lando Norris');
 await expect(standings.getByRole('heading',{name:'Event report · Autodromo Nazionale Monza',exact:true})).toBeVisible();await expect(standings.getByText('Championship 0 →',{exact:false}).first()).toBeVisible();
 await reference(page).getByRole('button',{name:'Close reference',exact:true}).click();

 await raceControl(page).getByRole('button',{name:'Close round',exact:true}).click();
 await expect(page.getByRole('region',{name:'Next circuit',exact:true}).getByRole('heading',{name:'Circuit de Monaco',exact:true})).toBeVisible();
 await bench(page).getByRole('button',{name:/^Skip · keep \d+ credits$/}).click();
 const startRound=raceControl(page).getByRole('button',{name:'Start Round 2',exact:true});await expect(startRound).toBeEnabled();await startRound.click();
 const setup=workbench(page).getByRole('region',{name:'Weekend Setup',exact:true});
 await expect(page.getByRole('region',{name:'Circuit header',exact:true}).getByRole('heading',{name:'Circuit de Monaco',exact:true})).toBeVisible();
 await setup.getByLabel('Aero: Downforce',{exact:true}).check();await expect(setup.getByRole('status',{name:'Setup save state',exact:true})).toHaveText('Saved');

 // A fresh browser signs back in and finds the saved next-event preparation.
 const returning=await browser.newContext({viewport:{width:360,height:800}});page=await returning.newPage();
 await signIn(page,email,campaign);
 await expect(workbench(page).getByRole('region',{name:'Weekend Setup',exact:true}).getByLabel('Aero: Downforce',{exact:true})).toBeChecked();
 await prepareOnWorkbench(page);
 await noSideScroll(page,360);await page.screenshot({path:captures+'/s11-03-returning-next-preparation-360.png',fullPage:true});
 await raceControl(page).getByRole('button',{name:'Start qualifying',exact:true}).click();await expect(mode(page)).toHaveText('Live');
 await expect(page.getByRole('region',{name:'Circuit header',exact:true}).getByText(/^Round 2 · /)).toBeVisible();
 const secondWeekend=await weekendOf(page);expect(secondWeekend).not.toBe(weekend);
 await finishWeekend(request,email,secondWeekend);
 await page.goto(campaign);

 const assertCompleted=async(target:Page)=>{
  await expect(target.getByRole('heading',{name:'Season complete',exact:true})).toBeVisible();
  const champions=target.getByRole('region',{name:'Season champions',exact:true});
  await expect(champions.getByRole('heading',{level:2,name:/^Constructors' champion · [A-Za-z]/})).toBeVisible();
  await expect(champions.getByText(/^Primary championship · \d+ points$/)).toBeVisible();
  await expect(champions.getByRole('heading',{level:3,name:/^Drivers' champion · [A-Za-z]/})).toBeVisible();
  await expect(champions.getByText(/^Secondary championship · \d+ points$/)).toBeVisible();
  await expect(target.getByRole('region',{name:'Race Control',exact:true})).toHaveCount(0);
  await expect(target.getByRole('button',{name:/Start |Close round|Begin event preparation|Lights out/})).toHaveCount(0);
  await expect(target.getByRole('button',{name:'Refresh campaign',exact:true})).toHaveCount(0);
  await target.getByRole('button',{name:'Reference',exact:true}).click();
  await expect(reference(target).getByRole('heading',{name:/^Event report · /})).toHaveCount(2);
  await expect(reference(target).getByRole('region',{name:'Calendar',exact:true}).getByRole('link',{name:'Report',exact:true})).toHaveCount(2);
 };
 await assertCompleted(page);
 const preserved=await page.locator('section[id^="report-"]').allTextContents();
 const championText=await page.getByRole('region',{name:'Season champions'}).innerText();
 await page.reload();await assertCompleted(page);
 expect(await page.locator('section[id^="report-"]').allTextContents()).toEqual(preserved);
 expect(await page.getByRole('region',{name:'Season champions'}).innerText()).toBe(championText);
 for(const width of [360,1920]){
  await page.setViewportSize({width,height:width===360?800:1080});await page.reload();
  await noSideScroll(page,width);
  // The Pit Wall keeps the circuit header and Race Control above the result, so the champion headline, not the whole panel, opens in view.
  await expect(page.getByRole('region',{name:'Season champions'}).getByRole('heading',{level:2})).toBeInViewport();
  await page.screenshot({path:captures+'/s11-05-top-viewport-'+width+'.png'});
  await assertCompleted(page);await page.screenshot({path:captures+'/s11-05-season-history-'+width+'.png',fullPage:true});
  await page.route('**/{portraits,tracks}/**',route=>route.abort());
  await page.reload();await assertCompleted(page);
  for(const image of await page.locator('img').all())await expect(image).toBeHidden();
  await expect(reference(page).getByRole('region',{name:'Calendar',exact:true})).toContainText('Autodromo Nazionale Monza');
  await page.screenshot({path:captures+'/s11-05-missing-images-'+width+'.png'});
  await page.unroute('**/{portraits,tracks}/**');
 }
 await returning.close();
});
