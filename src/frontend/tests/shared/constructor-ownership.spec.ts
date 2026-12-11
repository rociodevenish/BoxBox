import {test,expect,type Page} from '@playwright/test';
import {captures} from '../../playwright.runtime';

async function join(page:Page,invitation:string,name:string){
 await page.goto(invitation);await page.getByLabel('Your name',{exact:true}).fill(name);await page.getByRole('button',{name:'Join as guest',exact:true}).click();
 await expect(page.getByRole('region',{name:'Event overview',exact:true})).toBeVisible();
}

test('campaign lobby shows presence while protected guest claims can be relinquished and reclaimed',async({page,browser})=>{
 await page.goto('/login?returnTo=%2Fcampaigns%2Fnew');
 await page.getByLabel('Your name',{exact:true}).fill('Alex owner');await page.getByLabel('Email',{exact:true}).fill('ownership-'+Date.now()+'@example.test');await page.getByLabel('Password',{exact:true}).fill('Local-test-password-123');await page.getByRole('button',{name:'Create account',exact:true}).click();
 await page.getByLabel('Campaign name',{exact:true}).fill('Ownership test');await page.getByRole('button',{name:'Create campaign',exact:true}).click();
 const mclarenStatus=page.getByRole('region',{name:'Event overview',exact:true}).getByRole('article',{name:'McLaren lobby status',exact:true});
 await expect(mclarenStatus).toContainText('No Player Assigned');
 for(const width of [360,1920]){await page.setViewportSize({width,height:900});
  const claim=await mclarenStatus.getByRole('button',{name:'Claim McLaren',exact:true}).boundingBox(),roster=await mclarenStatus.locator('.team-roster').boundingBox();
  expect(claim!.x).toBeGreaterThanOrEqual(roster!.x+roster!.width);expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
 }
 await mclarenStatus.getByRole('button',{name:'Claim McLaren',exact:true}).click();const campaign=page.url();
 const overview=page.getByRole('region',{name:'Event overview',exact:true});
 await expect(overview.getByRole('article',{name:'McLaren lobby status',exact:true})).toContainText('Lando Norris');
 await expect(overview.getByRole('article',{name:'McLaren lobby status',exact:true})).toHaveClass(/own-team/);await expect(overview.getByRole('article',{name:'McLaren lobby status',exact:true}).locator('.team-player')).toContainText('Alex owner');
 await page.getByRole('button',{name:'Reference',exact:true}).click();
 await expect(page.locator('#campaign-calendar article[aria-current="true"]')).toHaveCount(1);
 await expect(page.locator('#campaign-calendar .calendar-strip article>span')).toHaveText(['Italy','Monaco']);
 await expect(page.getByRole('img',{name:'Autodromo Nazionale Monza circuit',exact:true})).toBeVisible();await page.getByRole('button',{name:'Close reference',exact:true}).click();
 for(const width of [360,1920]){await page.setViewportSize({width,height:900});
  // Live updates resize the stage, so all boxes come from one frame.
  const [header,main,side]=await page.evaluate(()=>['header','.stage-main','#event-overview'].map(selector=>{const box=document.querySelector(selector)!.getBoundingClientRect();return {x:box.x,y:box.y,width:box.width,height:box.height};}));
  expect(main.y).toBeGreaterThanOrEqual(header.y+header.height);
  // The Status card sits in the stage side column: beside the main column when wide, after it on a phone.
  if(width===360)expect(side.y).toBeGreaterThanOrEqual(main.y+main.height);else{expect(side.x).toBeGreaterThanOrEqual(main.x+main.width);expect(side.y).toBeGreaterThanOrEqual(header.y+header.height);}
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  const row=overview.getByRole('article',{name:'Ferrari lobby status',exact:true});
  const team=await row.getByRole('heading',{name:'Ferrari',exact:true}).boundingBox(),assigned=await row.locator('.team-player').boundingBox(),stage=await row.locator('.team-stage').boundingBox(),roster=await row.locator('.team-roster').boundingBox();
  expect(assigned!.y).toBeGreaterThanOrEqual(team!.y+team!.height);expect(stage!.x).toBeGreaterThan(team!.x);expect(roster!.x).toBeGreaterThan(stage!.x);
  // Wide rows keep team, stage and roster on one line: no cell wraps below another.
  if(width===1920){const tallest=await row.locator(':scope > *').evaluateAll(cells=>Math.max(...cells.map(cell=>cell.getBoundingClientRect().height)));expect((await row.boundingBox())!.height).toBeLessThanOrEqual(tallest+20);}

 }
 const management=page.getByRole('region',{name:'Race Control',exact:true});
 await expect(management.getByRole('button',{name:'Begin event preparation',exact:true})).toBeVisible();
 const player=overview.getByRole('article',{name:'McLaren lobby status',exact:true});await expect(player.getByRole('heading',{name:'McLaren',exact:true})).toBeVisible();
 await player.getByRole('button',{name:'Revoke McLaren selection',exact:true}).click();await expect(overview.getByRole('button',{name:'Claim McLaren',exact:true})).toBeEnabled();
 await overview.getByRole('button',{name:'Claim McLaren',exact:true}).click();await expect(player).toHaveClass(/own-team/);
 await expect(management.getByRole('button',{name:'Begin event preparation',exact:true})).toBeVisible();
 for(const width of [360,1920]){await page.setViewportSize({width,height:width===360?800:1080});expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  await expect(player.getByRole('button',{name:'Revoke McLaren selection',exact:true})).toBeVisible();
  await player.screenshot({path:captures+'/selected-team-'+width+'.png'});await page.screenshot({path:captures+'/campaign-overview-'+width+'.png',fullPage:true});
 }
 await expect(player.getByRole('button',{name:'Begin event preparation',exact:true})).toHaveCount(0);
 await expect(management.getByRole('button',{name:/^Claim /})).toHaveCount(0);
 const weekend=await page.evaluate(()=>localStorage.getItem('campaign-weekend:'+location.pathname.split('/')[2]));await page.goto('/shared/manage/'+weekend);await expect(page).toHaveURL(campaign.split('#')[0]);await expect(page.getByRole('region',{name:'Race Control',exact:true})).toBeVisible();await page.goto(campaign);
 await page.getByText('Invite players',{exact:true}).click();
 const people=page.getByRole('region',{name:'Event overview',exact:true});await expect(people.getByRole('article',{name:'McLaren lobby status',exact:true}).getByRole('img',{name:'Connected',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:/^Claim /})).toHaveCount(0);
 const invitation=(await page.getByRole('link',{name:'Join link',exact:true}).getAttribute('href'))!;
 const samContext=await browser.newContext({baseURL:new URL(page.url()).origin,viewport:{width:360,height:800}});const sam=await samContext.newPage();
 const taylorContext=await browser.newContext({baseURL:new URL(page.url()).origin});const taylor=await taylorContext.newPage();
 try{
  await join(sam,invitation,'Sam guest');await expect(people.getByText('Sam guest',{exact:true})).toBeVisible();
  await expect(sam.getByRole('region',{name:'Event overview',exact:true})).toBeVisible();
  await expect(sam.getByRole('button',{name:'Reference',exact:true})).toBeVisible();await expect(sam.getByRole('region',{name:'Race Control',exact:true})).toHaveCount(0);
  await expect(sam.getByRole('button',{name:'Begin event preparation',exact:true})).toHaveCount(0);await expect(sam.getByRole('link',{name:'Player and team settings',exact:true})).toHaveCount(0);
  await sam.getByRole('button',{name:'Claim Ferrari',exact:true}).click();
  await expect(sam.getByRole('article',{name:'Ferrari lobby status',exact:true})).toHaveClass(/own-team/);
  await expect(sam.getByRole('button',{name:'Revoke Ferrari selection',exact:true})).toBeVisible();
  await join(taylor,invitation,'Taylor guest');await expect(taylor.getByRole('region',{name:'Event overview',exact:true})).toBeVisible();
  const ferrari=taylor.getByRole('region',{name:'Event overview',exact:true}).getByRole('article',{name:'Ferrari lobby status',exact:true});await expect(ferrari).toContainText('Sam guest');await expect(ferrari.getByRole('button',{name:'Claim Ferrari',exact:true})).toHaveCount(0);
  await sam.close();await expect(people.getByRole('article',{name:'Ferrari lobby status',exact:true}).getByRole('img',{name:'Offline',exact:true})).toBeVisible();await expect(ferrari).toContainText('Sam guest');
  const returningSam=await samContext.newPage();await returningSam.goto(campaign);await returningSam.getByRole('button',{name:'Revoke Ferrari selection',exact:true}).click();
  await expect(ferrari).toContainText('Last used by Sam guest');
  const claimed=taylor.waitForResponse(response=>response.request().method()==='POST'&&new URL(response.url()).pathname.endsWith('/claims'),{timeout:10000});
  await taylor.getByRole('button',{name:'Claim Ferrari',exact:true}).click();const claim=await claimed;expect(claim.status(),await claim.text()).toBe(200);
  await expect(taylor.getByRole('article',{name:'Ferrari lobby status',exact:true})).toHaveClass(/own-team/);await expect(returningSam.getByRole('button',{name:'Revoke Ferrari selection',exact:true})).toHaveCount(0);
 }finally{await samContext.close();await taylorContext.close();}
});
