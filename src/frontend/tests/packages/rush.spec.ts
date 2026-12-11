import {test,expect} from '@playwright/test';
import {captures} from '../../playwright.runtime';
import {noSideScroll,workbench} from '../pit-wall/flow';
import {commitAcrossLostAcknowledgement,raceWithPackage,startRoundAndReview,toPackageDevelopment} from './package-flow';

const capturePrefix=process.env['F1_PACKAGE_CAPTURE_PREFIX']??'s15-04';
test('Rush quotes higher intended-event availability, saves one total debit and recovers its outcome and free selection',async({page,request})=>{
 test.setTimeout(180000);
 const run=await toPackageDevelopment(page,request,capturePrefix);const {own}=run;
 await own.getByLabel('Development help presentation',{exact:true}).selectOption('Guided');
 await own.getByRole('button',{name:'Use suggestion as free draft',exact:true}).click();
 await expect(own).toContainText('Saved draft revision 1: Mechanical-grip package');await expect(own.getByText('106 credits available',{exact:true})).toBeVisible();
 await own.getByText('Compare Rush for Downforce package',{exact:true}).click();
 await expect(own).toContainText('standard 90%, Rush 96%');await expect(own).toContainText('not guaranteed');
 await own.getByRole('button',{name:'Compare Rush Downforce package as free draft',exact:true}).click();
 await expect(own.getByText(/Saved draft revision 2: Rush Downforce package/)).toBeVisible();
 await expect(own.getByText('106 credits available',{exact:true})).toBeVisible();
 await noSideScroll(page,360);await own.screenshot({path:captures+'/'+capturePrefix+'-development-draft-360.png'});
 await own.locator('.package-templates article').filter({hasText:'Downforce package'}).first().screenshot({path:captures+'/'+capturePrefix+'-rush-comparison-360.png'});
 await commitAcrossLostAcknowledgement(page,own,'Commit Rush package · 24 credits');
 await expect(own.getByText('82 credits available',{exact:true})).toBeVisible();
 await expect(own.getByText(/Investment committed · 24 credits paid once/)).toBeVisible();
 await page.reload();
 await expect(own.getByText('82 credits available',{exact:true})).toBeVisible();
 await expect(own.getByText('Project pending preparation close. No gain has been applied yet.',{exact:true})).toBeVisible();

 await startRoundAndReview(page,own);
 const outcome=own.getByRole('heading',{name:/Completed Race Package|Pending Race Package/});await expect(outcome).toBeVisible();
 const delayed=(await outcome.innerText()).includes('Pending');if(delayed)await expect(own).toContainText('no further payment is required');
 await own.getByText('Full current and target attributes',{exact:true}).click();
 await expect(own.getByText(/Top Speed: current 82/)).toBeVisible();
 await noSideScroll(page,360);
 await own.screenshot({path:captures+'/'+capturePrefix+'-outcome-'+(process.env['F1_DEVELOPMENT_DELAY_FIXTURE']==='1'?'delay':'normal')+'-360.png'});
 await page.setViewportSize({width:1920,height:1080});await page.screenshot({path:captures+'/'+capturePrefix+'-readiness-1920.png'});await noSideScroll(page,1920);
 await page.setViewportSize({width:360,height:800});

 const library=workbench(page).getByRole('region',{name:'Race Package',exact:true});
 if(delayed)await expect(library.getByRole('button',{name:'Select Downforce package v1',exact:true})).toHaveCount(0);else await expect(library).toContainText('Downforce package');
 const selected=delayed?'Neutral baseline':'Downforce package';await expect(library).toContainText('Neutral baseline');
 await library.getByRole('button',{name:'Select '+selected+' v1',exact:true}).click();
 await page.reload();await expect(library.getByRole('button',{name:'Select '+selected+' v1',exact:true})).toHaveAttribute('aria-pressed','true');
 await library.screenshot({path:captures+'/'+capturePrefix+'-completed-library-360.png'});
 await raceWithPackage(page,request,run,selected,capturePrefix);
});
