import {test,expect} from '@playwright/test';

test('campaign opens player qualifying and selections save before one explicit confirmation',async({page})=>{
 await page.goto('/login?returnTo=%2Fcampaigns%2Fnew');await page.getByLabel('Your name',{exact:true}).fill('Qualifying player');await page.getByLabel('Email',{exact:true}).fill('qualifying-draft-'+Date.now()+'@example.test');await page.getByLabel('Password',{exact:true}).fill('Local-test-password-123');await page.getByRole('button',{name:'Create account',exact:true}).click();
 await page.getByRole('button',{name:'Create campaign',exact:true}).click();await page.getByRole('button',{name:'Claim McLaren',exact:true}).click();const campaign=page.url();
 await page.getByRole('button',{name:'Begin event preparation',exact:true}).click();await page.getByRole('button',{name:'Complete weekend preparation',exact:true}).click();await expect(page.getByRole('region',{name:'Preparation summary',exact:true})).toBeVisible();await page.goto(campaign);await page.getByRole('button',{name:'Start qualifying',exact:true}).click();
 await page.getByRole('region',{name:'Your next step',exact:true}).getByRole('link',{name:'Open qualifying',exact:true}).click();
 await expect(page).toHaveURL(/\/qualifying\/[^?]+\?team=team-01$/);
 const drivers=page.locator('.driver');await expect(drivers).toHaveCount(2);
 const confirm=page.getByRole('button',{name:'Confirm choices',exact:true});await expect(confirm).toBeDisabled();
 await drivers.nth(0).getByRole('radio',{name:/^Safe/}).check();await expect(page.getByText('Choices saved',{exact:true})).toBeVisible();await page.reload();await expect(drivers.nth(0).getByRole('radio',{name:/^Safe/})).toBeChecked();await expect(confirm).toBeDisabled();
 await drivers.nth(0).getByRole('radio',{name:/^Push/}).check();await drivers.nth(1).getByRole('radio',{name:/^All-Out/}).check();await expect(confirm).toBeEnabled();await page.reload();await expect(drivers.nth(0).getByRole('radio',{name:/^Push/})).toBeChecked();await expect(drivers.nth(1).getByRole('radio',{name:/^All-Out/})).toBeChecked();
 await expect(confirm).toBeEnabled();await confirm.click();await expect(page.getByText('Team choices locked · accepted choices survive refresh.',{exact:true})).toBeVisible();await expect(drivers.nth(0).getByRole('radio',{name:/^Safe/})).toBeDisabled();
});
