type Seat={id:string;strength:number;eliminated?:boolean;flight:string[]};
export function flightHighlight(players:Seat[],delayed:{type?:string;kind?:unknown}[]){
 const weakest=delayed.some(t=>t.kind==='druid'),active=players.filter(p=>!p.eliminated);
 if(!active.some(p=>p.flight.length))return {weakest,ids:[] as string[]};
 const target=(weakest?Math.min:Math.max)(...active.map(p=>p.strength));
 return {weakest,ids:active.filter(p=>p.strength===target).map(p=>p.id)};
}
