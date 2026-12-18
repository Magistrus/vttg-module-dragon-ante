export type TheftKind='gold'|'card';
export type TheftEvent={seq:number;kind:TheftKind;victim:string;actor:string;amount:number;at:number};
export type TheftCursor={room:string;player:string;seq:number};
type TheftSnapshot={code:string;theftSequence?:number;theftEvents?:TheftEvent[]};
export function theftSoundBatch(game:TheftSnapshot,me:string,previous:TheftCursor|null,now:number){
 const cursor={room:game.code,player:me,seq:game.theftSequence||0};
 // Joining, reloading, switching accounts or receiving a reset never replays history.
 if(!previous||previous.room!==cursor.room||previous.player!==me||cursor.seq<previous.seq)return {cursor,events:[] as TheftEvent[]};
 const latest=new Map<TheftKind,TheftEvent>();
 for(const event of game.theftEvents||[])if(event.seq>previous.seq&&event.seq<=cursor.seq&&event.victim===me&&event.amount>0&&event.at>=now-15000&&event.at<=now+5000)latest.set(event.kind,event);
 return {cursor,events:[...latest.values()].sort((a,b)=>a.seq-b.seq)};
}
export type VictoryCursor={room:string;player:string;result:string|null};
export type VictoryEvent={room:string;player:string;result:string};
type VictorySnapshot={code:string;lastGambit?:{id:string;winners:{id:string}[]}|null};
export function victorySoundEvent(game:VictorySnapshot,me:string,previous:VictoryCursor|null){const result=game.lastGambit,cursor:VictoryCursor={room:game.code,player:me,result:result?.id||null};const fresh=!!previous&&previous.room===game.code&&previous.player===me&&previous.result!==cursor.result;const event:VictoryEvent|null=fresh&&result?.winners.some(p=>p.id===me)?{room:game.code,player:me,result:result.id}:null;return {cursor,event}}
export type GameSoundKind='turn'|'victory'|TheftKind;

type Note={offset:number;frequency:number;duration:number;wave:OscillatorType;volume?:number;attack?:number};
export function gameSoundNotes(kind:GameSoundKind):Note[]{
 if(kind==='victory')return [
  ...[[0,392,.10],[.13,392,.10],[.26,523.25,.17],[.47,659.25,.17],[.68,783.99,.25],[.98,1046.5,.52]].flatMap(([offset,frequency,duration])=>[
   {offset,frequency,duration,wave:'triangle' as const,volume:.06,attack:.014},
   {offset,frequency,duration,wave:'sawtooth' as const,volume:.012,attack:.02}
  ]),
  ...[523.25,659.25,783.99].map(frequency=>({offset:.98,frequency,duration:.52,wave:'triangle' as const,volume:.018,attack:.025}))
 ];
 if(kind==='gold')return [0,.13].flatMap((offset,strike)=>[
  {offset,frequency:2450,duration:.52,wave:'sine' as const,volume:.045,attack:.002},
  {offset,frequency:3673,duration:.32,wave:'sine' as const,volume:.026,attack:.001},
  {offset,frequency:5189,duration:.20,wave:'sine' as const,volume:.015,attack:.001},
  {offset,frequency:7280,duration:.09,wave:'sine' as const,volume:.008,attack:.001}
 ].map(note=>({...note,frequency:note.frequency*(strike?1.035:1),volume:note.volume*(strike?.65:1)})));
 if(kind==='card')return [{offset:0,frequency:220,duration:.07,wave:'square'},{offset:.11,frequency:330,duration:.07,wave:'triangle'},{offset:.23,frequency:165,duration:.15,wave:'triangle'}];
 return [{offset:0,frequency:660,duration:.18,wave:'sine'},{offset:.21,frequency:880,duration:.18,wave:'sine'}];
}
export function scheduleGameSound(ctx:AudioContext,kind:GameSoundKind,after=0){
 const start=Math.max(ctx.currentTime+.01,after);
 const notes=gameSoundNotes(kind);
 for(const note of notes){const tone=ctx.createOscillator(),gain=ctx.createGain();tone.type=note.wave;tone.frequency.value=note.frequency;gain.gain.setValueAtTime(.001,start+note.offset);gain.gain.exponentialRampToValueAtTime(note.volume??(kind==='turn'?.095:.065),start+note.offset+(note.attack??.012));gain.gain.exponentialRampToValueAtTime(.001,start+note.offset+note.duration);tone.connect(gain);gain.connect(ctx.destination);tone.start(start+note.offset);tone.stop(start+note.offset+note.duration+.01);tone.onended=()=>{tone.disconnect();gain.disconnect()};}
 return start+Math.max(...notes.map(note=>note.offset+note.duration))+.12;
}
