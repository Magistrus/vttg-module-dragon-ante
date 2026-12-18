import {player,ante,play,choose,log,selectSkill,pickDeckCard,readyDeck,shuffle,type Game,type Player} from './engine';
import {specials} from './cards';
import {playerSkills} from './player-skills';
import {chooseBotPlay,chooseBotAnte,chooseBotValues} from './bot-strategy';
const names=['Воло','Мира','Торин','Лира','Грим'];
export function addBot(g:Game,actor:string){if(g.host!==actor)throw Error('Ботов добавляет создатель комнаты.');if(g.phase!=='lobby')throw Error('Добавить бота можно до начала партии.');if(g.players.length>=6)throw Error('За столом уже шесть игроков.');const name=names.find(n=>!g.players.some(p=>p.name===n+' · бот'))||'Дракон';const bot={...player('bot_'+crypto.randomUUID(),name+' · бот'),isBot:true};g.players.push(bot);g.training=true;log(g,bot.name+' садится за стол.');return bot}
export function removeBot(g:Game,actor:string,id:string){if(g.host!==actor||g.phase!=='lobby')throw Error('Убрать бота может создатель комнаты до старта.');const bot=g.players.find(p=>p.id===id&&p.isBot);if(!bot)throw Error('Бот не найден.');g.players=g.players.filter(p=>p.id!==id);g.training=g.players.some(p=>p.isBot);log(g,bot.name+' покидает стол.')}
function action(g:Game):{key:string;player:Player;type:'skill'|'ante'|'play'|'choice'|'deckPick'|'deckReady'}|null{
 if(g.pending){const p=g.players.find(p=>p.id===g.pending!.player);return p?.isBot&&!p.eliminated?{key:'choice:'+g.pending.id,player:p,type:'choice'}:null}
 if(g.phase==='deck'&&g.deckPreparation){const prep=g.deckPreparation,p=prep.stage==='draft'?g.players[prep.picks.length]:g.players.find(p=>p.isBot&&!prep.ready.includes(p.id));return p?.isBot?{key:'deck:'+prep.stage+':'+prep.picks.length+':'+p.id,player:p,type:prep.stage==='draft'?'deckPick':'deckReady'}:null}
 if(g.phase==='skills'){const p=g.players.find(p=>p.isBot&&!p.eliminated&&!p.skill);return p?{key:'skill:'+p.id,player:p,type:'skill'}:null}
 if(g.phase==='ante'){const p=g.players.find(p=>p.isBot&&!p.eliminated&&!p.ante);return p?{key:'ante:'+g.gambit+':'+(g.anteAttempt||0)+':'+p.id,player:p,type:'ante'}:null}
 if(g.phase==='play'){const p=g.players[g.turn];return p?.isBot&&!p.eliminated?{key:'play:'+g.gambit+':'+g.round+':'+g.played.length+':'+p.id,player:p,type:'play'}:null}
 return null;
}
export function runBots(g:Game,now=Date.now()){
 const due=action(g);
 if(!due){if(g.botActionKey||g.botReadyAt){g.botActionKey=undefined;g.botReadyAt=null;return true}return false}
 if(g.botActionKey!==due.key){g.botActionKey=due.key;g.botReadyAt=now+900;return true}
 if((g.botReadyAt||0)>now)return false;
 const p=due.player;
 if(due.type==='deckPick')pickDeckCard(g,p,shuffle(specials.filter(c=>!g.deckPreparation!.picks.some(p=>p.card===c.id)))[0].id);
 else if(due.type==='deckReady')readyDeck(g,p);
 else if(due.type==='skill')selectSkill(g,p,shuffle([...playerSkills])[0].id);
 else if(due.type==='ante'){const card=chooseBotAnte(g,p);if(!card)return false;ante(g,p,card)}
 else if(due.type==='choice'){const c=g.pending!;choose(g,p,c.id,chooseBotValues(g,p,c))}
 else{const card=chooseBotPlay(g,p);if(!card)return false;play(g,p,card)}
 const next=action(g);g.botActionKey=next?.key;g.botReadyAt=next?now+900:null;return true;
}
