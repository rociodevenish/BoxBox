import {test,expect} from '@playwright/test';

test('unknown email prompts registration and keeps the entered credentials and destination',async({page})=>{
 const email='new-player-'+Date.now()+'@example.test';
 await page.goto('/login?returnTo=%2Fcampaigns%2Fnew');
 await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill('Local-test-password-123');
 await page.getByRole('button',{name:'Sign in',exact:true}).click();
 const registration=page.getByRole('region',{name:'Account registration',exact:true});
 await expect(registration.getByRole('status')).toHaveText('No account found with that email. Enter your name below to create an account.');
 await expect(page.getByRole('alert')).toHaveCount(0);await expect(page.getByLabel('Email',{exact:true})).toHaveValue(email);
 await expect(page.getByLabel('Password',{exact:true})).toHaveValue('Local-test-password-123');
 await page.getByLabel('Your name',{exact:true}).fill('New player');await registration.getByRole('button',{name:'Create account',exact:true}).click();
 await expect(page).toHaveURL(/\/campaigns\/new$/);await expect(page.getByLabel('Player name',{exact:true})).toHaveValue('New player');
});

for(const failure of [
 {message:'INVALID_LOGIN_CREDENTIALS',prompt:'Check your email and password. If you’re new to Box Box, enter your name below to create an account.'},
 {message:'INVALID_PASSWORD',prompt:''}
])test('sign-in handles '+failure.message+' without claiming the account is missing',async({page})=>{
 await page.route('**/accounts:signInWithPassword?*',route=>route.fulfill({status:400,json:{error:{code:400,message:failure.message}}}));
 await page.goto('/login');await page.getByLabel('Email',{exact:true}).fill('existing@example.test');await page.getByLabel('Password',{exact:true}).fill('Wrong-password-123');
 await page.getByRole('button',{name:'Sign in',exact:true}).click();
 const registration=page.getByRole('region',{name:'Account registration',exact:true});
 if(failure.prompt){await expect(registration.getByRole('status')).toHaveText(failure.prompt);await expect(page.getByRole('alert')).toHaveCount(0);}
 else{await expect(page.getByRole('alert')).toHaveText('That password wasn’t recognised. Please try again.');await expect(registration.getByRole('status')).toHaveCount(0);}
 await expect(page.getByText(/No account found/)).toHaveCount(0);
});
