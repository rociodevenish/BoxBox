import {test,expect,type Browser,type Page} from '@playwright/test';
import {mkdirSync} from 'node:fs';
import {apiPort,captures} from '../../playwright.runtime';

async function joinAs(browser:Browser,origin:string,invitation:string,name:string,constructor:string){
 const context=await browser.newContext({baseURL:origin});const page=await context.newPage();
 await page.goto(invitation);await page.getByLabel('Your name',{exact:true}).fill(name);await page.getByRole('button',{name:'Join as guest',exact:true}).click();
 await expect(page.getByRole('region',{name:'Event overview',exact:true})).toBeVisible();await page.getByRole('button',{name:'Claim '+constructor,exact:true}).click();
 return page;
}
async function prepare(page:Page,campaign:string,constructor:string,practise:boolean){
 await page.goto(campaign);const workbench=page.getByRole('region',{name:'Preparation workbench · '+constructor,exact:true});
 if(practise){await workbench.getByRole('button',{name:'Run Practice Session 1',exact:true}).click();await expect(workbench.getByRole('article',{name:'Practice Session 1 feedback',exact:true})).toBeVisible();return;}
 await workbench.getByRole('button',{name:'Complete weekend preparation',exact:true}).click();await expect(workbench.getByRole('region',{name:'Preparation summary',exact:true})).toBeVisible();
}

test('Awaiting decisions and the paddock board follow several players live',async({page,browser,request})=>{
 mkdirSync(captures,{recursive:true});await page.setViewportSize({width:1280,height:900});
 await page.goto('/login?returnTo=%2Fcampaigns%2Fnew');await page.getByLabel('Your name',{exact:true}).fill('Awaiting host');await page.getByLabel('Email',{exact:true}).fill('awaiting-'+Date.now()+'@example.test');await page.getByLabel('Password',{exact:true}).fill('Local-test-password-123');await page.getByRole('button',{name:'Create account',exact:true}).click();
 await page.getByLabel('Campaign name').fill('Awaiting weekend');await page.getByRole('button',{name:'Create campaign',exact:true}).click();await page.getByRole('button',{name:'Claim McLaren',exact:true}).click();const campaign=page.url();
 await page.getByText('Invite players',{exact:true}).click();const invitation=(await page.getByRole('link',{name:'Join link',exact:true}).getAttribute('href'))!;const origin=new URL(campaign).origin;
 const ferrari=await joinAs(browser,origin,invitation,'Ferrari guest','Ferrari');const williams=await joinAs(browser,origin,invitation,'Williams guest','Williams');
 try{
  await page.goto(campaign);const management=page.getByRole('region',{name:'Race Control',exact:true});
  await expect(page.getByRole('article',{name:'Audi lobby status',exact:true}).locator('.team-status')).toHaveText('AI · Ready');
  await management.getByRole('button',{name:'Approve Ferrari',exact:true}).click();await management.getByRole('button',{name:'Approve Williams',exact:true}).click();await management.getByRole('button',{name:'Begin event preparation',exact:true}).click();

  const awaiting=page.getByRole('region',{name:'Awaiting decisions',exact:true}),headline=awaiting.getByRole('status');
  const row=(name:string)=>awaiting.getByRole('listitem',{name:name+' decision status',exact:true});
  await expect(headline).toHaveText('Waiting on McLaren, Ferrari and Williams');
  await expect(awaiting.getByRole('listitem')).toHaveCount(3);
  await expect(page.locator('.stage-main > *').first()).toHaveAttribute('aria-label','Awaiting decisions');
  await expect(row('Ferrari')).toContainText('Setup');await expect(row('Ferrari')).toContainText('Deciding');

  const board=page.getByRole('region',{name:'Event overview',exact:true});await expect(board.getByRole('heading',{name:'Paddock board',exact:true})).toBeVisible();
  const teams=board.getByRole('article');await expect(teams).toHaveCount(11);
  await expect(teams.nth(0)).toHaveAccessibleName('McLaren lobby status');await expect(teams.nth(1)).toHaveAccessibleName('Ferrari lobby status');await expect(teams.nth(2)).toHaveAccessibleName('Williams lobby status');
  for(let index=3;index<11;index++)await expect(teams.nth(index).locator('.team-status')).toHaveText('AI · Ready');

  await prepare(page,campaign,'McLaren',false);
  await expect(headline).toHaveText('Waiting on Ferrari and Williams');await expect(row('McLaren')).toContainText('Locked');
  await expect(board.getByRole('article',{name:'McLaren lobby status',exact:true}).locator('.team-status')).toHaveText('Final ready · Locked');

  expect((await request.post('http://127.0.0.1:'+apiPort+'/__test/clock',{data:{seconds:180}})).ok()).toBeTruthy();
  await expect(row('Ferrari')).toContainText('Idle',{timeout:15000});await expect(row('Williams')).toContainText('Idle');
  await expect(board.getByRole('article',{name:'Ferrari lobby status',exact:true}).locator('.team-status')).toHaveText('Setup · Idle · 3 min');
  await expect(awaiting.locator('[aria-live="polite"]')).toHaveText(/Ferrari is Idle/);
  await page.screenshot({path:captures+'/s21-03-awaiting-idle.png',fullPage:true});

  await prepare(ferrari,campaign,'Ferrari',true);
  await expect(row('Ferrari')).toContainText('Practice 1');await expect(row('Ferrari')).toContainText('Deciding');await expect(row('Williams')).toContainText('Idle');
  await expect(ferrari.getByRole('region',{name:'Awaiting decisions',exact:true}).getByRole('status')).toHaveText('Waiting on Ferrari and Williams');
  await prepare(ferrari,campaign,'Ferrari',false);
  await expect(headline).toHaveText('Waiting on Williams');await expect(awaiting.locator('[aria-live="polite"]')).toHaveText('Ferrari is Locked.');
  await prepare(williams,campaign,'Williams',false);
  await expect(headline).toHaveText('All teams locked');await expect(williams.getByRole('region',{name:'Awaiting decisions',exact:true}).getByRole('status')).toHaveText('All teams locked');

  await page.getByRole('region',{name:'Race Control',exact:true}).getByRole('button',{name:'Start qualifying',exact:true}).click();
  await expect(headline).toHaveText('Waiting on McLaren, Ferrari and Williams');await expect(row('Williams')).toContainText('Q1');await expect(row('Williams')).toContainText('Deciding');
  await expect(board.getByRole('article',{name:'Audi lobby status',exact:true}).locator('.team-status')).toHaveText('AI · Ready');
  await page.setViewportSize({width:360,height:800});expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.screenshot({path:captures+'/s21-03-awaiting-q1-360.png',fullPage:true});
 }finally{await ferrari.context().close();await williams.context().close();}
});
