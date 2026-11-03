import {test,expect,type Page} from '@playwright/test';

async function join(page:Page,invitation:string,name:string){
 await page.goto(invitation);await page.getByLabel('Your name',{exact:true}).fill(name);await page.getByRole('button',{name:'Join as guest',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Campaign lobby',exact:true})).toBeVisible();
}

test('campaign lobby shows presence while protected guest claims can be relinquished and reclaimed',async({page,browser})=>{
 await page.goto('/login?returnTo=%2Fcampaigns%2Fnew');
 await page.getByLabel('Your name',{exact:true}).fill('Alex owner');await page.getByLabel('Email',{exact:true}).fill('ownership-'+Date.now()+'@example.test');await page.getByLabel('Password',{exact:true}).fill('Local-test-password-123');await page.getByRole('button',{name:'Create account',exact:true}).click();
 await page.getByLabel('Campaign name',{exact:true}).fill('Ownership test');await page.getByRole('button',{name:'Create campaign',exact:true}).click();
 await page.getByRole('button',{name:'Claim McLaren',exact:true}).click();const campaign=page.url();
 const management=page.getByRole('region',{name:'Campaign management',exact:true});
 await expect(management.getByRole('button',{name:'Begin event preparation',exact:true})).toBeVisible();
 const player=page.getByRole('region',{name:'Your team',exact:true});await expect(player).toContainText('Waiting for the host to begin event preparation.');
 await expect(player.getByRole('button',{name:'Begin event preparation',exact:true})).toHaveCount(0);
 await expect(management.getByRole('button',{name:/^Claim /})).toHaveCount(0);
 await page.getByRole('link',{name:'Player and team settings',exact:true}).click();await expect(page).toHaveURL(/\/shared\/manage\//);await expect(page.getByRole('heading',{name:'Campaign controls',exact:true})).toBeVisible();
 await page.reload();await expect(page).toHaveURL(/\/shared\/manage\//);await expect(page.getByRole('heading',{name:'Campaign controls',exact:true})).toBeVisible();await page.goto(campaign);
 await page.getByRole('link',{name:'Event lobby · Players and teams',exact:true}).click();
 const people=page.getByRole('region',{name:'Connected players',exact:true});await expect(people.getByText('Alex owner · You',{exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:/^Claim /})).toHaveCount(0);
 const invitation=(await page.getByRole('link',{name:'Join link',exact:true}).getAttribute('href'))!;
 const samContext=await browser.newContext({baseURL:new URL(page.url()).origin,viewport:{width:360,height:800}});const sam=await samContext.newPage();
 const taylorContext=await browser.newContext({baseURL:new URL(page.url()).origin});const taylor=await taylorContext.newPage();
 try{
  await join(sam,invitation,'Sam guest');await expect(people.getByText('Sam guest',{exact:true})).toBeVisible();
  await sam.getByRole('link',{name:'Constructor selection and campaign',exact:true}).click();
  await expect(sam.getByRole('region',{name:'Your team',exact:true})).toBeVisible();await expect(sam.getByRole('region',{name:'Campaign management',exact:true})).toHaveCount(0);
  await expect(sam.getByRole('button',{name:'Begin event preparation',exact:true})).toHaveCount(0);await expect(sam.getByRole('link',{name:'Player and team settings',exact:true})).toHaveCount(0);
  await sam.getByRole('button',{name:'Claim Ferrari',exact:true}).click();
  await expect(sam.getByRole('article',{name:'Ferrari',exact:true})).toContainText('Sam guest · Guest claim · You');
  await join(taylor,invitation,'Taylor guest');await taylor.getByRole('link',{name:'Constructor selection and campaign',exact:true}).click();
  const ferrari=taylor.getByRole('article',{name:'Ferrari',exact:true});await expect(ferrari).toContainText('Sam guest · Guest claim');await expect(ferrari.getByRole('button',{name:'Claim Ferrari',exact:true})).toHaveCount(0);
  await sam.close();await expect(people.getByText('Sam guest',{exact:true})).toHaveCount(0);await expect(ferrari).toContainText('Sam guest · Guest claim');
  const returningSam=await samContext.newPage();await returningSam.goto(campaign);await returningSam.getByRole('button',{name:'Relinquish Ferrari',exact:true}).click();
  await expect(ferrari).toContainText('Last used by Sam guest');await taylor.getByRole('button',{name:'Claim Ferrari',exact:true}).click();
  await expect(ferrari).toContainText('Taylor guest · Guest claim · You');await expect(returningSam.getByRole('button',{name:'Relinquish Ferrari',exact:true})).toHaveCount(0);
  await expect(taylor.getByRole('article',{name:'McLaren',exact:true})).toContainText('Alex owner · Account owner');
 }finally{await samContext.close();await taylorContext.close();}
});
