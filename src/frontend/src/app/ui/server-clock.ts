import {apiUrl} from '../api-url';

/**
 * Server clock minus device clock in ms, from the timeline position read, or from the race snapshot when no
 * timeline is playing yet, as during the opening; null when the server cannot be reached.
 */
export async function measureServerSkew(sessionId:string):Promise<number|null>{
 for(const path of ['/api/lobbies/'+sessionId+'/phase-timeline','/api/sessions/'+sessionId]){
  try{
   const sent=Date.now();const response=await fetch(apiUrl(path));if(!response.ok)continue;
   const position=await response.json() as {serverTimeUtc?:string|null};
   if(position.serverTimeUtc)return Date.parse(position.serverTimeUtc)-(sent+Date.now())/2;
  }catch{/* Try the next source. */}
 }
 return null;
}

/** Offset into a shared playback that started at startsAtUtc; a host pause freezes it at pausedAtUtc. */
export const sharedOffset=(startsAtUtc:string,pausedAtUtc:string|null|undefined,deviceNow:number,skewMs:number)=>
 (pausedAtUtc?Date.parse(pausedAtUtc):deviceNow+skewMs)-Date.parse(startsAtUtc);
