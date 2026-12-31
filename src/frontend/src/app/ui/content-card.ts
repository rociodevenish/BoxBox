import {Component,inject,input,signal} from '@angular/core';
import {DetailViewSetting} from './detail-view';
import {ContentCardViewModel,imageUrl} from './content-card.model';
@Component({selector:'app-content-card',templateUrl:'./content-card.html',styleUrl:'./content-card.css'})
export class ContentCard {
 readonly card=input.required<ContentCardViewModel>();readonly failed=signal<string|null>(null);readonly url=imageUrl;readonly full=inject(DetailViewSetting).full;
}
