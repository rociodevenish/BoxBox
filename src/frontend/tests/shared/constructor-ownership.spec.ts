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
 await expect(page.locator('#campaign-calendar .event-stages [aria-current="step"]')).toHaveCount(0);await expect(page.locator('#campaign-calendar .event-stages')).not.toContainText('Not started');
 await expect(page.locator('#campaign-calendar article[aria-current="true"]')).toHaveCount(1);
 await expect(page.locator('#campaign-calendar .calendar-strip article>span')).toHaveText(['Italy','Monaco']);
 for(const width of [360,1920]){await page.setViewportSize({width,height:900});
  const bounds=await Promise.all([page.locator('header'),page.getByRole('navigation',{name:'Campaign navigation'}),page.locator('#campaign-calendar'),page.getByRole('region',{name:'Your team',exact:true}),page.getByRole('region',{name:'Season credits',exact:true})].map(element=>element.boundingBox()));
  for(let index=1;index<bounds.length;index++)expect(bounds[index]!.y).toBeGreaterThanOrEqual(bounds[index-1]!.y+bounds[index-1]!.height);
  // The Status card sits in the stage side column: beside the main column when wide, after it on a phone.
  const side=(await overview.boundingBox())!,main=bounds[bounds.length-1]!;
  if(width===360)expect(side.y).toBeGreaterThanOrEqual(main.y+main.height);else{expect(side.x).toBeGreaterThanOrEqual(main.x+main.width);expect(side.y).toBeGreaterThanOrEqual(bounds[1]!.y+bounds[1]!.height);}
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  const row=overview.getByRole('article',{name:'Ferrari lobby status',exact:true});
  const team=await row.getByRole('heading',{name:'Ferrari',exact:true}).boundingBox(),assigned=await row.locator('.team-player').boundingBox(),stage=await row.locator('.team-stage').boundingBox(),roster=await row.locator('.team-roster').boundingBox();
  expect(assigned!.y).toBeGreaterThanOrEqual(team!.y+team!.height);expect(stage!.x).toBeGreaterThan(team!.x);expect(roster!.x).toBeGreaterThan(stage!.x);
  if(width===1920)expect((await row.boundingBox())!.height).toBeLessThanOrEqual(80);

 }
 const management=page.getByRole('region',{name:'Campaign management',exact:true});
 await expect(management.getByRole('button',{name:'Begin event preparation',exact:true})).toBeVisible();
 const player=page.getByRole('region',{name:'Your team',exact:true});await expect(page.getByRole('region',{name:'Your next step',exact:true})).toContainText('Waiting for the host to begin event preparation.');
 await expect(player.getByRole('article')).toHaveCount(0);await expect(player.getByRole('heading',{name:'McLaren',exact:true})).toBeVisible();
 await player.getByRole('button',{name:'Revoke McLaren selection',exact:true}).click();await expect(overview.getByRole('button',{name:'Claim McLaren',exact:true})).toBeEnabled();
 await overview.getByRole('button',{name:'Claim McLaren',exact:true}).click();await expect(player.getByRole('article')).toHaveCount(0);
 const next=management.getByRole('region',{name:'Campaign next step',exact:true});await expect(next.getByRole('button',{name:'Begin event preparation',exact:true})).toBeVisible();
 await expect(page.getByRole('img',{name:'Autodromo Nazionale Monza circuit',exact:true})).toBeVisible();await expect(next.getByRole('link',{name:'Player and team settings',exact:true})).toHaveCount(0);
 await expect(page.getByRole('navigation',{name:'Campaign navigation'}).getByRole('link',{name:'Player and team settings',exact:true})).toBeVisible();
 for(const width of [360,1920]){await page.setViewportSize({width,height:width===360?800:1080});expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  const revoke=await player.getByRole('button',{name:'Revoke McLaren selection',exact:true}).boundingBox(),heading=await player.getByRole('heading',{name:'McLaren',exact:true}).boundingBox();expect(revoke!.x).toBeGreaterThan(heading!.x+heading!.width);expect(revoke!.y).toBeLessThanOrEqual(heading!.y);
  await player.screenshot({path:captures+'/selected-team-'+width+'.png'});await page.screenshot({path:captures+'/campaign-overview-'+width+'.png',fullPage:true});
 }
 await expect(player.getByRole('button',{name:'Begin event preparation',exact:true})).toHaveCount(0);
 await expect(management.getByRole('button',{name:/^Claim /})).toHaveCount(0);
 await page.getByRole('link',{name:'Player and team settings',exact:true}).click();await expect(page).toHaveURL(/\/shared\/manage\//);await expect(page.getByRole('heading',{name:'Campaign controls',exact:true})).toBeVisible();
 await page.reload();await expect(page).toHaveURL(/\/shared\/manage\//);await expect(page.getByRole('heading',{name:'Campaign controls',exact:true})).toBeVisible();await page.goto(campaign);
 await page.getByRole('link',{name:'Event overview',exact:true}).click();await page.getByText('Invite players',{exact:true}).click();
 const people=page.getByRole('region',{name:'Event overview',exact:true});await expect(people.getByRole('article',{name:'McLaren lobby status',exact:true}).getByRole('img',{name:'Connected',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:/^Claim /})).toHaveCount(0);
 const invitation=(await page.getByRole('link',{name:'Join link',exact:true}).getAttribute('href'))!;
 const samContext=await browser.newContext({baseURL:new URL(page.url()).origin,viewport:{width:360,height:800}});const sam=await samContext.newPage();
 const taylorContext=await browser.newContext({baseURL:new URL(page.url()).origin});const taylor=await taylorContext.newPage();
 try{
  await join(sam,invitation,'Sam guest');await expect(people.getByText('Sam guest',{exact:true})).toBeVisible();
  await expect(sam.getByRole('region',{name:'Event overview',exact:true})).toBeVisible();
  await expect(sam.getByRole('region',{name:'Your team',exact:true})).toBeVisible();await expect(sam.getByRole('region',{name:'Campaign management',exact:true})).toHaveCount(0);
  await expect(sam.getByRole('button',{name:'Begin event preparation',exact:true})).toHaveCount(0);await expect(sam.getByRole('link',{name:'Player and team settings',exact:true})).toHaveCount(0);
  await sam.getByRole('button',{name:'Claim Ferrari',exact:true}).click();
  await expect(sam.getByRole('region',{name:'Your team',exact:true}).getByRole('heading',{name:'Ferrari',exact:true})).toBeVisible();
  await expect(sam.getByRole('button',{name:'Revoke Ferrari selection',exact:true})).toBeVisible();
  await join(taylor,invitation,'Taylor guest');await expect(taylor.getByRole('region',{name:'Event overview',exact:true})).toBeVisible();
  const ferrari=taylor.getByRole('region',{name:'Event overview',exact:true}).getByRole('article',{name:'Ferrari lobby status',exact:true});await expect(ferrari).toContainText('Sam guest');await expect(ferrari.getByRole('button',{name:'Claim Ferrari',exact:true})).toHaveCount(0);
  await sam.close();await expect(people.getByRole('article',{name:'Ferrari lobby status',exact:true}).getByRole('img',{name:'Offline',exact:true})).toBeVisible();await expect(ferrari).toContainText('Sam guest');
  const returningSam=await samContext.newPage();await returningSam.goto(campaign);await returningSam.getByRole('button',{name:'Revoke Ferrari selection',exact:true}).click();
  await expect(ferrari).toContainText('Last used by Sam guest');await taylor.getByRole('button',{name:'Claim Ferrari',exact:true}).click();
  await expect(taylor.getByRole('region',{name:'Your team',exact:true}).getByRole('heading',{name:'Ferrari',exact:true})).toBeVisible();await expect(returningSam.getByRole('button',{name:'Revoke Ferrari selection',exact:true})).toHaveCount(0);
  await expect(taylor.getByRole('region',{name:'Your team',exact:true}).getByRole('article')).toHaveCount(0);
 }finally{await samContext.close();await taylorContext.close();}
});
