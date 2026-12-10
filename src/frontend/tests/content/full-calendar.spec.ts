import {test,expect} from '@playwright/test';
import {mkdirSync} from 'node:fs';
import {captures} from '../../playwright.runtime';
import {hostCampaign,mode,noSideScroll,prepareOnWorkbench,raceControl,reference,workbench} from '../pit-wall/flow';

test('full verified calendar preserves event identity and order, handles an image gap and starts its frozen first weekend',async({page})=>{
 test.setTimeout(150000);mkdirSync(captures,{recursive:true});await page.setViewportSize({width:360,height:800});
 await hostCampaign(page,{host:'Full season host',email:'full-calendar-'+Date.now()+'@example.test',content:'release-2026-full-circuits-v1'});
 const open=async()=>{await page.getByRole('button',{name:'Reference',exact:true}).click();return reference(page).getByRole('region',{name:'Calendar',exact:true});};
 let calendar=await open();
 await expect(calendar.getByRole('article')).toHaveCount(23);await expect(calendar.getByRole('article').first()).toContainText('Albert Park Grand Prix Circuit');await expect(calendar.getByRole('article').last()).toContainText('Yas Marina Circuit');
 const sepang=calendar.getByRole('article',{name:'Event 16: Bahrain Grand Prix in Malaysia',exact:true});await expect(sepang).toContainText('Sepang International Circuit');
 for(const image of await calendar.locator('img').all())await expect.poll(()=>image.evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth>0)).toBeTruthy();
 await noSideScroll(page,360);await page.screenshot({path:captures+'/s16-02-calendar-360.png'});await sepang.screenshot({path:captures+'/s16-02-sepang-360.png'});
 await page.setViewportSize({width:1920,height:1080});await page.screenshot({path:captures+'/s16-02-calendar-1920.png'});await page.setViewportSize({width:360,height:800});

 // A missing circuit image hides itself; the event keeps its name and place.
 await page.route(/\/tracks\/sepang.*\.webp/,route=>route.abort());await page.reload();calendar=await open();await expect(calendar.getByRole('article')).toHaveCount(23);
 await expect(sepang).toContainText('Sepang International Circuit');await expect(sepang.locator('img')).toBeHidden();
 await sepang.screenshot({path:captures+'/s16-02-image-gap-360.png'});await noSideScroll(page,360);
 await page.unroute(/\/tracks\/sepang.*\.webp/);await page.reload();calendar=await open();await expect(sepang.locator('img')).toBeVisible();
 await reference(page).getByRole('button',{name:'Close reference',exact:true}).click();

 await raceControl(page).getByRole('button',{name:'Begin event preparation',exact:true}).click();await expect(workbench(page)).toBeVisible({timeout:45000});
 await expect(page.getByRole('region',{name:'Circuit header',exact:true}).getByRole('heading',{name:'Albert Park Grand Prix Circuit',exact:true})).toBeVisible();
 await page.reload();await prepareOnWorkbench(page);
 await noSideScroll(page,360);await page.screenshot({path:captures+'/s16-02-prepared-360.png'});
 await raceControl(page).getByRole('button',{name:'Start qualifying',exact:true}).click();
 await expect(mode(page)).toHaveText('Live',{timeout:45000});await page.reload();await expect(mode(page)).toHaveText('Live');
});
