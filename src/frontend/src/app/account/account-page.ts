import {Component,signal} from '@angular/core';
import {FirebaseError} from 'firebase/app';
import type {Auth,User} from 'firebase/auth';
import {apiUrl} from '../api-url';

const accountErrors:Record<string,string>={
 'auth/wrong-password':'That password wasn’t recognised. Please try again.',
 'auth/email-already-in-use':'An account already uses that email. Sign in instead.',
 'auth/weak-password':'Choose a stronger password with at least six characters.',
 'auth/too-many-requests':'Too many attempts. Please wait a moment and try again.',
 'auth/network-request-failed':'Unable to connect. Check your connection and try again.'
};

@Component({selector:'app-account-page',templateUrl:'./account-page.html',styleUrl:'./account-page.css'})
export class AccountPage {
 readonly user=signal<User|null>(null);
 readonly ready=signal(false);
 readonly busy=signal(false);
 readonly error=signal('');
 readonly registrationPrompt=signal('');
 readonly savedName=localStorage.getItem('household-player-name')??'';
 private auth?:Auth;
 private readonly returnTo=(()=>{
  const path=new URL(location.href).searchParams.get('returnTo');
  return path==='/'||path==='/campaigns/new'||path==='/shared/new'?path:'/';
 })();
 constructor(){void this.load();}
 async load(){
  this.error.set('');this.ready.set(false);
  try{
   const response=await fetch(apiUrl('/api/auth/config'));
   if(!response.ok)throw new Error('Account service unavailable. Please retry.');
   const config=await response.json() as {projectId:string;apiKey:string;emulatorUrl:string|null};
   const app=await import('firebase/app');const sdk=await import('firebase/auth');
   this.auth=sdk.getAuth(app.getApps().length?app.getApp():app.initializeApp({projectId:config.projectId,apiKey:config.apiKey}));
   if(config.emulatorUrl&&!this.auth.emulatorConfig)sdk.connectAuthEmulator(this.auth,config.emulatorUrl,{disableWarnings:true});
   await this.auth.authStateReady();this.user.set(this.auth.currentUser);this.ready.set(true);
  }catch(error){this.error.set(error instanceof Error?error.message:'Account service unavailable. Please retry.');}
 }
 async account(name:string,email:string,password:string,create:boolean){
  if(!this.auth||!this.ready()||this.busy())return;
  this.busy.set(true);this.error.set('');this.registrationPrompt.set('');
  try{
   const sdk=await import('firebase/auth');
   const credential=await(create?sdk.createUserWithEmailAndPassword(this.auth,email,password):sdk.signInWithEmailAndPassword(this.auth,email,password));
   if(create&&name.trim())await sdk.updateProfile(credential.user,{displayName:name.trim()});
   if(name.trim())localStorage.setItem('household-player-name',name.trim());
   location.assign(this.returnTo);
  }catch(error){
   const code=error instanceof FirebaseError?error.code:'';
   if(!create&&code==='auth/user-not-found')this.registrationPrompt.set('No account found with that email. Enter your name below to create an account.');
   else if(!create&&(code==='auth/invalid-credential'||code==='auth/invalid-login-credentials'))this.registrationPrompt.set('Check your email and password. If you’re new to Box Box, enter your name below to create an account.');
   else this.error.set(accountErrors[code]??(create?'Unable to create your account. Please try again.':'Unable to sign in. Please check your details and try again.'));
  }
  finally{this.busy.set(false);}
 }
 async signOut(){
  if(!this.auth||this.busy())return;
  this.busy.set(true);this.error.set('');
  try{const sdk=await import('firebase/auth');await sdk.signOut(this.auth);this.user.set(null);}
  catch{this.error.set('Unable to sign out. Please retry.');}
  finally{this.busy.set(false);}
 }
}
