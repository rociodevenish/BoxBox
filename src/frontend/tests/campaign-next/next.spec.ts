import {test,expect} from '@playwright/test';
import {mkdirSync} from 'node:fs';
import {captures} from '../../playwright.runtime';
import {bench,finishWeekend,hostCampaign,mode,noSideScroll,prepareOnWorkbench,privateDevelopment,raceControl,reference,signIn,weekendOf,workbench} from '../pit-wall/flow';

test('returning host reviews history and prepares next circuit',async({page:initialPage,request,browser})=>{
 let page=initialPage;
 mkdirSync(captures,{recursive:true});await page.setViewportSize({width:360,height:800});
 const email='campaign-result-'+Date.now()+'@example.test';
 const {campaign}=await hostCampaign(page,{email});
 await raceControl(page).getByRole('button',{name:'Begin event preparation',exact:true}).click();
 await prepareOnWorkbench(page);
 await raceControl(page).getByRole('button',{name:'Start qualifying',exact:true}).click();await expect(mode(page)).toHaveText('Live');
 const weekend=await weekendOf(page);
 await finishWeekend(request,email,weekend);

 await page.reload();const closeRound=raceControl(page).getByRole('button',{name:'Close round',exact:true});await expect(closeRound).toBeEnabled({timeout:120000});
 await page.getByRole('button',{name:'Reference',exact:true}).click();
 const calendar=reference(page).getByRole('region',{name:'Calendar',exact:true});
 await expect(calendar.getByRole('article',{name:/^Event 1: /}).getByRole('link',{name:'Report',exact:true})).toHaveAttribute('href',/^#report-/);
 await expect(reference(page).getByRole('heading',{name:'Event report · Autodromo Nazionale Monza',exact:true})).toBeVisible();
 await expect(reference(page).getByText('Championship 0 →',{exact:false}).first()).toBeVisible();
 await noSideScroll(page,360);await page.screenshot({path:captures+'/s11-03-standings-360.png',fullPage:true});
 await page.setViewportSize({width:1920,height:1080});await page.screenshot({path:captures+'/s11-03-standings-1920.png',fullPage:true});await noSideScroll(page,1920);await page.setViewportSize({width:360,height:800});
 await reference(page).getByRole('button',{name:'Close reference',exact:true}).click();

 await closeRound.click();
 await expect(page.getByRole('region',{name:'Next circuit',exact:true}).getByRole('heading',{name:'Circuit de Monaco',exact:true})).toBeVisible();
 // The full private development view still offers Save as a reviewed draft before it is committed.
 const own=privateDevelopment(page);await own.getByRole('button',{name:'Choose Save as free draft',exact:true}).click();
 await own.getByRole('button',{name:'Commit Save · 0 credits',exact:true}).click();await expect(own.getByRole('status')).toContainText('Save committed · no credits spent');
 await expect(bench(page).getByRole('status').filter({hasText:'Done for this round'})).toBeVisible();
 await raceControl(page).getByRole('button',{name:'Start Round 2',exact:true}).click();
 const start=raceControl(page).getByRole('button',{name:'Start qualifying',exact:true});await expect(start).toBeDisabled();
 await expect(page.getByRole('region',{name:'Circuit header',exact:true}).getByRole('heading',{name:'Circuit de Monaco',exact:true})).toBeVisible();
 const setup=workbench(page).getByRole('region',{name:'Weekend Setup',exact:true});
 await setup.getByLabel('Aero: Downforce',{exact:true}).check();await expect(setup.getByRole('status',{name:'Setup save state',exact:true})).toHaveText('Saved');

 const returning=await browser.newContext({viewport:{width:360,height:800}});page=await returning.newPage();
 await signIn(page,email,campaign);
 await expect(workbench(page).getByRole('region',{name:'Weekend Setup',exact:true}).getByLabel('Aero: Downforce',{exact:true})).toBeChecked();
 await prepareOnWorkbench(page);
 await noSideScroll(page,360);await page.screenshot({path:captures+'/s11-03-returning-next-preparation-360.png',fullPage:true});
 await raceControl(page).getByRole('button',{name:'Start qualifying',exact:true}).click();await expect(mode(page)).toHaveText('Live');
 await page.reload();await expect(page.getByRole('region',{name:'Circuit header',exact:true}).getByText(/^Round 2 · /)).toBeVisible();
 expect(await weekendOf(page)).not.toBe(weekend);
 await returning.close();
});
