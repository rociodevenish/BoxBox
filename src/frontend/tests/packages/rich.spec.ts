import {test,expect} from '@playwright/test';
import {captures} from '../../playwright.runtime';
import {noSideScroll,workbench} from '../pit-wall/flow';
import {commitAcrossLostAcknowledgement,raceWithPackage,startRoundAndReview,toPackageDevelopment} from './package-flow';

test('a real short campaign exposes compromised output honestly and retains free qualifying selection',async({page,request})=>{
 test.setTimeout(180000);
 const run=await toPackageDevelopment(page,request,'s15-03');const {own}=run;
 await expect(own.getByRole('heading',{name:'Cooling / reliability package',exact:true})).toBeVisible();
 await own.getByRole('button',{name:'Compare Downforce package as free draft',exact:true}).click();
 await expect(own.getByText(/Saved draft revision 1: Downforce package/)).toBeVisible();
 await expect(own.getByText('106 credits available',{exact:true})).toBeVisible();
 await noSideScroll(page,360);await own.screenshot({path:captures+'/s15-03-development-draft-360.png'});
 await commitAcrossLostAcknowledgement(page,own,'Commit Race Package · 18 credits');
 await expect(own.getByText('88 credits available',{exact:true})).toBeVisible();
 await expect(own.getByText(/Investment committed · 18 credits paid once/)).toBeVisible();
 await page.reload();
 await expect(own.getByText('88 credits available',{exact:true})).toBeVisible();
 await expect(own.getByText('Project pending preparation close. No gain has been applied yet.',{exact:true})).toBeVisible();

 await startRoundAndReview(page,own);
 await expect(own.getByRole('heading',{name:/Completed Race Package/})).toBeVisible();await expect(own).toContainText('Compromised outcome');await expect(own).toContainText('Usable compromised package');
 await own.getByText('Full current and target attributes',{exact:true}).click();
 await expect(own.getByText(/Top Speed: current 82/)).toBeVisible();
 await noSideScroll(page,360);
 await own.screenshot({path:captures+'/s15-03-outcome-'+(process.env['F1_DEVELOPMENT_DELAY_FIXTURE']==='1'?'delay':'normal')+'-360.png'});
 await page.setViewportSize({width:1920,height:1080});await page.screenshot({path:captures+'/s15-03-readiness-1920.png'});await noSideScroll(page,1920);
 await page.setViewportSize({width:360,height:800});

 const library=workbench(page).getByRole('region',{name:'Race Package',exact:true});
 await expect(library).toContainText('Reliability -2');await expect(library).toContainText('High-Speed Aero +3');await expect(library).toContainText('Downforce package');await expect(library).toContainText('Neutral baseline');
 await library.getByRole('button',{name:'Select Downforce package v1',exact:true}).click();
 await expect(library.getByRole('button',{name:'Select Downforce package v1',exact:true})).toHaveAttribute('aria-pressed','true');
 await page.reload();await expect(library.getByRole('button',{name:'Select Downforce package v1',exact:true})).toHaveAttribute('aria-pressed','true');
 await library.screenshot({path:captures+'/s15-03-completed-library-360.png'});
 await raceWithPackage(page,request,run,'Downforce package','s15-03');
});
