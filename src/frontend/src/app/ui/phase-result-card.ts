import {Component,computed,input} from '@angular/core';

export interface ResultRow {position:number;entryId:string;driverName:string;teamName:string;detail:string;own:boolean;previousPosition?:number|null;code?:string;colour?:string}
export interface ResultCall {teamName:string;driverName:string;call:string}

/** A resolved phase: the player's position changes, the classification and every human team's revealed calls. */
@Component({selector:'app-phase-result-card',template:`
 <section class="result-card" [attr.aria-label]="phase()+' result'">
  <h2>{{phase()}} result</h2>
  @if(own().length){<ul class="changes" aria-label="Your position changes">@for(row of own();track row.entryId){<li><strong>{{row.driverName}}</strong> {{change(row)}}</li>}</ul>}
  @if(calls().length){<div class="calls" role="region" aria-label="Revealed calls"><h3>Calls</h3><ul>@for(call of calls();track call.teamName+call.driverName){<li>{{call.teamName}} · {{call.driverName}} · <strong>{{call.call}}</strong></li>}</ul></div>}
  <ol class="classification" aria-label="Classification">@for(row of rows();track row.entryId){<li [class.own-team]="row.own" [style.border-left-color]="row.colour"><span>P{{row.position}}</span><strong>@if(row.code){<span class="code">{{row.code}}</span> }{{row.driverName}}</strong><span>{{row.teamName}}</span><span>{{row.detail}}</span></li>}</ol>
 </section>`,styles:[`.result-card{margin:0 0 24px;padding:16px 20px;border:1px solid #394559;border-radius:12px;background:#121d2c}h2{margin:0 0 10px}h3{margin:0 0 6px;font-size:1rem}ul{list-style:none;margin:0 0 12px;padding:0;display:grid;gap:4px}.changes li{font-size:1.05rem}.calls{padding:10px 12px;border-left:3px solid #85e3ce;background:#183534;margin-bottom:12px}.calls ul{margin:0}.classification{list-style:none;margin:0;padding:0;max-height:360px;overflow-y:auto}.classification li{display:grid;grid-template-columns:3.2em 1fr auto auto;gap:8px;padding:5px 0 5px 6px;border-top:1px solid #26344a;border-left:4px solid var(--color-border);font-size:.9rem}.classification .code{font-weight:800;letter-spacing:.04em}.classification li.own-team{color:#85e3ce;font-weight:700}@media(max-width:600px){.classification li{grid-template-columns:3em 1fr auto}.classification li span:nth-child(3){display:none}}`]})
export class PhaseResultCard {
 readonly phase=input.required<string>();readonly rows=input.required<ResultRow[]>();readonly calls=input<ResultCall[]>([]);
 readonly own=computed(()=>this.rows().filter(row=>row.own));
 change(row:ResultRow){const before=row.previousPosition;if(!before)return 'P'+row.position;const gained=before-row.position;return 'P'+before+' → P'+row.position+(gained>0?' · up '+gained:gained<0?' · down '+(-gained):' · no change');}
}
