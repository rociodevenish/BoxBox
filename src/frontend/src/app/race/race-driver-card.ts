import {DriverCardViewModel} from '../ui/driver-card.model';
import {CardImage,FrozenDriver,frozenDriverCard,imageUrl} from '../ui/content-card.model';
import {noTeamColour} from './public-car';
/** Who a car is on screen: the colour is that of the constructor the driver races for. */
export interface RaceCarIdentity {name:string;slug:string;teamName:string;colour?:string;number?:number;image?:CardImage|null}
/** Owned data comes from the authorised frozen race snapshot; nearby identities expose no private attributes. */
export function raceDriverCard(id:string,identity?:RaceCarIdentity,owned?:FrozenDriver|null):DriverCardViewModel {
 const ownership=identity?{name:identity.teamName,accent:identity.colour??noTeamColour}:null;
 if(owned)return {...frozenDriverCard(owned,ownership),id,number:identity?.number};
 const name=identity?.name??'Driver '+id,names=name.trim().split(/\s+/),url=imageUrl(identity?.image);
 return {id,firstName:names.slice(0,-1).join(' '),surname:names.at(-1)??name,portrait:url?{url,position:identity?.image?.objectPosition}:null,
  ownership,attributes:{Pace:null,Racecraft:null,Tyres:null,Consistency:null,Technical:null},details:[],preferences:[],number:identity?.number};
}