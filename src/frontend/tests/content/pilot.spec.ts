import {test,expect} from '@playwright/test';
import {mkdirSync} from 'node:fs';
import {captures} from '../../playwright.runtime';
import {neutral} from '../pit-wall/neutral';
import {hostCampaign,mode,noSideScroll,prepareOnWorkbench,raceControl,reference,workbench} from '../pit-wall/flow';

test('host creates and resumes a reviewed content pilot, prepares both cars and starts the same first weekend',async({page})=>{
 mkdirSync(captures,{recursive:true});await page.setViewportSize({width:360,height:800});
 const {campaign}=await hostCampaign(page,{email:'campaign-'+Date.now()+'@example.test',content:'release-2026-pilot-v1'});
 await page.getByRole('button',{name:'Reference',exact:true}).click();
 await expect(reference(page).getByRole('region',{name:'Settings',exact:true})).toContainText('Reviewed 2026 pilot · Season-opening roster · Provisional game tuning');
 const calendar=reference(page).getByRole('region',{name:'Calendar',exact:true});
 await expect(calendar.getByRole('article')).toHaveCount(2);await expect(calendar.getByRole('article').first()).toContainText('Autodromo Nazionale Monza');await expect(calendar.getByRole('article').last()).toContainText('Circuit de Monaco');
 for(const image of await calendar.locator('img').all())await expect.poll(()=>image.evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth>0)).toBeTruthy();
 await noSideScroll(page,360);await page.screenshot({path:captures+'/s16-01-calendar-360.png',fullPage:true});
 await reference(page).getByRole('button',{name:'Close reference',exact:true}).click();

 await raceControl(page).getByRole('button',{name:'Begin event preparation',exact:true}).click();await expect(workbench(page)).toBeVisible();
 await page.reload();await expect(workbench(page)).toBeVisible();
 await prepareOnWorkbench(page);
 await noSideScroll(page,360);await page.screenshot({path:captures+'/s16-01-prepared-360.png',fullPage:true});
 const display=await page.context().newPage();await display.setViewportSize({width:1920,height:1080});await display.goto(campaign+'/tv');
 await expect(mode(display)).toBeVisible();await neutral(display);await display.screenshot({path:captures+'/s16-01-preparation-public-1920.png'});await display.close();

 await raceControl(page).getByRole('button',{name:'Start qualifying',exact:true}).click();
 await expect(mode(page)).toHaveText('Live');await page.reload();await expect(mode(page)).toHaveText('Live');
});
