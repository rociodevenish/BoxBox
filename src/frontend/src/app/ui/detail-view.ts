import {Component,Injectable,computed,inject,signal} from '@angular/core';

export type DetailView='Simple'|'Full';
const key='detail-view';

/**
 * This device's Simple or Full presentation of the same observed state.
 * It is kept in local storage only: switching never reaches the server, so it cannot touch drafts, locks or decisions.
 */
@Injectable({providedIn:'root'})
export class DetailViewSetting {
 readonly view=signal<DetailView>(stored());
 readonly full=computed(()=>this.view()==='Full');
 set(view:DetailView){this.view.set(view);try{localStorage.setItem(key,view);}catch{/* Private browsing may refuse storage; the choice still holds for this page. */}}
}
function stored():DetailView{try{return localStorage.getItem(key)==='Full'?'Full':'Simple';}catch{return 'Simple';}}

@Component({selector:'app-detail-view-toggle',template:`<div class="detail-view" role="radiogroup" aria-label="Detail view">@for(view of views;track view){<label [class.selected]="setting.view()===view"><input type="radio" name="detail-view" [value]="view" [checked]="setting.view()===view" (change)="setting.set(view)" />{{view}}</label>}</div>`,
 styles:`.detail-view{display:inline-flex;border:1px solid #3a4a60;border-radius:999px;overflow:hidden}label{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;cursor:pointer;font-weight:600;color:#b6c5d9}label.selected{background:#22324a;color:#fff}input{position:absolute;opacity:0;width:1px;height:1px}label:focus-within{outline:2px solid #85e3ce;outline-offset:-2px}`})
export class DetailViewToggle {
 readonly setting=inject(DetailViewSetting);readonly views:DetailView[]=['Simple','Full'];
}
