/**
 * A presentation-only circuit drawing for the race board. Points are a closed loop in a unit square
 * (x right, y up), starting at the start/finish line in the direction of travel. They are hand
 * authored, not traced from track art or survey data, and the simulation never reads them.
 */
export interface CircuitLayout {
 readonly trackId:string|null;
 readonly name:string;
 readonly version:string;
 readonly provenance:string;
 readonly loop:readonly (readonly [number,number])[];
 /** Entry and exit of a straight pit lane drawn beside the start/finish straight. */
 readonly pitLane:readonly [readonly [number,number],readonly [number,number]];
}

const authored='Hand-authored stylised outline for presentation; not to scale, not traced from imagery and not a simulation input.';

// Keyed by the track card's stable id, so adding a circuit is a data change only.
const layouts:Record<string,CircuitLayout>={
 'track-monza':{trackId:'track-monza',name:'Monza',version:'race-board-layouts-v1',provenance:authored,
  loop:[[.3,.1],[.7,.1],[.74,.12],[.77,.09],[.81,.11],[.9,.2],[.95,.35],[.95,.44],[.92,.47],[.95,.5],[.93,.62],[.88,.68],[.82,.7],[.78,.76],[.6,.82],[.5,.85],[.46,.82],[.42,.86],[.38,.84],[.2,.78],[.08,.65],[.05,.45],[.07,.25],[.15,.13]],
  pitLane:[[.28,.16],[.68,.16]]},
};

/** The same rounded outline for every circuit without an authored layout. */
export const genericLayout:CircuitLayout={trackId:null,name:'generic',version:'race-board-layouts-v1',provenance:'Generic stylised outline used for every circuit without an authored layout; it does not represent the real circuit.',
 loop:[[.3,.15],[.7,.15],[.82,.18],[.9,.28],[.92,.5],[.9,.72],[.82,.82],[.7,.85],[.3,.85],[.18,.82],[.1,.72],[.08,.5],[.1,.28],[.18,.18]],
 pitLane:[[.3,.22],[.7,.22]]};

export const circuitLayout=(trackId:string|null|undefined):CircuitLayout=>(trackId&&layouts[trackId])||genericLayout;
