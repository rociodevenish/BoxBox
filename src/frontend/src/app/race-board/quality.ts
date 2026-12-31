export type BoardQuality='full'|'reduced'|'fallback';

/**
 * Frame-interval limits for the race board, from the S17 household-device measurements: headless software
 * rendering holds a 33 ms median at 1920x1080, so a 30 fps screen keeps full graphics. A median above
 * `reducedAboveMs` halves render resolution and drops easing; still above `fallbackAboveMs` the scene gives way to
 * the car list.
 */
export const qualityLimits={warmUpMs:1000,windowMs:2000,minFrames:8,reducedAboveMs:45,fallbackAboveMs:100} as const;

/** Steps the board's graphics down, never back up, so a screen near a limit does not flicker between tiers. */
export class QualityGovernor {
 quality:BoardQuality='full';
 private windowStart:number|null=null;private last:number|null=null;private intervals:number[]=[];
 constructor(private readonly startedAt:number){}
 /** Records one rendered frame; returns the new tier when this frame changes it. */
 frame(now:number):BoardQuality|null{
  if(this.quality==='fallback')return null;
  if(now-this.startedAt<qualityLimits.warmUpMs){this.last=now;return null;}
  if(this.last!==null)this.intervals.push(now-this.last);
  this.last=now;this.windowStart??=now;
  if(now-this.windowStart<qualityLimits.windowMs||this.intervals.length<qualityLimits.minFrames)return null;
  const sorted=[...this.intervals].sort((a,b)=>a-b),median=sorted[Math.floor(sorted.length/2)];
  this.intervals=[];this.windowStart=now;
  const next=this.quality==='full'?(median>qualityLimits.fallbackAboveMs?'fallback':median>qualityLimits.reducedAboveMs?'reduced':null)
   :median>qualityLimits.fallbackAboveMs?'fallback':null;
  if(next)this.quality=next;
  return next;
 }
}
