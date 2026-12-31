import {apiUrl} from '../api-url';

/** Server clock minus device clock in ms, from the timeline position read; null when the server cannot be reached. */
export async function measureServerSkew(sessionId:string):Promise<number|null>{
 try{
  const sent=Date.now();const response=await fetch(apiUrl('/api/lobbies/'+sessionId+'/phase-timeline'));if(!response.ok)return null;
  const position=await response.json() as {serverTimeUtc:string};
  return Date.parse(position.serverTimeUtc)-(sent+Date.now())/2;
 }catch{return null;}
}

/** Offset into a shared playback that started at startsAtUtc; a host pause freezes it at pausedAtUtc. */
export const sharedOffset=(startsAtUtc:string,pausedAtUtc:string|null|undefined,deviceNow:number,skewMs:number)=>
 (pausedAtUtc?Date.parse(pausedAtUtc):deviceNow+skewMs)-Date.parse(startsAtUtc);
