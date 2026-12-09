import {test,expect,type Page} from '@playwright/test';
import {mkdirSync} from 'node:fs';
import {apiPort,captures} from '../../playwright.runtime';

async function invitationFrom(raceControl:ReturnType<Page['getByRole']>){
 const invite=raceControl.locator('details.invite-players');if(await invite.getAttribute('open')===null)await invite.getByText('Invite players',{exact:true}).click();return (await raceControl.getByRole('link',{name:'Join link',exact:true}).getAttribute('href'))!;
}

test('A phone-width host runs Start qualifying from Race Control',async({page,browser,request})=>{
 mkdirSync(captures,{recursive:true});await page.setViewportSize({width:360,height:800});
 await page.goto('/login?returnTo=%2Fcampaigns%2Fnew');await page.getByLabel('Your name',{exact:true}).fill('Race Control host');await page.getByLabel('Email',{exact:true}).fill('race-control-'+Date.now()+'@example.test');await page.getByLabel('Password',{exact:true}).fill('Local-test-password-123');await page.getByRole('button',{name:'Create account',exact:true}).click();
 await page.getByLabel('Campaign name').fill('Race Control weekend');await page.getByRole('button',{name:'Create campaign',exact:true}).click();await page.getByRole('button',{name:'Claim McLaren',exact:true}).click();const campaign=page.url();
 const raceControl=page.getByRole('region',{name:'Race Control',exact:true}),more=raceControl.locator('details.more');
 await more.getByText('More',{exact:true}).click();const invitation=await invitationFrom(raceControl);await more.getByText('More',{exact:true}).click();
 const guestContext=await browser.newContext({baseURL:new URL(campaign).origin});const guest=await guestContext.newPage();
 try{
  await guest.goto(invitation);await guest.getByLabel('Your name',{exact:true}).fill('Ferrari guest');await guest.getByRole('button',{name:'Join as guest',exact:true}).click();
  await guest.getByRole('button',{name:'Claim Ferrari',exact:true}).click();
  const management=page.getByRole('region',{name:'Campaign management',exact:true});
  await management.getByRole('button',{name:'Approve Ferrari',exact:true}).click();await management.getByRole('button',{name:'Begin event preparation',exact:true}).click();

  const gate=raceControl.getByRole('button',{name:'Start qualifying',exact:true});
  await expect(gate).toBeDisabled();await expect(raceControl.getByRole('status')).toHaveText('Waiting on 2 players');
  await expect(raceControl.getByRole('button').filter({visible:true})).toHaveCount(1);await expect(more).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.screenshot({path:captures+'/s21-04-race-control-360.png'});

  await guest.goto(campaign);await expect(guest.getByRole('region',{name:'Preparation workbench · Ferrari',exact:true})).toBeVisible();
  await expect(guest.getByRole('region',{name:'Race Control',exact:true})).toHaveCount(0);
  const tv=await guestContext.newPage();await tv.goto(campaign+'/tv');await expect(tv.getByRole('heading').first()).toBeVisible();await expect(tv.getByRole('region',{name:'Race Control',exact:true})).toHaveCount(0);await tv.close();

  const workbench=page.getByRole('region',{name:'Preparation workbench · McLaren',exact:true});
  await workbench.getByRole('button',{name:'Complete weekend preparation',exact:true}).click();await expect(raceControl.getByRole('status')).toHaveText('Waiting on 1 player');await expect(gate).toBeDisabled();

  expect((await request.post('http://127.0.0.1:'+apiPort+'/__test/clock',{data:{seconds:180}})).ok()).toBeTruthy();
  await more.getByText('More',{exact:true}).click();
  await raceControl.getByRole('button',{name:'Nudge Ferrari',exact:true}).click({timeout:15000});
  await expect(guest.getByRole('alert').filter({hasText:'The host is waiting on Ferrari'})).toBeVisible();await expect(page.getByRole('alert')).toHaveCount(0);
  expect(await invitationFrom(raceControl)).toBe(invitation);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.screenshot({path:captures+'/s21-04-race-control-more-360.png'});

  await raceControl.getByRole('button',{name:'Start now · AI finishes preparation',exact:true}).click();
  await expect(gate).toHaveCount(0);
  const awaiting=page.getByRole('region',{name:'Awaiting decisions',exact:true});
  await expect(awaiting.getByRole('listitem',{name:'Ferrari decision status',exact:true})).toContainText('Q1');

  const weekend=await page.evaluate(()=>localStorage.getItem('campaign-weekend:'+location.pathname.split('/')[2]));
  await page.goto('/shared/manage/'+weekend);await expect(page).toHaveURL(campaign);await expect(raceControl).toBeVisible();
 }finally{await guestContext.close();}
});
