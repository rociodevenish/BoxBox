import {test,expect,type Page} from '@playwright/test';

const dockOf=(page:Page)=>page.getByRole('region',{name:'Your call',exact:true});
const approach=(page:Page,car:number,name:string)=>dockOf(page).getByRole('listitem').nth(car).getByRole('radio',{name:new RegExp('Approach: '+name+'$')});
async function prepare(page:Page,campaign:string,constructor:string){
 await page.goto(campaign);const workbench=page.getByRole('region',{name:'Preparation workbench · '+constructor,exact:true});
 await workbench.getByRole('button',{name:'Complete weekend preparation',exact:true}).click();await expect(workbench.getByRole('region',{name:'Preparation summary',exact:true})).toBeVisible();
}

test('Qualifying calls lock once for both cars in the Pit Wall dock and survive a reload',async({page,browser})=>{
 test.setTimeout(240000);
 await page.goto('/login?returnTo=%2Fcampaigns%2Fnew');await page.getByLabel('Your name',{exact:true}).fill('Qualifying player');await page.getByLabel('Email',{exact:true}).fill('qualifying-draft-'+Date.now()+'@example.test');await page.getByLabel('Password',{exact:true}).fill('Local-test-password-123');await page.getByRole('button',{name:'Create account',exact:true}).click();
 await page.getByRole('button',{name:'Create campaign',exact:true}).click();await page.getByRole('button',{name:'Claim McLaren',exact:true}).click();const campaign=page.url();
 const raceControl=page.getByRole('region',{name:'Race Control',exact:true});
 await raceControl.getByText('Invite players',{exact:true}).click();const invitation=(await raceControl.getByRole('link',{name:'Join link',exact:true}).getAttribute('href'))!;
 // A second human team keeps the window open after this player locks.
 const guest=await browser.newContext({baseURL:new URL(campaign).origin});const ferrari=await guest.newPage();
 try{
  await ferrari.goto(invitation);await ferrari.getByLabel('Your name',{exact:true}).fill('Ferrari guest');await ferrari.getByRole('button',{name:'Join as guest',exact:true}).click();await ferrari.getByRole('button',{name:'Claim Ferrari',exact:true}).click();
  await raceControl.getByRole('button',{name:'Approve Ferrari',exact:true}).click();await raceControl.getByRole('button',{name:'Begin event preparation',exact:true}).click();
  await prepare(page,campaign,'McLaren');await prepare(ferrari,campaign,'Ferrari');
  await raceControl.getByRole('button',{name:'Start qualifying',exact:true}).click();

  const dock=dockOf(page),lock=dock.getByRole('button',{name:'Lock calls',exact:true});
  await expect(dock.getByRole('listitem')).toHaveCount(2);await expect(page).toHaveURL(campaign);
  await approach(page,0,'Safe').check();await expect(lock).toBeDisabled();
  await approach(page,0,'Push').check();await approach(page,1,'All-Out').check();await expect(lock).toBeEnabled();
  await lock.click();await expect(dock.getByRole('status')).toContainText('Change until it plays out');

  await page.reload();
  await expect(dock.getByRole('status')).toContainText('Change until it plays out');
  await dock.getByRole('button',{name:'Change',exact:true}).click();
  await expect(approach(page,0,'Push')).toBeChecked();await expect(approach(page,1,'All-Out')).toBeChecked();
 }finally{await guest.close();}
});
