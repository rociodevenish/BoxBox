import {test,expect} from '@playwright/test';
test('campaign names follow settings until edited and are shown after creation and on home',async({page})=>{
 await page.goto('/login?returnTo=%2Fcampaigns%2Fnew');
 await page.getByLabel('Your name',{exact:true}).fill('Naming host');
 await page.getByLabel('Email',{exact:true}).fill('naming-'+Date.now()+'@example.test');
 await page.getByLabel('Password',{exact:true}).fill('Local-test-password-123');
 await page.getByRole('button',{name:'Create account',exact:true}).click();
 const name=page.getByLabel('Campaign name',{exact:true});
 await expect(name).toHaveValue('Competitive · Monza & Monaco · Preset rosters');
 await page.getByRole('combobox',{name:'Privacy',exact:true}).selectOption('Family');
 await page.getByRole('combobox',{name:'Content pack',exact:true}).selectOption('release-2026-cards-v1');
 await expect(name).toHaveValue('Family · 2026 Championship · Preset rosters');
 await name.fill('Friday night racing');
 await page.getByRole('combobox',{name:'Content pack',exact:true}).selectOption('');
 await expect(name).toHaveValue('Friday night racing');
 await name.fill(' ');await expect(page.getByRole('button',{name:'Create campaign',exact:true})).toBeDisabled();
 await name.fill('Friday night racing');
 await page.getByRole('button',{name:'Create campaign',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Friday night racing',level:1})).toBeVisible();
 await expect(page.getByRole('heading',{name:'Campaign created',exact:true})).toHaveCount(0);
 const navigation=page.getByRole('navigation',{name:'Campaign navigation',exact:true});
 await expect(navigation.getByRole('link',{name:'Calendar',exact:true})).toHaveAttribute('href',/\/campaigns\/[^#]+#campaign-calendar$/);
 await expect(navigation.getByRole('button')).toHaveCount(0);
 const refresh=page.getByRole('button',{name:'Refresh campaign',exact:true});
 await expect(refresh).toHaveText('');await expect(refresh).toBeEnabled();
 await expect(page.getByRole('region',{name:'Your team',exact:true}).getByRole('heading',{name:'Choose your constructor',exact:true})).toBeVisible();
 await page.reload();await expect(page.getByRole('heading',{name:'Friday night racing',level:1})).toBeVisible();
 await page.getByRole('link',{name:'My campaigns',exact:false}).click();
 await expect(page.getByRole('heading',{name:'Friday night racing',exact:true})).toBeVisible();
});
test('create keeps its destination across registration and subsequent sign-in',async({page})=>{
 const email='home-'+Date.now()+'@example.test';
 await page.goto('/');await page.getByRole('link',{name:'Sign in',exact:true}).click();
 await page.getByLabel('Your name').fill('Alex Manager');await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill('Local-test-password-123');await page.getByRole('button',{name:'Create account',exact:true}).click();
 await expect(page).toHaveURL(/\/$/);await page.getByRole('link',{name:'Create campaign',exact:true}).click();await expect(page).toHaveURL(/\/campaigns\/new$/);await expect(page.getByRole('heading',{name:'Create a campaign',level:1})).toBeVisible();await expect(page.getByLabel('Player name',{exact:true})).toHaveValue('Alex Manager');
 await page.goto('/shared/create');await page.getByRole('button',{name:'Sign out',exact:true}).click();await expect(page.getByRole('button',{name:'Create account',exact:true})).toBeVisible();await page.goto('/campaigns/new');await page.getByRole('link',{name:'Sign in',exact:true}).click();
 await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill('Local-test-password-123');await page.getByRole('button',{name:'Sign in',exact:true}).click();await expect(page).toHaveURL(/\/campaigns\/new$/);
 await page.goto('/');await page.getByRole('link',{name:'Create campaign',exact:true}).click();await expect(page.getByRole('heading',{name:'Create a campaign'})).toBeVisible();
});

for(const create of [false,true])for(const destination of ['/', '/campaigns/new'])test('guest Quick join can '+(create?'register':'sign in')+' and retain '+destination,async({page,browser})=>{
 const host=await browser.newContext();const hostPage=await host.newPage();const email='guest-transition-'+Date.now()+'@example.test';
 await hostPage.goto('/shared/create');await hostPage.getByLabel('Your name').fill('Existing host');await hostPage.getByLabel('Email',{exact:true}).fill(email);await hostPage.getByLabel('Password',{exact:true}).fill('Local-test-password-123');await hostPage.getByRole('button',{name:'Create account',exact:true}).click();await expect(hostPage.getByRole('button',{name:'Create lobby',exact:true})).toBeEnabled();await hostPage.getByRole('button',{name:'Create lobby',exact:true}).click();
 const invite=await hostPage.getByRole('link',{name:'Join link',exact:true}).getAttribute('href');const code=new URL(invite!,hostPage.url()).searchParams.get('code')!;
 await page.goto('/');await page.getByLabel('Join code',{exact:true}).fill(code);await page.getByRole('button',{name:'Quick join',exact:true}).click();await page.getByLabel('Your name').fill('Guest');await page.getByRole('button',{name:'Join as guest',exact:true}).click();await expect(page.getByRole('heading',{name:'Household lobby',exact:true})).toBeVisible();
 await page.goto('/');if(destination!=='/')await page.goto('/campaigns/new');await page.getByRole('link',{name:'Sign in',exact:true}).click();await expect(page.getByRole('button',{name:'Create account',exact:true})).toBeEnabled();
 await page.getByLabel('Email',{exact:true}).fill(create?'new-'+email:email);await page.getByLabel('Password',{exact:true}).fill('Local-test-password-123');await page.getByRole('button',{name:create?'Create account':'Sign in',exact:true}).click();await expect(page).toHaveURL(new RegExp(destination==='/'?'/$':'/campaigns/new$'));
 if(destination==='/')await expect(page.getByRole('button',{name:'User menu',exact:true})).toBeVisible();else await expect(page.getByRole('heading',{name:'Create a campaign'})).toBeVisible();await host.close();
});
