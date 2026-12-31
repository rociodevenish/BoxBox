import type {PublicState} from './race-session';
import type {PublicDriverIdentity} from '../ui/timing/public-classification.model';
export type PublicCar=PublicState['classification'][number];
/** Where a car is in the race, as the public timing snapshot reports it. */
export type PitState='on-track'|'in-pit-lane'|'retired';
/** Stripe for a team outside the authored constructors. */
export const noTeamColour='var(--color-border)';
/** Laboratory drivers have no authored identity, so they keep the label of their entry. */
export const entryName=(id:string)=>'Driver '+Number(id.slice(-2));
export const carName=(car:PublicCar)=>car.code===undefined?entryName(car.driverId):car.name;
export function timingDriver(car:PublicCar,teamName:string):PublicDriverIdentity {
 return {id:car.driverId,code:car.code??car.driverId.slice(-2),name:carName(car),team:{name:teamName,accent:car.colour??noTeamColour}};
}
