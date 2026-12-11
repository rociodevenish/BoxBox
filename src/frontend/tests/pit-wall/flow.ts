import {expect,type APIRequestContext,type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {apiPort} from '../../playwright.runtime';

export const password='Local-test-password-123';
export const raceControl=(page:Page)=>page.getByRole('region',{name:'Race Control',exact:true});
export const workbench=(page:Page,team='McLaren')=>page.getByRole('region',{name:'Preparation workbench · '+team,exact:true});
export const bench=(page:Page)=>page.getByRole('region',{name:'Develop bench',exact:true});
export const privateDevelopment=(page:Page)=>page.getByRole('region',{name:'Your private development',exact:true});
export const mode=(page:Page)=>page.getByRole('region',{name:'Circuit header',exact:true}).getByRole('status',{name:'Mode',exact:true});
export const reference=(page:Page)=>page.getByRole('dialog',{name:'Reference',exact:true});
export const noSideScroll=async(page:Page,width:number)=>expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

/** Creates a permanent account and lands on the new-campaign form. */
export async function signUp(page:Page,name:string,email:string){
 await page.goto('/login?returnTo=%2Fcampaigns%2Fnew');await page.getByLabel('Your name',{exact:true}).fill(name);await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:'Create account',exact:true}).click();
 await expect(page.getByLabel('Campaign name')).toBeVisible();
}

/** Signs an existing account in and opens the given page. */
export async function signIn(page:Page,email:string,destination:string){
 // Login returns only to a fixed set of pages, so the campaign is opened after sign-in lands.
 await page.goto('/login');await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:'Sign in',exact:true}).click();
 await expect(page).toHaveURL(new URL('/',destination).href);await page.goto(destination);
}

/** Signs up, creates a campaign with the given form choices and optionally claims a team. */
export async function hostCampaign(page:Page,options:{email:string,host?:string,name?:string,content?:string,personnel?:string,claim?:string|null}){
 await signUp(page,options.host??'Campaign host',options.email);
 if(options.name)await page.getByLabel('Campaign name').fill(options.name);
 if(options.personnel)await page.getByLabel('Personnel',{exact:true}).selectOption(options.personnel);
 if(options.content)await page.getByLabel('Content pack',{exact:true}).selectOption(options.content);
 await page.getByRole('button',{name:'Create campaign',exact:true}).click();await expect(page.getByRole('button',{name:'Reference',exact:true})).toBeVisible({timeout:45000});
 const claim=options.claim===undefined?'McLaren':options.claim;if(claim)await page.getByRole('button',{name:'Claim '+claim,exact:true}).click();
 const campaign=page.url();return {campaign,origin:new URL(campaign).origin,id:new URL(campaign).pathname.split('/')[2]};
}

/** The weekend the campaign page is following, as it keeps it in local storage. */
export async function weekendOf(page:Page){
 return (await page.evaluate(()=>localStorage.getItem('campaign-weekend:'+location.pathname.split('/')[2])))!;
}

/** Runs one practice session and completes preparation on the workbench. */
export async function prepareOnWorkbench(page:Page,team='McLaren'){
 const bench=workbench(page,team);
 await bench.getByRole('region',{name:'Practice',exact:true}).getByRole('button',{name:'Run Practice Session 1',exact:true}).click();
 await expect(bench.getByRole('region',{name:'Practice',exact:true}).getByRole('article',{name:'Practice Session 1 feedback',exact:true})).toBeVisible();
 await bench.getByRole('region',{name:'Final-Ready',exact:true}).getByRole('button',{name:'Complete weekend preparation',exact:true}).click();
 await expect(page.getByRole('region',{name:'Preparation summary',exact:true})).toContainText('Ready for qualifying');
}

/** Host API access for driving a weekend the test is not about. */
export async function hostApi(request:APIRequestContext,email:string){
 const config=await(await request.get('/api/auth/config')).json();
 const login=await request.post(config.emulatorUrl+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+config.apiKey,{data:{email,password,returnSecureToken:true}});expect(login.ok()).toBeTruthy();
 const headers={Authorization:'Bearer '+(await login.json()).idToken};
 const post=async(path:string,data:unknown={})=>{const response=await request.post(path,{headers,data});expect(response.ok(),await response.text()).toBeTruthy();return response.json();};
 const get=async(path:string)=>(await request.get(path,{headers})).json();
 return {headers,post,get};
}

/** Moves the fixture clock an hour on; without a controlled clock it waits for real playback instead. */
export async function tick(request:APIRequestContext,controlled:boolean){
 if(controlled)expect((await request.post('http://127.0.0.1:'+apiPort+'/__test/clock',{data:{seconds:3600}})).ok()).toBeTruthy();
 else await new Promise(resolve=>setTimeout(resolve,1000));
}

/** Has AI finish every qualifying session and every race window of a started weekend, through the API. */
export async function finishWeekend(request:APIRequestContext,email:string,weekend:string,options:{controlled?:boolean,lightsOut?:boolean}={}){
 const controlled=options.controlled??true,{post}=await hostApi(request,email);
 for(let i=0;;i++){
  if(i===(controlled?30:240))throw new Error('The grid was never set');
  await tick(request,controlled);const q=await(await request.get('/api/lobbies/'+weekend+'/qualifying')).json();const phase=Number(q.session.substring(1));
  if(q.lifecycle==='grid-ready')break;
  if(q.lifecycle==='awaiting-decisions'&&!q.paused)await post('/api/lobbies/'+weekend+'/qualifying/finish',{commandId:randomUUID(),phase,windowRevision:q.windowRevision});
  else if(q.lifecycle==='session-result')await post('/api/lobbies/'+weekend+'/qualifying/continue',{commandId:randomUUID(),phase,windowRevision:q.windowRevision});
 }
 if(options.lightsOut===false)return;
 await post('/api/lobbies/'+weekend+'/qualifying/lights-out');
 for(let i=0;;i++){
  if(i===(controlled?40:480))throw new Error('The race did not finish');
  await tick(request,controlled);const state=await(await request.get('/api/sessions/'+weekend)).json();if(state.lifecycle==='finished')break;
  if(state.lifecycle==='phase-result'||state.lifecycle==='awaiting-decisions')await post('/api/lobbies/'+weekend+'/'+(state.lifecycle==='phase-result'?'continue':'race/finish'),{commandId:randomUUID(),phase:state.phase,windowRevision:state.windowRevision});
 }
}

/** Prepares and races round one with AI finishing every session, then closes the round so the Develop bench opens. */
export async function toDevelop(page:Page,request:APIRequestContext,email:string){
 await raceControl(page).getByRole('button',{name:'Begin event preparation',exact:true}).click();
 await prepareOnWorkbench(page);
 await raceControl(page).getByRole('button',{name:'Start qualifying',exact:true}).click();await expect(mode(page)).toHaveText('Live');
 const weekend=await weekendOf(page);await finishWeekend(request,email,weekend);
 const id=new URL(page.url()).pathname.split('/')[2];await(await hostApi(request,email)).post('/api/campaigns/'+id+'/next/prepare');
 await page.reload();await expect(bench(page)).toBeVisible();
 return weekend;
}
