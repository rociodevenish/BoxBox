import {test,expect} from '@playwright/test';
import {mkdirSync} from 'node:fs';
import {captures} from '../../playwright.runtime';
import {bench,hostCampaign,noSideScroll,privateDevelopment,raceControl,reference,toDevelop,workbench} from '../pit-wall/flow';

test('one private development draft and commitment before practice',async({page,request})=>{
 mkdirSync(captures,{recursive:true});await page.setViewportSize({width:360,height:800});
 const email='campaign-result-'+Date.now()+'@example.test';
 await hostCampaign(page,{email});await toDevelop(page,request,email);

 await expect(page.getByRole('region',{name:'Next circuit',exact:true}).getByRole('heading',{name:'Circuit de Monaco',exact:true})).toBeVisible();
 await expect(workbench(page)).toHaveCount(0);
 const own=privateDevelopment(page);
 await expect(own.getByText('106 credits available',{exact:true})).toBeVisible();
 await own.getByRole('button',{name:'Compare Straight-line refinement as free draft',exact:true}).click();
 await expect(own.getByText(/Saved draft revision 1: Straight-line refinement/)).toBeVisible();
 await expect(own.getByText('106 credits available',{exact:true})).toBeVisible();
 await noSideScroll(page,360);
 await own.screenshot({path:captures+'/s14-02-development-draft-360.png'});
 await own.getByRole('button',{name:'Commit permanent refinement · 16 credits',exact:true}).click();
 await expect(own.getByText('90 credits available',{exact:true})).toBeVisible();
 await expect(own.getByText(/Investment committed · 16 credits paid once/)).toBeVisible();
 await expect(bench(page).getByRole('status').filter({hasText:'Done for this round'})).toBeVisible();
 await page.reload();
 await expect(own.getByText('90 credits available',{exact:true})).toBeVisible();
 await expect(own.getByText('Project pending preparation close. No gain has been applied yet.',{exact:true})).toBeVisible();

 await raceControl(page).getByRole('button',{name:'Start Round 2',exact:true}).click();
 await expect(workbench(page)).toBeVisible();
 await page.reload();await expect(own).toHaveCount(0);
 await page.getByRole('button',{name:'Reference',exact:true}).click();
 await reference(page).getByRole('button',{name:'Review private project summary for McLaren',exact:true}).click();
 await expect(reference(page)).toHaveCount(0);
 await expect(own.getByRole('heading',{name:/Completed refinement|Pending refinement/})).toBeVisible();
 if(process.env['F1_DEVELOPMENT_DELAY_FIXTURE']==='1')await expect(own.getByText('Delayed beyond the final preparation in this short season; no further payment or event is requested.',{exact:true})).toBeVisible();
 await own.getByText('Full current and target attributes',{exact:true}).click();
 await expect(own.getByText(/Top Speed: current 82/)).toBeVisible();
 await noSideScroll(page,360);
 await own.screenshot({path:captures+'/s14-03-outcome-'+(process.env['F1_DEVELOPMENT_DELAY_FIXTURE']==='1'?'delay':'normal')+'-360.png'});
 await page.setViewportSize({width:1920,height:1080});
 await page.screenshot({path:captures+'/s14-03-readiness-1920.png'});
 await noSideScroll(page,1920);
});
