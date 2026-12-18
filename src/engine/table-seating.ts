type Seat={id:string;eliminated?:boolean};
/** The engine's left neighbour is the next active player in the original array. */
export function tableSeating<T extends Seat>(players:T[],me:string){
 const pivot=Math.max(0,players.findIndex(p=>p.id===me));
 const opponents=Array.from({length:Math.max(0,players.length-1)},(_,i)=>players[(pivot+i+1)%players.length]).filter(p=>!p.eliminated);
 return {opponents,left:opponents[0],right:opponents[opponents.length-1]};
}
export function seatSlots(count:number){
 const slots:Record<number,string[]>={1:['top'],2:['left','right'],3:['left','top','right'],4:['left','top-left','top-right','right'],5:['left','top-left','top','top-right','right']};
 return slots[count]||[];
}
