import type {PhaseTimeline} from '../ui/phase-timeline';

export type HighlightKind='start'|'overtake'|'pit'|'retirement'|'incident'|'safety-car'|'weather'|'busy'|'quiet';
/** One moment the board points at; a start lists its cars in grid order. `atMs` is on the playback clock; `lap` is race distance, kept apart from it. */
export interface Highlight {id:string;kind:HighlightKind;atMs:number;lap:number|null;cars:readonly string[];text:string}
/**
 * The highlights of one committed outcome, keyed so the same outcome is never queued twice. Reels sharing a `clock`
 * play on one playback clock, as when a phase queues behind one still playing. A reel bound to a Phase Timeline
 * follows that playback's shared server clock from `startsAtUtc`, holds at `pausedAtUtc` and ends when it ends;
 * a reel without `startsAtUtc` plays on this screen's clock from when it is first seen.
 */
export interface HighlightReel {key:string;clock:string;durationMs:number;timelineBound:boolean;startsAtUtc:string|null;pausedAtUtc:string|null;highlights:readonly Highlight[]}
/** `startsAtUtc` is the server time the opening was committed; older saved openings have none. */
export interface OpeningResult {version:string;startsAtUtc?:string|null;cars:readonly {entryId:string;name:string;gridPosition:number;position:number;positionsGained:number}[]}

/** Most highlights one phase shows; anything denser is summarised so playback stays bounded. */
export const maxHighlights=6;
const openingMs=4000;
const labels:Record<HighlightKind,string>={start:'Start',overtake:'Pass',pit:'Pit stop',retirement:'Retirement',incident:'Incident','safety-car':'Safety Car',weather:'Weather',busy:'Busy phase',quiet:'Quiet phase'};
// Disruption outranks position changes when a phase has more moments than it can show.
const priority:Partial<Record<HighlightKind,number>>={'safety-car':0,weather:1,retirement:2,incident:3,pit:4,overtake:5};

/** The DOM line for a highlight; the board shows the same words whether it plays, skips or replays. */
export const highlightLine=(highlight:Highlight)=>(highlight.lap?'Lap '+highlight.lap+' · ':'')+labels[highlight.kind]+' · '+highlight.text;

/**
 * The automatic start, from the recorded grid and the opening boundary order. Its version alone is not unique, so the
 * race's session keys it. It plays on the shared server clock from when the opening was committed, so a reload resumes it.
 */
export function openingReel(sessionId:string,opening:OpeningResult):HighlightReel{
 const key='opening:'+sessionId+':'+opening.version;
 const order=[...opening.cars].sort((a,b)=>a.position-b.position),leader=order[0];
 const gainer=[...order].sort((a,b)=>b.positionsGained-a.positionsGained||a.position-b.position)[0];
 const text='Lights out · '+leader.name+' leads from grid '+leader.gridPosition+(gainer&&gainer.positionsGained>0?' · '+gainer.name+' gains '+gainer.positionsGained:'');
 return {key,clock:key,durationMs:openingMs,timelineBound:false,startsAtUtc:opening.startsAtUtc??null,pausedAtUtc:null,highlights:[{id:key,kind:'start',atMs:0,lap:null,cars:[...order].sort((a,b)=>a.gridPosition-b.gridPosition).map(car=>car.entryId),text}]};
}

/**
 * Picks a phase's supported moments from its timeline, summarising a dense phase and describing a quiet one. The
 * first lap names the clock because a host pause moves startsAtUtc and a queued phase appends to the same timeline.
 */
export function timelineReel(sessionId:string,timeline:PhaseTimeline):HighlightReel{
 const clock='timeline:'+sessionId+':'+(timeline.laps[0]??0),key=clock+':'+timeline.events.length,end=Math.max(0,timeline.durationMs-1);
 const moments=timeline.events.map((event,index)=>({event,index})).filter(({event})=>event.kind in priority);
 const kept=new Set([...moments].sort((a,b)=>priority[a.event.kind as HighlightKind]!-priority[b.event.kind as HighlightKind]!||a.index-b.index).slice(0,maxHighlights).map(moment=>moment.index));
 const highlights:Highlight[]=moments.filter(moment=>kept.has(moment.index)).map(({event,index})=>({id:clock+':'+index,kind:event.kind as HighlightKind,atMs:event.atMs,lap:event.lap,cars:event.cars,text:event.text}));
 const laps=timeline.laps.length?(timeline.laps.length>1?'laps '+timeline.laps[0]+'–'+timeline.laps[timeline.laps.length-1]:'lap '+timeline.laps[0]):'this phase';
 if(!moments.length)highlights.push({id:key+':quiet',kind:'quiet',atMs:0,lap:null,cars:[],text:'No passes, stops or disruption over '+laps});
 else if(moments.length>kept.size)highlights.push({id:key+':busy',kind:'busy',atMs:end,lap:null,cars:[],text:(moments.length-kept.size)+' more moments over '+laps+' in the phase feed'});
 return {key,clock,durationMs:timeline.durationMs,timelineBound:true,startsAtUtc:timeline.startsAtUtc,pausedAtUtc:timeline.pausedAtUtc??null,highlights};
}
