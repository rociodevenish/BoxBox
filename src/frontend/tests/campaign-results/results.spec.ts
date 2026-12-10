import {test,expect} from '@playwright/test';
import {mkdirSync} from 'node:fs';
import {captures} from '../../playwright.runtime';
import {finishWeekend,hostCampaign,mode,noSideScroll,prepareOnWorkbench,raceControl,reference,weekendOf} from '../pit-wall/flow';

test('finished first weekend has durable explained standings and report',async({page,request})=>{
 mkdirSync(captures,{recursive:true});await page.setViewportSize({width:360,height:800});
 const email='campaign-result-'+Date.now()+'@example.test';
 await hostCampaign(page,{email});
 await raceControl(page).getByRole('button',{name:'Begin event preparation',exact:true}).click();
 await prepareOnWorkbench(page);
 await raceControl(page).getByRole('button',{name:'Start qualifying',exact:true}).click();await expect(mode(page)).toHaveText('Live');
 await finishWeekend(request,email,await weekendOf(page));

 await page.reload();await page.getByRole('button',{name:'Reference',exact:true}).click();
 const drawer=reference(page),standings=drawer.getByRole('region',{name:'Standings',exact:true});
 await expect(standings.getByText(/^Game points by raw position: /)).toBeVisible();
 await expect(standings.getByRole('heading',{name:'Event report · Autodromo Nazionale Monza',exact:true})).toBeVisible();
 await expect(standings.getByRole('list',{name:"Drivers' Championship",exact:true})).toContainText('Lando Norris');
 const credits=drawer.getByRole('region',{name:'Credits',exact:true});
 await credits.getByRole('button',{name:'View credit history for McLaren',exact:true}).click();
 const history=credits.getByRole('region',{name:'Your private credit history',exact:true});
 await expect(history.getByText('106 credits available',{exact:true})).toBeVisible();
 await expect(history.getByText('Starting credit · +100 credits · Balance 100',{exact:true})).toBeVisible();
 await expect(history.getByText('Event income · Autodromo Nazionale Monza · +6 credits · Balance 106',{exact:true})).toBeVisible();
 await noSideScroll(page,360);
 await page.screenshot({path:captures+'/s14-01-income-history-360.png',fullPage:true});
 await history.screenshot({path:captures+'/s14-01-income-detail-360.png'});
 await history.getByRole('button',{name:'Hide private credit history',exact:true}).click();await expect(history).toHaveCount(0);
 await noSideScroll(page,360);await page.screenshot({path:captures+'/s11-02-standings-360.png',fullPage:true});

 await page.reload();await page.getByRole('button',{name:'Reference',exact:true}).click();
 await expect(standings.getByRole('heading',{name:'Event report · Autodromo Nazionale Monza',exact:true})).toBeVisible();
 await credits.getByRole('button',{name:'View credit history for McLaren',exact:true}).click();await expect(history.getByText('106 credits available',{exact:true})).toBeVisible();
 await history.getByRole('button',{name:'Hide private credit history',exact:true}).click();
 await page.setViewportSize({width:1920,height:1080});await page.screenshot({path:captures+'/s11-02-standings-1920.png',fullPage:true});await noSideScroll(page,1920);
});
