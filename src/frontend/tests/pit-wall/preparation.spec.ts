import {test,expect} from '@playwright/test';
const mint='rgb(133, 227, 206)',red='rgb(255, 89, 84)';
test('A player prepares the weekend on the Pit Wall and the old route redirects there',async({page})=>{
 await page.setViewportSize({width:1280,height:900});
 const email='pit-wall-prep-'+Date.now()+'@example.test',password='Local-test-password-123';
 await page.goto('/login?returnTo=%2Fcampaigns%2Fnew');await page.getByLabel('Your name').fill('Prep host');await page.getByLabel('Email').fill(email);await page.getByLabel('Password').fill(password);await page.getByRole('button',{name:'Create account',exact:true}).click();
 await page.getByLabel('Campaign name').fill('Pit Wall preparation');await page.getByRole('button',{name:'Create campaign',exact:true}).click();
 await page.getByRole('button',{name:'Claim McLaren',exact:true}).click();await page.getByRole('button',{name:'Begin event preparation',exact:true}).click();
 const campaign=page.url(),workbench=page.getByRole('region',{name:'Preparation workbench · McLaren',exact:true}),checklist=workbench.getByRole('list',{name:'Preparation checklist',exact:true});
 await expect(checklist).toBeVisible();
 const standings=page.locator('.stage-side').getByRole('region',{name:"Constructors' standings",exact:true});
 await expect(standings.getByRole('listitem')).toHaveCount(await page.locator('.lobby-teams article').count());await expect(standings.getByRole('listitem').filter({hasText:'McLaren'})).toContainText('0 pts');

 const packages=checklist.getByRole('region',{name:'Race Package',exact:true}).getByRole('button',{name:/^Select /});
 await expect(packages.first()).toHaveAttribute('aria-pressed','true');
 expect(await packages.first().evaluate(node=>getComputedStyle(node).outlineColor)).toBe(mint);

 const setup=checklist.getByRole('region',{name:'Weekend Setup',exact:true});
 await setup.getByLabel('Aero: Downforce',{exact:true}).check();
 await expect(setup.getByRole('status',{name:'Setup save state',exact:true})).toHaveText('Saved');
 expect(await setup.locator('label.option',{has:page.getByLabel('Aero: Downforce',{exact:true})}).evaluate(node=>getComputedStyle(node).outlineColor)).toBe(mint);
 await page.reload();
 await expect(setup.getByLabel('Aero: Downforce',{exact:true})).toBeChecked();

 const practice=checklist.getByRole('region',{name:'Practice',exact:true}),run=practice.getByRole('button',{name:'Run Practice Session 1',exact:true});
 expect(await run.evaluate(node=>getComputedStyle(node).backgroundColor)).toBe(red);
 await run.click();
 const feedback=practice.getByRole('article',{name:'Practice Session 1 feedback',exact:true});
 await expect(feedback).toContainText('Aero: Downforce');
 await expect(feedback.getByLabel('Suggested setup change',{exact:true})).toContainText('Suggested change · ');
 await expect(practice.getByRole('button',{name:'Run Practice Session 2',exact:true})).toBeVisible();

 await checklist.getByRole('region',{name:'Final-Ready',exact:true}).getByRole('button',{name:'Complete weekend preparation',exact:true}).click();
 const summary=workbench.getByRole('region',{name:'Preparation summary',exact:true});
 await expect(summary).toContainText('Ready for qualifying');await expect(summary).toContainText('1 practice session run');await expect(checklist).toHaveCount(0);
 await expect(page).toHaveURL(campaign);
 await summary.getByRole('button',{name:'Reopen preparation',exact:true}).click();
 await expect(checklist).toBeVisible();await expect(checklist.getByRole('article',{name:'Practice Session 1 feedback',exact:true})).toBeVisible();

 const weekend=await page.evaluate(id=>localStorage.getItem('campaign-weekend:'+id),new URL(campaign).pathname.split('/')[2]);
 await page.goto('/preparation/'+weekend+'?team=team-01');await expect(page).toHaveURL(campaign);await expect(checklist).toBeVisible();
 await page.goto('/preparation/'+weekend);await expect(page).toHaveURL(campaign+'/tv');
});
