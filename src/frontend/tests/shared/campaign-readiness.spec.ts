import {test,expect} from '@playwright/test';

test('completed preparation waits for other teams then the host, updating live',async({page,browser})=>{
 await page.goto('/login?returnTo=%2Fcampaigns%2Fnew');await page.getByLabel('Your name',{exact:true}).fill('Ready host');await page.getByLabel('Email',{exact:true}).fill('ready-'+Date.now()+'@example.test');await page.getByLabel('Password',{exact:true}).fill('Local-test-password-123');await page.getByRole('button',{name:'Create account',exact:true}).click();
 await page.getByRole('button',{name:'Create campaign',exact:true}).click();await page.getByRole('button',{name:'Claim McLaren',exact:true}).click();const campaign=page.url();
 await page.getByRole('link',{name:'Event lobby · Players and teams',exact:true}).click();const invitation=(await page.getByRole('link',{name:'Join link',exact:true}).getAttribute('href'))!;
 const guestContext=await browser.newContext({baseURL:new URL(page.url()).origin});const guest=await guestContext.newPage();
 try{
  await guest.goto(invitation);await guest.getByLabel('Your name',{exact:true}).fill('Ready guest');await guest.getByRole('button',{name:'Join as guest',exact:true}).click();await guest.getByRole('link',{name:'Constructor selection and campaign',exact:true}).click();await guest.getByRole('button',{name:'Claim Ferrari',exact:true}).click();
  await page.goto(campaign);const management=page.getByRole('region',{name:'Campaign management',exact:true});await management.getByRole('button',{name:'Approve Ferrari',exact:true}).click();await management.getByRole('button',{name:'Begin event preparation',exact:true}).click();
  const next=page.getByRole('region',{name:'Your next step',exact:true});await next.getByRole('link',{name:'Prepare McLaren',exact:true}).click();const ownPreparation=page.url();await page.getByRole('button',{name:'Complete weekend preparation',exact:true}).click();await page.goto(campaign);
  await expect(next.getByRole('link',{name:'Prepare McLaren',exact:true})).toHaveCount(0);await expect(next).toContainText('Waiting for other teams to complete preparation.');await expect(management.getByRole('button',{name:'Start weekend',exact:true})).toBeDisabled();
  await guest.goto(campaign);await guest.getByRole('region',{name:'Your next step',exact:true}).getByRole('link',{name:'Prepare Ferrari',exact:true}).click();await guest.getByRole('button',{name:'Complete weekend preparation',exact:true}).click();
  await expect(next).toContainText('Waiting for the host to start the weekend.');await expect(management.getByRole('button',{name:'Start weekend',exact:true})).toBeEnabled();
  const preparation=await guest.context().newPage();await preparation.goto(guest.url());await preparation.getByRole('button',{name:'Reopen preparation',exact:true}).click();await expect(next).toContainText('Waiting for other teams to complete preparation.');await expect(management.getByRole('button',{name:'Start weekend',exact:true})).toBeDisabled();
  await preparation.getByRole('button',{name:'Complete weekend preparation',exact:true}).click();await expect(next).toContainText('Waiting for the host to start the weekend.');
  await page.reload();await expect(next).toContainText('Waiting for the host to start the weekend.');await expect(next.getByRole('link',{name:'Prepare McLaren',exact:true})).toHaveCount(0);
  const own=await page.context().newPage();await own.goto(ownPreparation);await own.getByRole('button',{name:'Reopen preparation',exact:true}).click();await expect(next.getByRole('link',{name:'Prepare McLaren',exact:true})).toBeVisible();await own.getByRole('button',{name:'Complete weekend preparation',exact:true}).click();await expect(next.getByRole('link',{name:'Prepare McLaren',exact:true})).toHaveCount(0);await expect(next).toContainText('Waiting for the host to start the weekend.');await own.close();
 }finally{await guestContext.close();}
});
