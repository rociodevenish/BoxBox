import {Directive,effect,input,signal,untracked} from '@angular/core';
import type {User} from 'firebase/auth';
import {apiUrl} from '../api-url';
class Failure extends Error {constructor(readonly status:number,message:string){super(message);}}

/** Loads one controlled team's private window for a Pit Wall dock and sends its locked calls. */
@Directive()
export abstract class TeamDock<T> {
 readonly sessionId=input.required<string>();readonly teamId=input.required<string>();readonly device=input.required<string>();readonly user=input.required<User>();
 /** Public session revision; any lock or window change moves it. */
 readonly revision=input(-1);
 /** Race numbers by entry id. */
 readonly numbers=input<ReadonlyMap<string,number>>(new Map());
 readonly team=signal<T|null>(null);readonly busy=signal(false);readonly error=signal('');
 protected abstract readonly unavailable:string;
 protected abstract path():string;
 /** True when a late read would replace a newer snapshot of the same window. */
 protected abstract older(previous:T,next:T):boolean;
 protected reset(){}
 protected accepted(_previous:T|null,_next:T){}
 // A response for a team or device this dock no longer shows must not land.
 private generation=0;
 constructor(){
  effect(()=>{this.sessionId();this.teamId();this.device();this.user();untracked(()=>{this.generation++;this.team.set(null);this.reset();this.error.set('');void this.load();});});
  effect(()=>{this.revision();untracked(()=>{if(this.team()&&!this.busy())void this.load();});});
 }
 protected async submit(suffix:string,input:unknown,done=()=>{}){
  if(this.busy())return;const generation=this.generation;this.busy.set(true);this.error.set('');
  try{await this.request(this.path()+suffix+'?deviceId='+encodeURIComponent(this.device()),input);if(generation!==this.generation)return;done();await this.load(generation);}
  catch(error){if(generation!==this.generation)return;this.error.set(error instanceof Failure&&error.status<500?error.message:'Not confirmed by the server. Lock calls again.');if(error instanceof Failure&&error.status===409)await this.load(generation);}
  finally{if(generation===this.generation)this.busy.set(false);}
 }
 private async load(generation=this.generation){
  try{const state=await this.request<T>(this.path()+'?deviceId='+encodeURIComponent(this.device()));if(generation!==this.generation)return;const previous=this.team();if(previous&&this.older(previous,state))return;this.accepted(previous,state);this.team.set(state);}
  catch(error){if(generation===this.generation)this.error.set(error instanceof Error?error.message:this.unavailable);}
 }
 private async request<R>(path:string,input?:unknown):Promise<R>{const response=await fetch(apiUrl(path),{cache:'no-store',method:input===undefined?'GET':'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+await this.user().getIdToken()},body:input===undefined?undefined:JSON.stringify(input)});const result=await response.json();if(!response.ok)throw new Failure(response.status,result.message??this.unavailable);return result;}
}
