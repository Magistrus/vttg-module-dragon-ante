import { specials, standards, cardById } from './cards';
import {parseDeckOptions,traditionalSpecials,type DeckOptions} from './deck-options';
import {cardActivation} from './card-activation';
import {startingGoldFor,parseVictoryRule,type VictoryRule} from './table-rules';
import {playerSkills,skillById,type PlayerSkillId} from './player-skills';
import type {TheftEvent,TheftKind} from './game-sounds';
export type Player={skill?:PlayerSkillId;jokerUsed?:boolean;jokerCard?:string;jokerColor?:string;timeoutStreak?:number;eliminatedReason?:'timeouts';eliminated?:boolean;eliminatedAt?:number;isBot?:boolean;accountId?:string;id:string;name:string;hand:string[];flight:string[];gold:number;debt:number;ante:string|null;bonus:number;archmage:boolean};
export type Option={value:string;label:string;card?:string};
export type Choice={previewCards?:string[];previewOwner?:string;id:string;player:string;title:string;description:string;options:Option[];min:number;max:number;handler:Task};
export type Task={type:string;actor:string;source?:string;ability?:string;[key:string]:any};
export type GambitResult={victoryRule?:VictoryRule;matchWinningStock?:number;balanceChanges?:{id:string;name:string;gold:number;change:number|null;bankGold:number}[];flights?:{id:string;name:string;strength:number;cards:string[]}[];reserveRedistributed?:boolean;eliminated?:{id:string;name:string}[];id:string;number:number;winners:{id:string;name:string;strength:number}[];bank:number;payouts:{id:string;name:string;gold:number}[];emptyBank:boolean;priest:boolean;weakest:boolean;finished:boolean;matchWinners?:{id:string;name:string}[]};
export type ColorFlightEvent={id:string;player:string;name:string;color:string;label:string;reward:number;gambit:number;at:number};
export type Game={victoryRule?:VictoryRule;deckOptions?:DeckOptions;includedSpecials?:string[];deckPreparation?:{stage:'draft'|'reveal';picks:{player:string;card:string}[];ready:string[]};cardRulesVersion?:1;skillsEnabled?:boolean;negotiationRound?:string;nextRoundLeader?:string;colorFlightEvents?:ColorFlightEvent[];gambitOpeningGold?:Record<string,number>;theftSequence?:number;theftEvents?:TheftEvent[];startingGold?:number;creationFee?:number;publicTable?:{createdAt:number;startsAt:number;startedAt?:number;closedReason?:string};lastAnteTie?:{id:string;gambit:number;attempt:number;cards:{card:string;owner:string}[]};roundPass?:number;roundKeepsLeader?:boolean;roundLeader?:string;gambitLeader?:string;stakeDisplay?:{card:string;owner:string}[];lastGambit?:GambitResult;training?:boolean;botActionKey?:string;botReadyAt?:number|null;createRequestId?:string;turnSeconds?:number;deadlineAt?:number|null;clockKey?:string|null;anteAttempt?:number;mutationId?:string;winnerIds?:string[];economy?:{matchId:string;buyIn:number;settled:boolean};code:string;mode:'full'|'special';host:string;players:Player[];phase:'lobby'|'deck'|'skills'|'ante'|'play'|'effect'|'scoring'|'result'|'finished';deck:string[];discard:string[];antes:string[];pot:number;hole:number;gambit:number;round:number;leader:number;turn:number;played:{p:number;card:string}[];log:string[];effect:string|null;activated:string[];winner:string|null;revision:number;engineVersion?:number;queue:Task[];pending:Choice|null;delayed:Task[];wildcards:string[];rewards:Record<string,{colors:string[];strengths:number[]}>;scoring:boolean;revealed:string[];chainStates:string[]};
const colors=['black','blue','green','red','white','brass','bronze','copper','gold','silver','mortal'];
const colorNames:Record<string,string>={black:'чёрных драконов',blue:'синих драконов',green:'зелёных драконов',red:'красных драконов',white:'белых драконов',brass:'латунных драконов',bronze:'бронзовых драконов',copper:'медных драконов',gold:'золотых драконов',silver:'серебряных драконов',mortal:'смертных'};
export const shuffle=<T,>(input:T[]):T[]=>{const a=[...input];for(let i=a.length-1;i>0;i--){const j=crypto.getRandomValues(new Uint32Array(1))[0]%(i+1);[a[i],a[j]]=[a[j],a[i]]}return a};
export const player=(id:string,name:string):Player=>({id,name,hand:[],flight:[],gold:0,debt:0,ante:null,bonus:0,archmage:false});
export function createGame(code:string,mode:'full'|'special',id:string,name:string):Game{return {cardRulesVersion:1,code,mode,host:id,players:[player(id,name)],phase:'lobby',deck:[],discard:[],antes:[],pot:0,hole:0,gambit:1,round:1,leader:0,turn:0,played:[],log:['Стол открыт. Пригласите друзей.'],effect:null,activated:[],winner:null,revision:0,engineVersion:2,queue:[],pending:null,delayed:[],wildcards:[],rewards:{},scoring:false,revealed:[],chainStates:[]}}
export function log(g:Game,s:string){g.log.push(s);g.log=g.log.slice(-200)}
export const hasSkill=(g:Game,p:Player,id:PlayerSkillId)=>!!g.skillsEnabled&&!p.eliminated&&p.skill===id;
export const activePlayers=(g:Game)=>g.players.filter(p=>!p.eliminated);
const person=(g:Game,id:string)=>{const p=g.players.find(p=>p.id===id);if(!p)throw Error('Игрок не найден.');if(p.eliminated)throw Error('Игрок выбыл из партии.');return p};
const index=(g:Game,id:string)=>g.players.findIndex(p=>p.id===id);
const around=(g:Game,id:string,include=false)=>{const i=index(g,id);return Array.from({length:g.players.length-(include?0:1)},(_,n)=>g.players[(i+n+(include?0:1))%g.players.length]).filter(p=>!p.eliminated)};
const physicalOwner=(g:Game,id:string)=>activePlayers(g).find(p=>p.flight.includes(id));
const printed=(id:string)=>cardById(id).strength;
const active=(g:Game,kind:string)=>g.delayed.some(t=>t.kind===kind);
const isMixed=(p:Player)=>p.flight.some(id=>cardById(id).kind==='good')&&p.flight.some(id=>cardById(id).kind==='evil');
function top(g:Game):string|undefined{if(!g.deck.length&&g.discard.length){g.deck=shuffle(g.discard);g.discard=[];log(g,'Сброс перемешан в новую колоду.')}return g.deck.pop()}
function cardsAmount(n:number){const tail=n%100,last=n%10;return n+' '+(tail>=11&&tail<=14?'карт':last===1?'карту':last>=2&&last<=4?'карты':'карт')}
export function draw(g:Game,p:Player,n:number,reason:string|null=''){if(p.eliminated)return 0;let drawn=0;for(let i=0;i<n&&p.hand.length<10;i++){const c=top(g);if(!c)break;p.hand.push(c);drawn++}if(drawn&&reason!==null)log(g,p.name+' получает '+cardsAmount(drawn)+' из колоды'+(reason?' ('+reason+')':'')+'.');return drawn}
function transferAmount(g:Game,p:Player,n:number,to?:Player){return to&&n>=2&&hasSkill(g,p,'cheat')?n-1:n}
export function pay(g:Game,p:Player,n:number,to?:Player){if(p.eliminated||to?.eliminated)throw Error('Выбывший игрок не участвует в выплатах.');if(to?.id===p.id)return 0;const quoted=n;n=transferAmount(g,p,n,to);if(n<quoted)log(g,p.name+' использует «Обман»: платёж игроку '+to!.name+' уменьшен с '+quoted+' до '+n+'.');const paid=Math.min(p.gold,n);p.gold-=paid;p.debt+=n-paid;if(to)to.gold+=paid;else g.pot+=paid;log(g,p.name+' платит '+paid+' золота '+(to?'игроку '+to.name:'в банк')+(n>paid?' (ещё '+(n-paid)+' в яму)':'')+'.');return paid}
function recordTheft(g:Game,kind:TheftKind,victim:Player,actor:Player,amount:number){if(amount<=0||victim.id===actor.id)return;const seq=(g.theftSequence||0)+1;g.theftSequence=seq;g.theftEvents=[...(g.theftEvents||[]),{seq,kind,victim:victim.id,actor:actor.id,amount,at:Date.now()}].slice(-128)}
function stealGold(g:Game,victim:Player,amount:number,actor:Player){const paid=pay(g,victim,amount,actor);recordTheft(g,'gold',victim,actor,paid);return paid}
function stealPot(g:Game,p:Player,n:number,extra=true){const paid=Math.min(g.pot,n);g.pot-=paid;p.gold+=paid;if(paid)log(g,p.name+' забирает '+paid+' золота из банка.');if(paid&&extra&&g.pot>=2&&hasSkill(g,p,'sleight'))put(g,{type:'sleight',actor:p.id});}
function takeRandom(g:Game,p:Player,other:Player){if(p.hand.length>=10||!other.hand.length)return;const i=crypto.getRandomValues(new Uint32Array(1))[0]%other.hand.length;p.hand.push(other.hand.splice(i,1)[0]);recordTheft(g,'card',other,p,1);log(g,p.name+' получает случайную карту из руки '+other.name+' (кража).');}
export function cardStrength(g:Game,p:Player,id:string,scoring=g.scoring){if(scoring&&g.delayed.some(t=>t.kind==='rider'&&t.source===id)){const dragons=p.flight.filter(x=>cardById(x).kind!=='mortal');return dragons.length?Math.min(...dragons.map(printed)):0}return printed(id)}
export function strength(g:Game,p:Player,scoring=g.scoring){return p.flight.reduce((s,id)=>s+cardStrength(g,p,id,scoring),0)+(scoring?2*p.flight.filter(id=>g.delayed.some(t=>t.kind==='dracolich'&&t.source===id)).length*p.flight.filter(id=>cardById(id).kind==='evil').length:0)}
export function eligible(p:Player){return !(p.flight.includes('Tiamat')&&p.flight.some(id=>cardById(id).kind==='good'))&&!(p.flight.includes('Bahamut')&&p.flight.some(id=>cardById(id).kind==='evil'))}
function nextLeader(g:Game,list:{p:number;card:string}[]){const live=list.filter(x=>!g.players[x.p].eliminated&&(g.players[x.p].flight.includes(x.card)||g.phase==='ante'));const unique=live.filter(x=>live.filter(y=>printed(y.card)===printed(x.card)).length===1).sort((a,b)=>printed(b.card)-printed(a.card));return unique[0]?.p??g.leader}
function put(g:Game,...tasks:Task[]){g.queue.unshift(...tasks)}
function option(id:string):Option{return {value:id,label:cardById(id).name+' · '+printed(id),card:id}}
function ask(g:Game,t:Task,title:string,options:Option[],description='',min=1,max=1){if(!options.length)return;g.pending={id:crypto.randomUUID(),player:t.actor,title,description,options,min,max:Math.min(max,options.length),handler:t};g.phase='effect';}
function oneOrAsk(g:Game,t:Task,title:string,options:Option[]){if(options.length===1)resolve(g,t,[options[0].value]);else if(options.length)ask(g,t,title,options)}
function updatePlayed(g:Game,old:string,replacement?:string,owner?:string){for(const p of g.played)if(p.card===old){if(replacement&&g.players[p.p].id===owner)p.card=replacement;else p.card=''}}
function replace(g:Game,p:Player,old:string,newId:string){const i=p.flight.indexOf(old);if(i<0)return false;p.flight[i]=newId;g.discard.push(old);updatePlayed(g,old,newId,p.id);log(g,'«'+cardById(old).name+'» заменён на «'+cardById(newId).name+'».');return true}
function power(g:Game,actor:string,source:string,ability=source){put(g,{type:'power',actor,source,ability})}
function delayed(g:Game,t:Task,kind:string){if(!g.delayed.some(x=>x.kind===kind&&x.actor===t.actor&&x.source===t.source))g.delayed.push({type:'delayed',actor:t.actor,source:t.source,kind})}
function completePurchase(g:Game,p:Player,c:string){const merchant=[...g.delayed].reverse().find(t=>t.kind==='merchant');const owner=merchant?(physicalOwner(g,merchant.source!)||person(g,merchant.actor)):undefined;const quoted=owner?.id===p.id?0:printed(c),cost=transferAmount(g,p,quoted,owner),paid=quoted?pay(g,p,quoted,owner):0;const count=draw(g,p,4-p.hand.length,null);log(g,p.name+' покупает '+cardsAmount(count)+' из колоды. Стоимость: '+cost+' зм.; оплачено '+paid+' зм.'+(cost>paid?' Ещё '+(cost-paid)+' зм. — обязательство перед ямой.':'')+(owner?' Получатель оплаты: '+owner.name+'.':' Оплата в общий банк.'));}
function buy(g:Game,p:Player){const c=top(g);if(!c){log(g,'Свободных карт нет: покупка пропущена.');return false}g.discard.push(c);log(g,p.name+' открывает для покупки «'+cardById(c).name+'» ('+printed(c)+').');if(hasSkill(g,p,'gambler'))ask(g,{type:'gambler',actor:p.id,first:c},'Профессия — игрок: открыть вторую карту?',[{value:'skip',label:'Оставить стоимость '+printed(c)+' зм.'},{value:'second',label:'Открыть вторую и принять её стоимость'}],'Вернуться к первой стоимости после открытия второй нельзя.');else completePurchase(g,p,c);return true}
function beginAntes(g:Game){g.phase='ante';g.gambitOpeningGold=Object.fromEntries(g.players.map(p=>[p.id,p.gold]));log(g,'Автоматическая игра началась. Выберите карту ставки.');}
export function selectSkill(g:Game,p:Player,id:string){if(!g.skillsEnabled||!['lobby','skills'].includes(g.phase)||p.eliminated||p.skill)throw Error('Способность выбирается один раз перед партией.');const skill=skillById(id);if(!skill)throw Error('Выберите допустимую спецспособность.');p.skill=skill.id;log(g,p.name+' выбирает спецспособность «'+skill.name+'».');if(g.phase==='skills'&&activePlayers(g).every(o=>o.skill))beginAntes(g);}
export function autoSelectSkills(g:Game){if(g.phase!=='skills')return;for(const p of activePlayers(g))if(!p.skill)selectSkill(g,p,shuffle([...playerSkills])[0].id);}
function dealOpening(g:Game){
 for(const p of g.players)draw(g,p,g.mode==='special'&&g.players.length>4?4:6,'начальная раздача');
 if(g.skillsEnabled&&!g.players.every(p=>p.skill)){g.phase='skills';log(g,'Выберите одну спецспособность из восьми. Она останется до конца партии.');}else beginAntes(g);
}
function composeDeck(g:Game){
 const method=g.deckOptions?.method||'random',picks=g.deckPreparation?.picks.map(p=>p.card)||[];
 const fixed=method==='traditional'?[...traditionalSpecials]:method==='druid'?['Druid']:method==='draft'?picks:[];
 g.includedSpecials=g.mode==='special'?specials.map(c=>c.id):[...fixed,...shuffle(specials.filter(c=>!fixed.includes(c.id))).slice(0,10-fixed.length).map(c=>c.id)];
 g.deck=shuffle([...(g.mode==='full'?standards.map(c=>c.id):[]),...g.includedSpecials]);
 if(g.deckOptions?.reveal){g.phase='deck';g.deckPreparation={stage:'reveal',picks:g.deckPreparation?.picks||[],ready:[]};log(g,'Покажите их: состав особых карт открыт всем игрокам. Ознакомьтесь с ним и подтвердите готовность.');}else dealOpening(g);
}
export function start(g:Game){
 if(g.phase!=='lobby'||g.players.length<2||g.players.length>6)throw Error('Для старта нужны 2–6 игроков.');
 const options=parseDeckOptions(g.mode,g.deckOptions),victoryRule=parseVictoryRule(g.victoryRule);
 delete g.startingGold;g.victoryRule=victoryRule;g.deckOptions=options;g.deck=[];g.includedSpecials=undefined;g.deckPreparation=undefined;
 for(const p of g.players){p.eliminated=false;p.eliminatedAt=undefined;p.eliminatedReason=undefined;p.timeoutStreak=0;p.jokerUsed=false;p.jokerCard=undefined;p.jokerColor=undefined;p.gold=startingGoldFor(g);p.hand=[];}
 if(options.method==='draft'){g.phase='deck';g.deckPreparation={stage:'draft',picks:[],ready:[]};log(g,'Выберите их: каждый игрок по очереди добавляет одну особую карту в колоду.');}else composeDeck(g);
}
export function pickDeckCard(g:Game,p:Player,id:string){
 const prep=g.deckPreparation;
 if(g.phase!=='deck'||prep?.stage!=='draft'||g.players[prep.picks.length]?.id!==p.id)throw Error('Сейчас другой игрок выбирает особую карту.');
 if(!specials.some(c=>c.id===id)||prep.picks.some(p=>p.card===id))throw Error('Выберите доступную особую карту.');
 prep.picks.push({player:p.id,card:id});log(g,p.name+' добавляет в колоду «'+cardById(id).name+'».');
 if(prep.picks.length===g.players.length)composeDeck(g);
}
export function readyDeck(g:Game,p:Player){
 const prep=g.deckPreparation;
 if(g.phase!=='deck'||prep?.stage!=='reveal'||!g.players.some(o=>o.id===p.id))throw Error('Сейчас нет показа состава колоды.');
 if(!prep.ready.includes(p.id))prep.ready.push(p.id);
 if(g.players.every(p=>prep.ready.includes(p.id)))dealOpening(g);
}
export function autoPrepareDeck(g:Game){
 const prep=g.deckPreparation;if(g.phase!=='deck'||!prep)return;
 if(prep.stage==='draft'){const p=g.players[prep.picks.length],card=shuffle(specials.filter(c=>!prep.picks.some(p=>p.card===c.id)))[0];log(g,'Время выбора '+p.name+' истекло: добавляется случайная особая карта.');pickDeckCard(g,p,card.id);}
 else{log(g,'Время просмотра состава колоды истекло. Начинаем раздачу.');for(const p of g.players)if(!prep.ready.includes(p.id))readyDeck(g,p);}
}
export function ante(g:Game,p:Player,id:string){if(p.eliminated)throw Error('Вы выбыли из партии и можете только наблюдать.');if(g.phase!=='ante'||p.ante)throw Error('Сейчас нельзя сделать эту ставку.');const i=p.hand.indexOf(id);if(i<0)throw Error('Карты нет в руке.');if(!g.gambitOpeningGold)g.gambitOpeningGold=Object.fromEntries(g.players.map(p=>[p.id,p.gold]));p.ante=p.hand.splice(i,1)[0];log(g,p.name+' выбрал карту ставки.');if(!activePlayers(g).every(p=>p.ante))return;const list=g.players.flatMap((p,i)=>p.eliminated?[]:[{p:i,card:p.ante!}]);const unique=list.filter(x=>list.filter(y=>printed(x.card)===printed(y.card)).length===1);if(!unique.length){g.lastAnteTie={id:crypto.randomUUID(),gambit:g.gambit,attempt:(g.anteAttempt||0)+1,cards:list.map(x=>({card:x.card,owner:g.players[x.p].id}))};g.discard.push(...list.map(x=>x.card));for(const p of activePlayers(g)){p.ante=null;draw(g,p,1,'замена карты ставки при ничьей')}g.anteAttempt=(g.anteAttempt||0)+1;log(g,'Все значения карт ставки повторяются: лидера нет. Карты ставки ушли в сброс, каждый получил замену. Золото не списывается. Выберите карты ставки снова.');return}g.antes=list.map(x=>x.card);g.stakeDisplay=list.map(x=>({card:x.card,owner:g.players[x.p].id}));const cost=Math.max(...list.map(x=>printed(x.card)));const before=Object.fromEntries(activePlayers(g).map(p=>[p.id,p.gold]));for(const p of activePlayers(g)){const discount=hasSkill(g,p,'focus')&&activePlayers(g).some(o=>o.id!==p.id&&before[o.id]<before[p.id])?1:0;if(discount)log(g,p.name+' использует «Концентрацию»: ставка меньше на 1 зм.');pay(g,p,Math.max(0,cost-discount));}g.leader=unique.sort((a,b)=>printed(b.card)-printed(a.card))[0].p;g.turn=g.leader;g.gambitLeader=g.players[g.leader].id;g.roundLeader=g.gambitLeader;g.roundPass=0;g.roundKeepsLeader=false;g.played=[];g.round=1;g.phase='play';log(g,'Ставка '+cost+'. Первым ходит '+g.players[g.turn].name+'.');prepareTurn(g);pump(g)}
function prepareTurn(g:Game){const p=g.players[g.turn],key=g.gambit+':'+g.round;if(hasSkill(g,p,'negotiate')&&g.turn===g.leader&&!g.played.length&&g.negotiationRound!==key){g.negotiationRound=key;ask(g,{type:'negotiate',actor:p.id},'Переговоры: передать лидерство?',[{value:'skip',label:'Остаться лидером'},...around(g,p.id).map(o=>({value:o.id,label:o.name}))],'Новый лидер начнёт этот раунд. Все остальные сходят по часовой стрелке.');return;}if((g.mode==='full'&&p.hand.length<=1)||p.hand.length===0)buy(g,p);if(g.pending)return;if(!p.hand.length){log(g,p.name+' пропускает ход: свободных карт нет (правило короткой колоды).');g.played.push({p:g.turn,card:''});put(g,{type:'advance',actor:p.id})}}
export function play(g:Game,p:Player,id:string){if(p.eliminated)throw Error('Вы выбыли из партии и можете только наблюдать.');if(g.phase!=='play'||g.players[g.turn].id!==p.id||g.pending)throw Error('Дождитесь своего хода.');const i=p.hand.indexOf(id);if(i<0)throw Error('Карты нет в руке.');const trigger=cardActivation(g,p,id).triggers;p.timeoutStreak=0;p.hand.splice(i,1);p.flight.push(id);g.played.push({p:g.turn,card:id});g.chainStates=[];log(g,p.name+' играет «'+cardById(id).name+'» ('+printed(id)+').'+(trigger?' Способность срабатывает.':' Способность не срабатывает.'));put(g,...insightTasks(g,p),...(trigger?[{type:'power',actor:p.id,source:id,ability:id}]:[]),{type:'afterPowers',actor:p.id});pump(g)}
function dragonColors(id:string){const c=cardById(id);if(c.kind==='mortal'||['Bahamut','Dracolich','Chromatic Wyrmling','Metallic Wyrmling'].includes(c.file))return [];return c.file==='Tiamat'?['black','blue','green','red','white']:[c.color];}
function insightTasks(g:Game,p:Player):Task[]{if(p.flight.length!==2||!dragonColors(p.flight[0]).some(color=>dragonColors(p.flight[1]).includes(color)))return [];return around(g,p.id).filter(o=>hasSkill(g,o,'insight')).map(o=>({type:'insight',actor:o.id,target:p.id}));}
function strongestTargets(g:Game,actor:string){const opponents=around(g,actor),maximum=Math.max(...opponents.map(o=>strength(g,o)));return opponents.filter(o=>strength(g,o)===maximum&&!(hasSkill(g,o,'intimidate')&&activePlayers(g).some(other=>other.id!==o.id&&strength(g,other)===strength(g,o))));}
export function matching(g:Game,p:Player,color:string){return p.flight.filter(id=>{const c=cardById(id);if(color==='mortal')return c.kind==='mortal';if(p.jokerCard===id&&p.jokerColor===color&&hasSkill(g,p,'joker'))return true;if(g.wildcards.includes(id))return true;if(id==='Tiamat')return ['black','blue','green','red','white'].includes(color);if(['Chromatic Wyrmling','Metallic Wyrmling','Bahamut','Dracolich'].includes(id))return false;return c.kind!=='mortal'&&c.color===color})}
export function colorFlights(g:Game,p:Player){if(p.eliminated)return [];return colors.flatMap(color=>{const cards=matching(g,p,color);return cards.length>=3?[{color,label:colorNames[color],count:cards.length}]:[]})}
function rewardState(g:Game,p:Player){return g.rewards[p.id]??(g.rewards[p.id]={colors:[],strengths:[]})}
function rewardTasks(g:Game,actor:string):Task[]{return around(g,actor,true).map(p=>({type:'rewards',actor:p.id}))}
function execute(g:Game,t:Task){const p=person(g,t.actor);switch(t.type){
case 'power':{
 if(!p.flight.includes(t.source!))return;
 const c=cardById(t.ability!),key=c.standard?c.color:c.file;
 const signature=JSON.stringify([t.actor,t.source,t.ability,g.deck,g.discard,g.players.map(p=>p.hand)]);
 if(g.chainStates.includes(signature)){log(g,'Замкнутая цепочка замен остановлена (правило короткой колоды).');return}g.chainStates.push(signature);
 g.effect=t.source!;g.activated.push(t.ability!);log(g,'Срабатывает «'+c.name+'» у '+p.name+'.');
 const opponents=around(g,p.id),left=opponents[0],right=opponents.at(-1);
 switch(key){
 case 'Tiamat':return;
 case 'Archmage':p.archmage=true;log(g,p.name+': Архимаг активирует способности всех последующих карт до конца гамбита.');return;
 case 'Druid':delayed(g,t,'druid');return;
 case 'Priest':delayed(g,t,'priest');return;
 case 'Dracolich':delayed(g,t,'dracolich');return;
 case 'Dragonrider':delayed(g,t,'rider');return;
 case 'Merchant Prince':g.delayed=g.delayed.filter(x=>x.kind!=='merchant');delayed(g,t,'merchant');return;
 case 'Wyrmpriest':if(!g.wildcards.includes(t.source!))g.wildcards.push(t.source!);return;
 case 'Bahamut':for(const o of opponents)if(isMixed(o))stealGold(g,o,10,p);return;
 case 'black':stealPot(g,p,3);return;
 case 'Black Raider':stealPot(g,p,1);if(g.pot)for(let i=0;i<opponents.length;i++)stealGold(g,opponents[i],i+2,p);return;
 case 'blue':ask(g,{...t,type:'blue',rate:1},'Куда направить золото?',[{value:'take',label:'Каждый платит мне 1 золотой'},{value:'pot',label:'Каждый вносит в банк '+p.flight.length+' золота'}]);return;
 case 'Blue Overlord':ask(g,{...t,type:'blue',rate:2},'Куда направить золото?',[{value:'take',label:'Каждый платит мне 2 золота'},{value:'pot',label:'Каждый вносит в банк '+(2*p.flight.length)+' золота'}]);return;
 case 'brass':if(right)put(g,{type:'demand',actor:right.id,recipient:p.id,good:true,threshold:printed(t.source!),source:t.source});return;
 case 'Brass Sultan':case 'green':case 'Green Schemer':{const good=key==='Brass Sultan';const neighbors=c.standard?[left]:[left,right];put(g,...neighbors.filter(Boolean).map(o=>({type:'demand',actor:o!.id,recipient:p.id,good,threshold:printed(t.source!),source:t.source})));return}
 case 'bronze':case 'Bronze Warlord':if(!c.standard)delayed(g,t,'warlord');put(g,{type:'bronze',actor:p.id,picked:[],remaining:2,distinct:false});return;
 case 'Chromatic Wyrmling':case 'Metallic Wyrmling':{const good=key==='Metallic Wyrmling';const options=p.hand.filter(id=>cardById(id).kind===(good?'good':'evil')).map(option);if(options.length)ask(g,{...t,type:'wyrmling'},'Заменить дракончика?', [...options,{value:'skip',label:'Оставить дракончика'}]);return}
 case 'copper':{const replacement=top(g);if(replacement&&replace(g,p,t.source!,replacement))power(g,p.id,replacement);return}
 case 'Copper Trickster':{const options=p.flight.filter(id=>id!==t.source).map(option);oneOrAsk(g,{...t,type:'trickster'},'Какую карту заменить?',options);return}
 case 'gold':case 'Gold Monarch':draw(g,p,p.flight.filter(id=>cardById(id).kind==='good').length,'способность «'+c.name+'»');if(!c.standard)delayed(g,t,'gift');return;
 case 'Fool':{const own=strength(g,p),stronger=opponents.filter(o=>strength(g,o)>own);log(g,'Шут у '+p.name+': сила стаи с учётом Шута — '+own+'. Сильнее соперников: '+stronger.length+(stronger.length?' ('+stronger.map(o=>o.name+': '+strength(g,o)).join(', ')+')':'')+'.');if(!stronger.length){log(g,'Шут: более сильных строев нет — карты не выдаются.');return}const count=draw(g,p,stronger.length,'способность «Шут»');log(g,'Шут: получено '+count+' из '+stronger.length+' карт.'+(count<stronger.length?(p.hand.length>=10?' Достигнут предел руки — 10 карт.':' Колода и сброс пусты.'):'') );return;}
 case 'white':{const weakest=Math.min(...opponents.map(o=>strength(g,o)));oneOrAsk(g,{...t,type:'opponent',amount:2},'Выберите слабейшего соперника',opponents.filter(o=>strength(g,o)===weakest).map(o=>({value:o.id,label:o.name+' · сила '+strength(g,o)})));return;}
 case 'red':case 'Red Destroyer':{const options=strongestTargets(g,p.id).map(o=>({value:o.id,label:o.name+' · сила '+strength(g,o)}));if(!options.length)log(g,'Запугивание: нет доступного сильнейшего соперника.');oneOrAsk(g,{...t,type:'opponent',red:true,amount:key==='Red Destroyer'?10:1},'Выберите сильнейшего соперника',options);return}
 case 'White Hunter':{const weakest=Math.min(...opponents.map(o=>strength(g,o)));for(const o of opponents)if(strength(g,o)===weakest)stealGold(g,o,3,p);return;}
 case 'silver':case 'Silver Seer':for(const o of around(g,p.id,true))if(o.flight.some(id=>cardById(id).kind==='good'))draw(g,o,1,'способность «'+c.name+'» игрока '+p.name);if(!c.standard){const pool=[top(g),top(g),top(g)].filter(Boolean) as string[];if(pool.length){ask(g,{...t,type:'seer',pool},'Оставьте одну карту, остальные уйдут в сброс',pool.map(option),'Эти карты видите только вы.')}}return;
 case 'Queen':for(const o of opponents)if(isMixed(o)){stealGold(g,o,5,p);takeRandom(g,p,o)}return;
 case 'Thief':{const short=g.pot<7;stealPot(g,p,7);if(short&&p.hand.length)ask(g,{...t,type:'thiefDiscard'},'Сбросьте карту из руки',p.hand.map(option),'В банке было меньше 7 золотых. По правилам карты после кражи нужно сбросить карту.');return;}
 case 'Dragonslayer':{const targets=activePlayers(g).flatMap(o=>o.flight.filter(id=>cardById(id).kind!=='mortal'&&printed(id)<printed(t.source!)).map(id=>({value:id,label:(o.id===p.id?'Ваша стая':o.name)+': '+cardById(id).name+' · сила '+printed(id),card:id})));if(targets.length)ask(g,{...t,type:'slay'},'Выберите дракона и стаю для сброса',targets,'Можно выбрать любого дракона силой меньше '+printed(t.source!)+' из любой стаи, включая вашу. Подтвердите выбранную карту.');else log(g,'Убийца драконов: ни в одной стае нет дракона слабее '+printed(t.source!)+'. Сбрасывать нечего.');return}
 case 'Illusionist':{const options=opponents.flatMap(o=>o.flight.filter(id=>cardById(id).kind==='mortal').map(id=>({value:id,label:o.name+': '+cardById(id).name,card:id})));if(options.length)ask(g,{...t,type:'illusion'},'Обменять Иллюзиониста на смертного?', [...options,{value:'skip',label:'Не обменивать'}]);return}
 case 'Kobold':if(p.hand.length)ask(g,{...t,type:'kobold'},'Какие карты обменять?',p.hand.map(option),'Выберите любое число карт, затем получите столько же новых.',0,p.hand.length);return;
 case 'Prophet':{const options=p.hand.filter(id=>cardById(id).kind!=='mortal').map(option);if(options.length)ask(g,{...t,type:'prophet'},'Чью силу скопировать?', [...options,{value:'skip',label:'Не копировать силу'}],'Выбранный дракон останется в вашей руке и будет показан всем.');return}
 case 'Princess':put(g,{...t,type:'princess',remaining:p.flight.filter(id=>cardById(id).kind==='good')});return;
 case 'Sorcerer':{const pool=[top(g),top(g),top(g)].filter(Boolean) as string[];if(pool.length){g.revealed=pool;ask(g,{...t,type:'sorcerer',pool},'Какой картой заменить Чародея?',pool.map(option),'Открыто карт: '+pool.length+'. Выберите замену. Её способность сработает независимо от силы; остальные карты уйдут к картам ставки.')}else log(g,'Чародей: колода и сброс пусты. Открыть карты невозможно — Чародей остаётся в строю.');return}
 default:throw Error('Неизвестная способность '+key);
 } }
case 'demand':{const recipient=person(g,t.recipient);const candidates=p.hand.filter(id=>{const c=cardById(id);return c.kind===(t.good?'good':'evil')&&(t.good?printed(id)>t.threshold:printed(id)<t.threshold)}).map(option);if(!candidates.length){stealGold(g,p,5,recipient);return}ask(g,t,'Отдать дракона или заплатить?', [...candidates,{value:'pay',label:'Заплатить 5 золота игроку '+recipient.name}],t.good?'Подходит более сильный добрый дракон.':'Подходит более слабый злой дракон.');return}
case 'bronze':{if(!t.remaining||!g.antes.length){const picked=t.picked as string[];const capacity=10-p.hand.length;if(capacity<=0){g.antes.push(...picked);return}if(picked.length<=capacity){p.hand.push(...picked);if(picked.length)log(g,p.name+' забирает слабейшие карты ставки.')}else ask(g,{type:'bronzeKeep',actor:p.id,pool:picked},'В руке одно свободное место. Какую карту оставить?',picked.map(option));return}if(p.hand.length>=10)return;const higher=t.distinct&&(t.picked as string[]).length?g.antes.filter(id=>printed(id)>printed(t.picked.at(-1))):[];const candidates=higher.length?higher:g.antes;const low=Math.min(...candidates.map(printed));oneOrAsk(g,{...t,type:'bronzePick'},'Выберите слабейшую карту ставки',candidates.filter(id=>printed(id)===low).map(option));return}
case 'princess':{const remaining=(t.remaining as string[]).filter(id=>p.flight.includes(id));if(!remaining.length)return;oneOrAsk(g,{...t,remaining},'Какую силу активировать следующей?',remaining.map(option));return}
case 'afterPowers':put(g,{type:'joker',actor:p.id},...rewardTasks(g,p.id),{type:'emptyHands',actor:p.id},{type:'advance',actor:p.id});return;
case 'emptyHands':put(g,...around(g,p.id,true).map(o=>({type:'refillEmpty',actor:o.id})));return;
case 'refillEmpty':if(!p.hand.length)buy(g,p);return;
case 'rewards':{const r=rewardState(g,p);const matches=colors.filter(color=>!r.colors.includes(color)&&matching(g,p,color).length>=3);if(matches.length){const opts=matches.map(color=>({value:color,label:'Строй '+colorNames[color]}));oneOrAsk(g,{type:'colorReward',actor:p.id},'Какой цветной строй получить первым?',opts);return}const values=[...new Set(p.flight.map(id=>cardStrength(g,p,id)))].filter(n=>!r.strengths.includes(n)&&p.flight.filter(id=>cardStrength(g,p,id)===n).length>=3);if(values.length){const n=values[0];r.strengths.push(n);log(g,p.name+' собирает силовой строй '+n+'.');if(g.pot>n)put(g,{type:'strengthAnte',actor:p.id,remaining:2},{type:'rewards',actor:p.id});stealPot(g,p,n)}return}
case 'strengthAnte':if(!t.remaining||!g.antes.length||p.hand.length>=10)return;oneOrAsk(g,{...t,type:'strengthPick'},'Выберите карту ставки за силовой строй',g.antes.map(option));return;
case 'optionalPower':ask(g,t,'Активировать силу новой карты?',[{value:'yes',label:'Активировать'},{value:'no',label:'Не активировать'}]);return;
case 'advance':advance(g);return;
case 'scoringRewards':g.scoring=true;put(g,...rewardTasks(g,p.id),{type:'settle',actor:p.id});return;
case 'settle':settle(g);return;
case 'sleight':if(hasSkill(g,p,'sleight')&&g.pot>=2)ask(g,t,'Ловкость рук: украсть ещё монету?',[{value:'yes',label:'Украсть ещё 1 зм.'},{value:'skip',label:'Не использовать'}]);return;
case 'insight':{const target=person(g,t.target);if(target.hand.length&&hasSkill(g,p,'insight'))ask(g,t,'Проницательность: посмотреть руку '+target.name+'?',[{value:'yes',label:'Посмотреть руку'},{value:'skip',label:'Не смотреть'}],'Обе карты соперника — драконы одного цвета. Просмотр произойдёт до способности.');return;}
case 'joker':{if(!hasSkill(g,p,'joker')||p.jokerUsed)return;const card=[...g.played].reverse().find(x=>g.players[x.p].id===p.id)?.card;if(!card||!p.flight.includes(card)||cardById(card).kind!=='mortal')return;const options=colors.filter(color=>color!=='mortal'&&!rewardState(g,p).colors.includes(color)&&matching(g,p,color).filter(id=>id!==card).length===2).map(color=>({value:color,label:'Завершить стаю '+colorNames[color]}));if(options.length)ask(g,{...t,source:card},'Джокер: завершить цветную стаю?',[...options,{value:'skip',label:'Сохранить Джокер на потом'}],'Один раз за всю партию. Сила и тип смертного не изменятся.');return;}
case 'roundStart':g.phase='play';prepareTurn(g);return;
}}
function resolve(g:Game,t:Task,values:string[]){const p=person(g,t.actor),value=values[0];switch(t.type){
case 'negotiate':{if(value!=='skip'){const target=person(g,value);g.leader=index(g,target.id);g.turn=g.leader;g.roundLeader=target.id;log(g,p.name+' передаёт лидерство в раунде игроку '+target.name+' («Переговоры»).');}g.phase='play';prepareTurn(g);return;}
case 'gambler':{let c=t.first as string;if(value==='second'){const second=top(g);if(second){c=second;g.discard.push(second);log(g,p.name+' использует «Профессия — игрок»: новая карта стоимости «'+cardById(second).name+'» ('+printed(second)+'). Первая стоимость отменена.');}}completePurchase(g,p,c);return;}
case 'sleight':if(value==='yes'&&g.pot>=2){log(g,p.name+' использует «Ловкость рук».');stealPot(g,p,1,false)}return;
case 'insight':if(value==='yes'){const target=person(g,t.target);ask(g,{type:'insightDone',actor:p.id},'Рука игрока '+target.name,[{value:'continue',label:'Продолжить игру'}],'Эти карты видите только вы. После подтверждения сработает способность сыгранной карты.');g.pending!.previewCards=[...target.hand];g.pending!.previewOwner=target.name;log(g,p.name+' смотрит руку игрока '+target.name+' («Проницательность»).');}return;
case 'insightDone':return;
case 'joker':if(value!=='skip'){p.jokerUsed=true;p.jokerCard=t.source;p.jokerColor=value;log(g,p.name+' использует «Джокер»: «'+cardById(t.source!).name+'» завершает стаю '+colorNames[value]+'.');}return;
case 'blue':{const rate=cardById(t.ability||t.source!).standard?1:2;for(const o of around(g,p.id)){if(value==='take')stealGold(g,o,rate,p);else pay(g,o,rate*p.flight.length)}return;}
case 'brassTarget':put(g,{type:'demand',actor:value,recipient:p.id,good:true,threshold:printed(t.source!),source:t.source});return;
case 'thiefDiscard':p.hand.splice(p.hand.indexOf(value),1);g.discard.push(value);log(g,p.name+' сбрасывает «'+cardById(value).name+'» после кражи Вором.');return;
case 'demand':if(value==='pay')stealGold(g,p,5,person(g,t.recipient));else{const to=person(g,t.recipient);log(g,p.name+' показывает «'+cardById(value).name+'».');if(to.hand.length<10){to.hand.push(p.hand.splice(p.hand.indexOf(value),1)[0]);recordTheft(g,'card',p,to,1);log(g,to.name+' получает от '+p.name+' карту «'+cardById(value).name+'» (передача дракона).')}else log(g,'Рука получателя полна: дракон остаётся у '+p.name+'.');}return;
case 'bronzePick':g.antes.splice(g.antes.indexOf(value),1);put(g,{type:'bronze',actor:p.id,picked:[...t.picked,value],remaining:t.remaining-1,distinct:t.distinct});return;
case 'bronzeKeep':p.hand.push(value);g.antes.push(...(t.pool as string[]).filter(id=>id!==value));log(g,p.name+' получает из карт ставки карту «'+cardById(value).name+'»; другая карта возвращена в центр.');return;
case 'wyrmling':if(value==='skip')return;p.hand.splice(p.hand.indexOf(value),1);if(replace(g,p,t.source!,value))power(g,p.id,value);return;
case 'trickster':{const replacement=top(g);if(replacement&&replace(g,p,value,replacement))put(g,{type:'optionalPower',actor:p.id,source:replacement});return}
case 'optionalPower':if(value==='yes')power(g,p.id,t.source!);return;
case 'opponent':{const other=person(g,value);stealGold(g,other,t.amount,p);if(t.red)takeRandom(g,p,other);return}
case 'seer':{const received=p.hand.length<10;if(received)p.hand.push(value);else g.deck.push(value);g.discard.push(...(t.pool as string[]).filter(id=>id!==value));log(g,received?p.name+' получает 1 карту из просмотренных карт колоды (Серебряный провидец).':p.name+': рука полна; выбранная просмотренная карта возвращена наверх колоды.');return;}
case 'sorcerer':g.revealed=[];g.antes.push(...(t.pool as string[]).filter(id=>id!==value));if(replace(g,p,t.source!,value))power(g,p.id,value);return;
case 'slay':{const other=physicalOwner(g,value);if(other){other.flight.splice(other.flight.indexOf(value),1);g.discard.push(value);updatePlayed(g,value);log(g,'«'+cardById(value).name+'» сброшен Убийцей драконов.')}return}
case 'illusion':{if(value==='skip')return;const other=physicalOwner(g,value);if(!other)return;const i=p.flight.indexOf(t.source!),j=other.flight.indexOf(value);if(i<0||j<0)return;p.flight[i]=value;other.flight[j]=t.source!;for(const played of g.played){if(played.card===t.source&&g.players[played.p].id===p.id)played.card=value;else if(played.card===value)played.card='';}log(g,p.name+' обменивает «'+cardById(t.source!).name+'» на «'+cardById(value).name+'» у '+other.name+'.');power(g,p.id,value);return}
case 'kobold':for(const id of values){p.hand.splice(p.hand.indexOf(id),1);g.discard.push(id)}draw(g,p,values.length,'обмен по способности «Кобольд»');return;
case 'prophet':if(value==='skip')return;log(g,p.name+' показывает «'+cardById(value).name+'»: Пророк копирует силу.');power(g,p.id,t.source!,value);return;
case 'princess':put(g,{type:'power',actor:p.id,source:value,ability:value},{...t,remaining:(t.remaining as string[]).filter(id=>id!==value)});return;
case 'colorReward':{rewardState(g,p).colors.push(value);const cards=matching(g,p,value).sort((a,b)=>cardStrength(g,p,b)-cardStrength(g,p,a));const reward=cardStrength(g,p,cards[1]);g.colorFlightEvents=[...(g.colorFlightEvents||[]),{id:crypto.randomUUID(),player:p.id,name:p.name,color:value,label:colorNames[value],reward,gambit:g.gambit,at:Date.now()}].slice(-64);log(g,p.name+' собирает цветной строй '+colorNames[value]+': по '+reward+' золота с соперника.');for(const o of around(g,p.id))stealGold(g,o,reward,p);put(g,{type:'rewards',actor:p.id});return}
case 'strengthPick':g.antes.splice(g.antes.indexOf(value),1);p.hand.push(value);log(g,p.name+' получает карту «'+cardById(value).name+'» из карт ставки (награда за силовую стаю).');put(g,{type:'strengthAnte',actor:p.id,remaining:t.remaining-1});return;
}}
export function choose(g:Game,p:Player,choiceId:string,values:string[]){if(p.eliminated)throw Error('Вы выбыли из партии и можете только наблюдать.');const c=g.pending;if(!c||c.id!==choiceId||c.player!==p.id)throw Error('Этот выбор недоступен.');if(!Array.isArray(values)||new Set(values).size!==values.length||values.length<c.min||values.length>c.max||values.some(v=>!c.options.some(o=>o.value===v)))throw Error('Выберите допустимые варианты.');g.pending=null;resolve(g,c.handler,values);pump(g)}
function finishEmptyBank(g:Game){if(g.pot!==0||['lobby','skills','ante','result','finished'].includes(g.phase)||g.pending?.handler.type==='thiefDiscard')return false;const pool=g.pending?.handler.pool as string[]|undefined;if(pool)g.discard.push(...pool);g.pending=null;g.queue=[];g.revealed=[];g.scoring=true;settle(g,true);return true}
export function pump(g:Game){let steps=0;while(!g.pending&&g.queue.length){if(++steps>2000)throw Error('Слишком длинная цепочка эффектов.');execute(g,g.queue.shift()!);if(finishEmptyBank(g))break}finishEmptyBank(g);if(!g.pending&&!g.queue.length&&g.phase==='effect')g.phase='play';if(!g.pending)g.effect=null;}
export function missTurn(g:Game){
 if(g.phase!=='play'||g.pending)throw Error('Сейчас нельзя пропустить ход по таймеру.');
 const p=g.players[g.turn];if(p.eliminated)throw Error('Игрок уже выбыл.');
 p.timeoutStreak=(p.timeoutStreak||0)+1;
 log(g,p.name+' пропускает ход: время истекло ('+p.timeoutStreak+'/3 подряд).');
 if(p.timeoutStreak<3){g.played.push({p:g.turn,card:''});advance(g);pump(g);return}
 const stock=p.gold,discarded=[...p.hand,...p.flight];
 g.pot+=stock;p.gold=0;p.debt=0;p.eliminated=true;p.eliminatedAt=g.gambit;p.eliminatedReason='timeouts';p.ante=null;p.hand=[];p.flight=[];p.archmage=false;p.bonus=0;
 g.discard.push(...discarded);g.played=g.played.filter(x=>g.players[x.p].id!==p.id);
 g.delayed=g.delayed.filter(t=>t.actor!==p.id&&!discarded.includes(t.source||''));g.wildcards=g.wildcards.filter(id=>!discarded.includes(id));delete g.rewards[p.id];
 log(g,p.name+' проигрывает и выбывает после трёх пропусков подряд. Остаток склада '+stock+' зм. переходит в общий банк.');
 const live=activePlayers(g);
 if(live.length===1){g.queue=[];g.scoring=true;settle(g,true,live[0]);return}
 if(g.players[g.leader].eliminated){let next=g.leader;do{next=(next+1)%g.players.length}while(g.players[next].eliminated);g.leader=next;g.roundLeader=g.players[next].id;}
 // Advance from the previous surviving seat so the next player is not skipped.
 do{g.turn=(g.turn-1+g.players.length)%g.players.length}while(g.players[g.turn].eliminated);
 advance(g);pump(g);
}
export function advance(g:Game){
 g.effect=null;g.revealed=[];const count=activePlayers(g).length,pass=g.roundPass||0;
 if(g.played.length>=count*(pass+1)){
  const cards=g.played.slice(0,count).filter(x=>x.card&&!g.players[x.p].eliminated&&g.players[x.p].flight.includes(x.card));
  const allSame=cards.length===count&&count>1&&cards.every(x=>printed(x.card)===printed(cards[0].card));
  const cardsAvailable=g.deck.length||g.discard.length||activePlayers(g).some(p=>p.hand.length);
  if(!pass&&allSame&&cardsAvailable){g.roundPass=1;g.roundKeepsLeader=true;g.turn=g.leader;g.phase='play';log(g,'Все карты раунда одинаковой силы. Каждый играет ещё одну карту в этом раунде, начиная с лидера.');prepareTurn(g);return}
  if(!g.roundKeepsLeader)g.leader=nextLeader(g,g.played);
  if(g.round>=3){put(g,{type:'scoringRewards',actor:g.players[g.turn].id});return}
  g.round++;g.played=[];g.roundPass=0;g.roundKeepsLeader=false;g.turn=g.leader;g.roundLeader=g.players[g.leader].id;log(g,'Раунд '+g.round+'. Лидер: '+g.players[g.leader].name+'.');
 }else{do{g.turn=(g.turn+1)%g.players.length}while(g.players[g.turn].eliminated)}
 g.phase='play';prepareTurn(g);
}
function winners(g:Game){const ok=activePlayers(g).filter(eligible);if(!ok.length)return [];const values=ok.map(p=>strength(g,p,true)),target=(active(g,'druid')?Math.min:Math.max)(...values);return ok.filter(p=>strength(g,p,true)===target)}
function settle(g:Game,empty=false,forcedWinner?:Player){const opening=g.gambitOpeningGold,participants=new Set(g.players.filter(p=>!p.eliminated||p.eliminatedAt===g.gambit).map(p=>p.id));let win=forcedWinner?[forcedWinner]:winners(g);if(!empty&&g.round===3&&g.delayed.some(t=>t.kind==='warlord'&&!win.some(p=>p.id===t.actor))){log(g,'Военачальник продлевает гамбит до четвёртого раунда.');extraRound(g);return}if(!empty&&win.length>1&&(g.deck.length||g.discard.length||activePlayers(g).some(p=>p.hand.length))){log(g,'Ничья: дополнительный раунд.');extraRound(g);return}const result:GambitResult={id:crypto.randomUUID(),number:g.gambit,flights:g.players.filter(p=>!p.eliminated).map(p=>({id:p.id,name:p.name,strength:strength(g,p,true),cards:[...p.flight]})),winners:win.map(p=>({id:p.id,name:p.name,strength:strength(g,p,true)})),bank:g.pot,payouts:[],emptyBank:empty,priest:active(g,'priest'),weakest:active(g,'druid'),finished:false};const payouts:Record<string,number>={};const award=(p:Player,amount:number)=>{p.gold+=amount;payouts[p.id]=(payouts[p.id]||0)+amount};if(!win.length){log(g,'Все строи запрещены богами. Банк пока остаётся на столе.');}else{const pot=g.pot;g.pot=0;for(let i=0;i<win.length;i++){const amount=Math.floor(pot/win.length)+(i<pot%win.length?1:0);const w=win[i];const neighbor=result.priest?around(g,w.id)[0]:undefined;if(neighbor){const share=Math.floor(amount/2);award(w,amount-share);award(neighbor,share);log(g,w.name+' выигрывает гамбит. Жрец делит банк: '+(amount-share)+' зм. победителю, '+share+' зм. игроку слева '+neighbor.name+'.');}else{award(w,amount);log(g,w.name+' выигрывает гамбит. Банк '+amount+'.');}for(const _gift of g.delayed.filter(t=>t.kind==='gift'&&t.actor===w.id))for(const o of around(g,w.id))pay(g,w,3,o);}}
 if(empty&&win.length>1)log(g,'При пустом банке и ничьей победа в гамбите общая (правило стола).');
 for(const p of g.players){const paid=Math.min(p.gold,p.debt);p.gold-=paid;g.hole+=paid;p.debt=0}
 result.payouts=g.players.filter(p=>payouts[p.id]>0).map(p=>({id:p.id,name:p.name,gold:payouts[p.id]}));g.lastGambit=result;g.winner=win.length?win.map(p=>p.name).join(', '):'Нет победителя';const stockEnding=g.victoryRule==='largest-stock'&&g.players.some(p=>p.gold===0);if(!stockEnding)eliminateBrokePlayers(g,result);g.phase=stockEnding||activePlayers(g).length===1?'finished':'result';g.queue=[];g.pending=null;g.effect=null;g.revealed=[];
 if(stockEnding)finishByLargestStock(g,result);
 else if(g.phase==='finished'){const champion=activePlayers(g)[0];champion.gold+=g.hole+g.pot;g.hole=0;g.pot=0;result.finished=true;result.matchWinners=[{id:champion.id,name:champion.name}];g.winnerIds=[champion.id];g.winner=champion.name;log(g,'Партия окончена. За столом остался '+champion.name+'. Победитель получает остаток банка и яму.');}
 else{const first=win.find(p=>!p.eliminated)||activePlayers(g)[0];g.discard.push(...g.antes,...g.players.flatMap(p=>p.flight));g.antes=[];g.stakeDisplay=[];g.gambitLeader=undefined;g.roundLeader=undefined;g.nextRoundLeader=undefined;g.roundPass=0;g.roundKeepsLeader=false;for(const p of g.players){p.flight=[];p.ante=null;p.archmage=false;p.bonus=0;p.jokerCard=undefined;p.jokerColor=undefined}g.delayed=[];g.wildcards=[];g.rewards={};g.scoring=false;for(const p of around(g,first.id,true))draw(g,p,2,'раздача после гамбита');g.gambit++;g.gambitOpeningGold=Object.fromEntries(g.players.map(p=>[p.id,p.gold]));g.round=1;g.phase='ante';g.activated=[];g.chainStates=[];log(g,'Новый гамбит: карты выданы автоматически. Выберите карту ставки.');}result.balanceChanges=g.players.filter(p=>participants.has(p.id)).map(p=>({id:p.id,name:p.name,gold:p.gold,change:opening?.[p.id]===undefined?null:p.gold-opening[p.id],bankGold:payouts[p.id]||0}));}
function finishByLargestStock(g:Game,result:GambitResult){
 // Decide winners after all gambit payments, before the end-of-game hole bonus.
 const live=activePlayers(g),maximum=Math.max(...live.map(p=>p.gold)),champions=live.filter(p=>p.gold===maximum),reserve=g.hole+g.pot;
 const share=Math.floor(reserve/champions.length);for(const p of champions)p.gold+=share;
 // Original rules give an odd remainder to a loser as consolation.
 const consolation=live.filter(p=>!champions.includes(p)),remainder=reserve%champions.length,recipients=consolation.length?consolation:champions;
 for(let i=0;i<remainder;i++)recipients[i%recipients.length].gold++;
 g.hole=0;g.pot=0;result.finished=true;result.victoryRule='largest-stock';result.matchWinningStock=maximum;result.matchWinners=champions.map(p=>({id:p.id,name:p.name}));result.eliminated=g.players.filter(p=>p.eliminated&&p.eliminatedAt===g.gambit).map(p=>({id:p.id,name:p.name}));g.winnerIds=champions.map(p=>p.id);g.winner=champions.map(p=>p.name).join(', ');
 log(g,'Партия окончена: в конце гамбита есть пустой склад. Наибольший склад — '+maximum+' зм. Победитель'+(champions.length>1?'и':'')+': '+g.winner+'.'+(reserve?' Остаток банка и яма ('+reserve+' зм.) распределены после определения победителей.':'')+(remainder&&consolation.length?' Нечётный остаток достался проигравшим как утешение.':''));
}
function eliminateBrokePlayers(g:Game,result:GambitResult){
 const live=activePlayers(g);
 // Resolve an all-zero reserve before elimination so at least one seat can survive.
 if(live.length&&live.every(p=>p.gold===0)){
  const winnerIds=new Set(result.winners.map(p=>p.id));const pool=around(g,g.players[g.leader].id,true).filter(p=>!winnerIds.size||winnerIds.has(p.id));const reserve=g.hole+g.pot;
  if(!reserve)throw Error('У стола не осталось золота для завершения расчётов.');result.reserveRedistributed=true;g.hole=0;g.pot=0;
  pool.forEach((p,i)=>{p.gold+=Math.floor(reserve/pool.length)+(i<reserve%pool.length?1:0)});log(g,'Склады всех игроков пусты: оставшийся банк и яма распределены перед проверкой выбывания.');
 }
 const out=live.filter(p=>p.gold===0);result.eliminated=[...g.players.filter(p=>p.eliminated&&p.eliminatedAt===g.gambit&&p.eliminatedReason==='timeouts'),...out].map(p=>({id:p.id,name:p.name}));
 for(const p of out){p.eliminated=true;p.eliminatedAt=g.gambit;g.discard.push(...p.hand,...p.flight);p.hand=[];p.flight=[];p.ante=null;p.debt=0;p.archmage=false;p.bonus=0;log(g,p.name+' выбывает: за столом осталось 0 монет.');}
}
function extraRound(g:Game){g.scoring=false;g.roundPass=0;g.roundKeepsLeader=false;g.round++;g.played=[];g.turn=g.leader;g.roundLeader=g.players[g.leader].id;log(g,'Раунд '+g.round+'. Лидер: '+g.players[g.leader].name+'.');g.phase='play';prepareTurn(g)}
export function next(g:Game){if(g.phase!=='result')throw Error('Гамбит ещё не окончен.');g.discard.push(...g.antes,...g.players.flatMap(p=>p.flight));g.antes=[];g.stakeDisplay=[];g.gambitLeader=undefined;g.roundLeader=undefined;g.nextRoundLeader=undefined;g.roundPass=0;g.roundKeepsLeader=false;for(const p of g.players){p.flight=[];p.ante=null;p.archmage=false;p.bonus=0;p.jokerCard=undefined;p.jokerColor=undefined;if(!p.eliminated)draw(g,p,2)}g.delayed=[];g.wildcards=[];g.rewards={};g.scoring=false;g.gambit++;g.gambitOpeningGold=Object.fromEntries(g.players.map(p=>[p.id,p.gold]));g.round=1;g.winner=null;g.phase='ante';g.chainStates=[];log(g,'Новый гамбит. Выберите карту ставки.');}
export function upgrade(g:Game){if(g.engineVersion===2)return;g.engineVersion=2;g.queue=[];g.pending=null;g.delayed=[];g.wildcards=[];g.rewards={};g.scoring=false;g.revealed=[];g.chainStates=[];for(const id of g.activated||[]){const owner=physicalOwner(g,id);if(!owner)continue;const kind=({Druid:'druid',Dragonrider:'rider','Merchant Prince':'merchant','Bronze Warlord':'warlord','Gold Monarch':'gift'} as Record<string,string>)[id];if(kind)delayed(g,{type:'power',actor:owner.id,source:id},kind);if(id==='Wyrmpriest')g.wildcards.push(id)}log(g,'Включены автоматические правила. Уже разрешённые эффекты прежней версии не повторяются.');if(g.phase==='effect'){put(g,{type:'afterPowers',actor:g.players[g.turn].id});pump(g)}else if(g.phase==='scoring'){put(g,{type:'scoringRewards',actor:g.players[g.turn].id});pump(g)}}
export function view(g:Game,id:string){const pending=g.pending?{id:g.pending.id,player:g.pending.player,title:g.pending.title,description:g.pending.player===id?g.pending.description:'Ожидаем решение игрока.',min:g.pending.min,max:g.pending.max,options:g.pending.player===id?g.pending.options:[],previewCards:g.pending.player===id?g.pending.previewCards:undefined,previewOwner:g.pending.player===id?g.pending.previewOwner:undefined}:null;return {...g,includedSpecials:g.deckOptions?.reveal||g.mode==='special'?g.includedSpecials:undefined,theftEvents:g.theftEvents?.filter(event=>event.victim===id),deck:undefined,discard:undefined,queue:undefined,chainStates:undefined,pending,deckCount:g.deck.length,discardCount:g.discard.length,players:g.players.map(p=>({...p,hand:p.id===id&&g.phase!=='skills'&&g.phase!=='deck'?p.hand:undefined,handCount:p.hand.length,colorFlights:colorFlights(g,p),ante:g.phase==='ante'?(p.ante?'hidden':null):p.ante,strength:strength(g,p)}))}}


// A mandatory copy with exactly one legal target has no player decision.
// Also resumes saved choices created before this rule was introduced.
export function resumeForcedChoices(g:Game){let changed=false;if(g.cardRulesVersion!==1){g.cardRulesVersion=1;g.nextRoundLeader=undefined;changed=true;for(const p of activePlayers(g)){if(p.flight.includes('Archmage')&&g.activated.includes('Archmage'))p.archmage=true;if(p.flight.includes('Dracolich')&&g.activated.includes('Dracolich'))delayed(g,{type:'delayed',actor:p.id,source:'Dracolich'},'dracolich');}}const c=g.pending;if(c&&['archmageCopy','dracolichCopy'].includes(c.handler.type)){const p=g.players.find(p=>p.id===c.player&&!p.eliminated);if(!p)return changed;g.pending=null;if(c.handler.type==='archmageCopy')p.archmage=true;else delayed(g,c.handler,'dracolich');log(g,'Способность обновлена по оригинальным правилам: копирование заменено исходным эффектом карты.');pump(g);return true}return changed}
