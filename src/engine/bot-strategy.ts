import {cardById} from './cards';
import {cardActivation} from './card-activation';
import {matching,eligible,strength,cardStrength,type Game,type Player,type Choice} from './engine';
const colors=['black','blue','green','red','white','brass','bronze','copper','gold','silver','mortal'];
const opponents=(g:Game,p:Player)=>g.players.filter(o=>o.id!==p.id&&!o.eliminated);
const weak=(g:Game)=>g.delayed.some(t=>t.kind==='druid');
const count=(ids:string[],value:number)=>ids.filter(id=>cardById(id).strength===value).length;
const byScore=<T>(items:T[],score:(item:T)=>number)=>items.map(item=>({item,score:score(item)})).sort((a,b)=>b.score-a.score).map(x=>x.item);
function roundsLeft(g:Game){return Math.max(0,(g.delayed.some(t=>t.kind==='warlord')?4:3)-g.round)}
// Read only this player's hand, face-up flights/stakes, public balances and pile counts.
export function botKeepValue(g:Game,p:Player,id:string){
 const c=cardById(id),hand=p.hand.filter(x=>x!==id),ranks=count([...p.flight,...hand],c.strength),ghost={...p,flight:[id]};
 let synergy=ranks>=2?25:ranks===1?9:0;
 for(const color of colors)if(matching(g,ghost,color).length){const n=matching(g,{...p,flight:[...p.flight,...hand]},color).length;synergy=Math.max(synergy,n>=2?24:n===1?8:0)}
 return c.strength*.8+synergy+(c.kind==='mortal'?3:0);
}
function abilityValue(g:Game,p:Player,id:string):number{
 const c=cardById(id),others=opponents(g,p),cash=(n:number)=>others.reduce((s,o)=>s+Math.min(n,o.gold),0),draw=(n:number)=>Math.min(n,10-p.hand.length+Number(p.hand.includes(id)),g.deck.length+g.discard.length)*3;
 const key=c.standard?c.color:id;
 switch(key){
 case 'black':return Math.min(3,g.pot)*2;
 case 'Black Raider':return (Math.min(1,g.pot)+others.reduce((s,o,i)=>s+Math.min(i+2,o.gold),0))*2;
 case 'blue':case 'Blue Overlord':return cash(c.standard?1:2)*2;
 case 'white':{const m=Math.min(...others.map(o=>strength(g,o)));return Math.max(0,...others.filter(o=>strength(g,o)===m).map(o=>Math.min(2,o.gold)))*2}
 case 'White Hunter':{const m=Math.min(...others.map(o=>strength(g,o)));return others.filter(o=>strength(g,o)===m).reduce((s,o)=>s+Math.min(3,o.gold)*2,0)}
 case 'red':case 'Red Destroyer':return Math.max(0,...others.map(o=>Math.min(c.standard?1:10,o.gold)*2+(o.hand.length?4:0)));
 case 'green':case 'brass':return 6;
 case 'Green Schemer':case 'Brass Sultan':return 10;
 case 'bronze':case 'Bronze Warlord':return Math.min(2,g.antes.length)*4;
 case 'gold':case 'Gold Monarch':return draw(p.flight.filter(x=>cardById(x).kind==='good').length+Number(!p.flight.includes(id)))-(key==='Gold Monarch'?others.length*1.5:0);
 case 'silver':case 'Silver Seer':return (p.flight.some(x=>cardById(x).kind==='good')||c.kind==='good'?draw(1):0)+(key==='Silver Seer'?4:0);
 case 'copper':return 1;
 case 'Thief':return Math.min(7,g.pot)*2-(g.pot<7?5:0);
 case 'Fool':return draw(others.filter(o=>strength(g,o)>strength(g,p)).length);
 case 'Archmage':return roundsLeft(g)*5;
 case 'Druid':return strength(g,p)<=Math.min(...others.filter(eligible).map(o=>strength(g,o)))?12:-15;
 case 'Dragonslayer':return others.some(o=>o.flight.some(x=>cardById(x).kind!=='mortal'&&cardById(x).strength<8))?8:0;
 case 'Queen':return others.filter(o=>o.flight.some(x=>cardById(x).kind==='good')&&o.flight.some(x=>cardById(x).kind==='evil')).reduce((s,o)=>s+Math.min(5,o.gold)*2+(o.hand.length?4:0),0);
 case 'Merchant Prince':return 3+others.filter(o=>o.hand.length<=1).length*5;
 case 'Prophet':return Math.max(0,...p.hand.filter(x=>cardById(x).kind!=='mortal').map(x=>abilityValue(g,p,x)));
 case 'Princess':return Math.min(20,p.flight.filter(x=>cardById(x).kind==='good').reduce((s,x)=>s+Math.max(0,abilityValue(g,p,x)),0));
 case 'Sorcerer':return 6;
 case 'Kobold':case 'Illusionist':return 2;
 default:return 0;
 }
}
export function botPlayScore(g:Game,p:Player,id:string,replace?:string,forced?:boolean){
 const triggers=forced??cardActivation(g,p,id).triggers,after={...p,flight:[...p.flight.filter(x=>x!==replace&&x!==id),id],hand:p.hand.filter(x=>x!==id)};
 const replacing=triggers&&(id==='Sorcerer'||cardById(id).standard&&cardById(id).color==='copper');
 if(replacing)after.flight=after.flight.filter(x=>x!==id);
 const projected={...g,wildcards:triggers&&id==='Wyrmpriest'?[...g.wildcards,id]:g.wildcards,delayed:[...g.delayed,...(triggers&&['Dracolich','Dragonrider'].includes(id)?[{type:'delayed',actor:p.id,source:id,kind:id==='Dracolich'?'dracolich':'rider'}]:[])]};
 const weakest=weak(g)||triggers&&id==='Druid',economicWeight=g.victoryRule==='largest-stock'?1.15:1,direction=weakest?-1.5:g.victoryRule==='largest-stock'?1.15:1.4;
 let score=direction*(strength(projected,after,true)-strength(g,p,true)+(replacing?5:0))+(triggers?abilityValue(projected,after,id)*economicWeight:0);
 if(!eligible(after))score-=350;
 const future=roundsLeft(g),potential=future?1:0,paid=g.rewards[p.id],remaining={...after,flight:after.hand};
 for(const color of colors){
  if(paid?.colors.includes(color))continue;
  const before=matching(g,p,color),group=matching(projected,after,color),available=matching(projected,remaining,color).length;
  if(group.length>=3&&before.length<3){const rank=group.map(x=>cardStrength(projected,after,x,false)).sort((a,b)=>b-a)[1];score+=55+opponents(g,p).reduce((s,o)=>s+Math.min(rank,o.gold)*2,0);}
  else if(group.length===2&&available>=1)score+=potential*24;
  else if(group.length===1&&available>=2&&future>=2)score+=36;
  if(before.length===2&&group.length<2)score-=18;
  if(before.length>=3&&group.length<3){const rank=before.map(x=>cardById(x).strength).sort((a,b)=>b-a)[1];score-=55+opponents(g,p).reduce((s,o)=>s+Math.min(rank,o.gold)*2,0);}
 }
 for(const rank of new Set(after.flight.map(x=>cardStrength(projected,after,x,false)))){
  if(paid?.strengths.includes(rank))continue;
  const before=p.flight.filter(x=>cardStrength(g,p,x,false)===rank).length,n=after.flight.filter(x=>cardStrength(projected,after,x,false)===rank).length,available=count(after.hand,rank);
  if(before>=3&&n<3)score-=55+Math.min(rank,g.pot)*2;
  if(before===2&&n<2)score-=18;
  if(n>=3&&before<3)score+=55+Math.min(rank,g.pot)*2+(g.pot>rank?Math.min(2,g.antes.length)*4:0);
  else if(n===2&&available>=1)score+=potential*26;
  else if(n===1&&available>=2&&future>=2)score+=38;
 }
 return score;
}
export function chooseBotPlay(g:Game,p:Player){return byScore(p.hand,id=>botPlayScore(g,p,id))[0]}
export function chooseBotAnte(g:Game,p:Player){return byScore(p.hand,id=>-cardById(id).strength*.8-botKeepValue(g,p,id))[0]}
export function chooseBotValues(g:Game,p:Player,c:Choice):string[]{
 const t=c.handler,available=c.options.map(o=>o.value),cards=c.options.filter(o=>o.card),best=(score:(id:string)=>number)=>byScore(available,score)[0];
 const handBest=()=>byScore(cards,o=>botKeepValue(g,p,o.card!))[0]?.value;
 let value:string|undefined;
 switch(t.type){
 case 'blue':value='take';break;
 case 'opponent':case 'brassTarget':value=best(id=>{const o=g.players.find(o=>o.id===id);return o?Math.min(Number(t.amount)||5,o.gold)*2+(t.red&&o.hand.length?4:0):0});break;
 case 'seer':case 'strengthPick':case 'bronzeKeep':case 'bronzePick':value=handBest();break;
 case 'thiefDiscard':value=best(id=>-botKeepValue(g,p,id));break;
 case 'kobold':return c.options.filter(o=>o.card&&botKeepValue(g,p,o.card)<8).slice(0,c.max).map(o=>o.value);
 case 'demand':{const card=byScore(cards,o=>-botKeepValue(g,p,o.card!))[0];value=card&&(p.gold<=5||botKeepValue(g,p,card.card!)<10||g.players.find(o=>o.id===t.recipient)?.hand.length===10)?card.value:'pay';break;}
 case 'sorcerer':case 'wyrmling':case 'illusion':{const baseline=t.source?botPlayScore(g,p,t.source,t.source,false):0;value=best(id=>id==='skip'?baseline:botPlayScore(g,p,id,t.source,true));break;}
 case 'trickster':value=best(id=>{const after={...p,flight:p.flight.filter(x=>x!==id)};return (weak(g)?1:-1)*cardById(id).strength+(eligible(p)?0:eligible(after)?350:0)-colors.reduce((s,color)=>s+(matching(g,p,color).includes(id)&&matching(g,p,color).length>=2?25:0),0)});break;
 case 'slay':value=best(id=>{const owner=g.players.find(o=>o.flight.includes(id));if(!owner)return -1000;const after={...owner,flight:owner.flight.filter(x=>x!==id)},delta=strength(g,after,true)-strength(g,owner,true);return (owner.id===p.id?1:-.8)*(weak(g)?-1:1)*delta+(owner.id===p.id&&!eligible(owner)&&eligible(after)?350:0)-(owner.id===p.id?colors.reduce((s,color)=>s+(matching(g,owner,color).includes(id)&&matching(g,owner,color).length>=2?30:0),0):0)});break;
 case 'prophet':value=best(id=>id==='skip'?0:abilityValue(g,p,id));break;
 case 'princess':value=best(id=>id==='skip'?0:abilityValue(g,p,id));break;
 case 'optionalPower':value=abilityValue(g,p,t.source!)>=0?'yes':'skip';break;
 case 'sleight':case 'insight':value='yes';break;
 case 'gambler':value=cardById(t.first as string).strength>7?'second':'skip';break;
 case 'negotiate':value='skip';break;
 case 'joker':case 'colorReward':value=best(color=>color==='skip'?-1:matching(g,p,color).map(x=>cardById(x).strength).sort((a,b)=>b-a)[1]||0);break;
 default:if(c.min===0)return [];value=handBest()||available[0];
 }
 if(value&&available.includes(value)&&c.min<=1)return [value];
 return [...cards.sort((a,b)=>botKeepValue(g,p,b.card!)-botKeepValue(g,p,a.card!)).map(o=>o.value),...available.filter(id=>!cards.some(o=>o.value===id))].slice(0,c.min);
}
