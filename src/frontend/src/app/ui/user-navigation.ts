import {Component,input,signal} from '@angular/core';
import type {User} from 'firebase/auth';

@Component({
 selector:'app-user-navigation',
 template:`<nav aria-label="User navigation"><a href="/" class="brand">Box Box</a><div class="account">
 @if(connection()){<span class="connection" aria-label="Connection status" aria-live="polite"><span class="light" [class.online]="connection().toLowerCase()==='connected'" [class.pending]="['connecting','reconnecting'].includes(connection().toLowerCase())" aria-hidden="true"></span>{{connection()}}</span>}
 @if(user();as account){<span class="name">{{account.isAnonymous?'Guest':account.displayName||account.email||'Your account'}}</span><button type="button" popovertarget="user-navigation-menu" aria-label="User menu" aria-haspopup="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/></svg></button><div id="user-navigation-menu" popover><p>{{account.isAnonymous?'Playing as guest':'Signed in as'}}</p><p>{{account.email||account.displayName||'Guest'}}</p><button type="button" (click)="signOut()">Sign out</button>@if(error()){<p role="alert">{{error()}}</p>}</div>}
 @else if(connection()&&!['connecting','reconnecting'].includes(connection().toLowerCase())){<span class="name">Public display</span>}
 </div></nav>`,
 styles:`:host{display:block;margin-bottom:20px}nav{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:8px 0 14px;border-bottom:1px solid #394559;color:#ecf2fa}.brand{font-size:.85rem;font-weight:750;text-decoration:none;color:inherit;white-space:nowrap}.account{display:flex;align-items:center;justify-content:flex-end;gap:12px;min-width:0}.connection{display:flex;align-items:center;gap:6px;font-size:.75rem;white-space:nowrap;color:#c3ced9}.light{width:8px;height:8px;border-radius:50%;background:#ed7777;flex-shrink:0}.light.online{background:#64d98b}.light.pending{background:#f2c66d}.name{font-size:.8rem;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}button{display:grid;place-items:center;min-width:40px;min-height:40px;border:1px solid #71829b;border-radius:6px;background:transparent;color:inherit;cursor:pointer}a:focus-visible,button:focus-visible{outline:3px solid #fff;outline-offset:3px}[popover]{inset:64px 20px auto auto;margin:0;padding:16px;max-width:calc(100vw - 40px);border:1px solid #71829b;border-radius:8px;background:#172438;color:#ecf2fa;overflow-wrap:anywhere}[popover] p{margin:0 0 12px;font-size:.85rem}[popover] button{display:block;width:100%;padding:8px 16px}@media(max-width:500px){.account{gap:8px}.name{max-width:95px}.connection{font-size:.7rem}}`
})
export class UserNavigation {
 readonly user=input<User|null|undefined>(null);
 readonly connection=input('');
 readonly error=signal('');
 async signOut(){this.error.set('');try{const sdk=await import('firebase/auth');await sdk.signOut(sdk.getAuth());location.assign('/');}catch{this.error.set('Unable to sign out. Try again.');}}
}
