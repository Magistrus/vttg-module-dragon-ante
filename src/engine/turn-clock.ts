import {type Game,ante,choose,missTurn,log,resumeForcedChoices,autoSelectSkills,autoPrepareDeck} from './engine';
import {cardById} from './cards';
function key(g:Game){if(g.engineVersion!==2)return null;if(g.phase==='deck')return 'deck:'+g.deckPreparation?.stage+':'+(g.deckPreparation?.stage==='draft'?g.deckPreparation.picks.length:'reveal');if(g.phase==='skills')return 'skills';if(g.pending)return 'choice:'+g.pending.id;if(g.phase==='ante')return 'ante:'+g.gambit+':'+(g.anteAttempt||0);if(g.phase==='play')return 'play:'+g.gambit+':'+g.round+':'+g.turn+':'+g.played.length;return null}
export function syncClock(g:Game,now=Date.now()) {const current=key(g);const seconds=g.turnSeconds||60;let changed=false;if(g.turnSeconds!==seconds){g.turnSeconds=seconds;changed=true}if(g.clockKey!==current||current&&!g.deadlineAt){g.clockKey=current;g.deadlineAt=current?now+seconds*1000:null;changed=true}return changed}
export function expireTurns(g:Game,now=Date.now()){let changed=resumeForcedChoices(g);changed=syncClock(g,now)||changed;for(let i=0;i<32&&g.deadlineAt&&g.deadlineAt<=now;i++){
 const expired=g.deadlineAt;changed=true;
 if(g.pending){const c=g.pending,p=g.players.find(p=>p.id===c.player)!;const preferred=c.options.find(o=>o.value==='skip')||c.options.find(o=>o.value==='pay')||c.options[0];log(g,'Время выбора '+p.name+' истекло. Применяется допустимый вариант по умолчанию.');choose(g,p,c.id,c.min===0?[]:c.options.length===1?[c.options[0].value]:[preferred.value]);}
 else if(g.phase==='deck'){autoPrepareDeck(g)}
 else if(g.phase==='skills'){log(g,'Время выбора спецспособностей истекло. Для невыбравших игроков применяется случайная способность.');autoSelectSkills(g)}
 else if(g.phase==='ante'){const missing=g.players.filter(p=>!p.eliminated&&!p.ante);for(const p of missing){const lowest=[...p.hand].sort((a,b)=>cardById(a).strength-cardById(b).strength)[0];if(lowest){log(g,p.name+' не выбрал карту ставки вовремя: выбрана слабейшая карта.');ante(g,p,lowest)}}}
 else if(g.phase==='play'){missTurn(g)}else break;
 syncClock(g,expired);
 if(g.deadlineAt===expired){g.deadlineAt=expired+(g.turnSeconds||60)*1000}
 }return changed}
