import {cardById} from './cards';
export type ActivationPreview={triggers:boolean;shortLabel?:string;label:string;message:string;comparison?:string;note?:string;reason:'leader'|'first'|'comparison'|'archmage'};
export type ActivationGame={deck?:string[];discard?:string[];deckCount?:number;discardCount?:number;leader:number;roundLeader?:string;played:{p:number;card:string}[];players:{id:string;name:string}[]};
function activationRule(g:ActivationGame,p:{id:string;archmage?:boolean},cardId:string):ActivationPreview{
 const card=cardById(cardId),previous=[...g.played].reverse().find(x=>x.card),before=previous?cardById(previous.card):null;
 const leader=(g.roundLeader||g.players[g.leader]?.id)===p.id;
 const note=cardId==='Tiamat'||cardId==='Bahamut'?'Ограничение бога на победу действует независимо от активации способности.':undefined;
 if(p.archmage)return {triggers:true,label:'Способность сработает',message:'Архимаг: все ваши последующие карты в этом гамбите активируют способности независимо от силы.',reason:'archmage',note};
 if(leader)return {triggers:true,label:'Способность сработает',message:'Вы — лидер раунда. Ваша способность срабатывает всегда.',reason:'leader',note};
 if(!before)return {triggers:true,label:'Способность сработает',message:'Это первая сыгранная карта раунда: способность срабатывает.',reason:'first',note};
 const triggers=card.strength<=before.strength,comparison=card.strength+(triggers?' ≤ ':' > ')+before.strength;
 const name=g.players[previous!.p]?.name||'Предыдущий игрок';
 return {triggers,label:triggers?'Способность сработает':'Способность не сработает',message:'Предыдущий ход: '+name+', «'+before.name+'» (сила '+before.strength+'). '+(triggers?'Ваша карта не сильнее предыдущей.':'Ваша карта сильнее предыдущей. Её можно сыграть, но способность не активируется.'),comparison,reason:'comparison',note};
}

export function cardActivation(g:ActivationGame,p:{id:string;archmage?:boolean},cardId:string):ActivationPreview{
 const result=activationRule(g,p,cardId);
 if(cardId!=='Sorcerer'||!result.triggers)return result;
 const deck=g.deck?.length??g.deckCount,discard=g.discard?.length??g.discardCount;
 if(deck===undefined||discard===undefined)return result;
 const available=Math.min(3,deck+discard);
 if(!available)return {...result,shortLabel:'Нет замены',label:'Нет карт для замены',message:result.message+' Но колода и сброс пусты: открыть карты невозможно. Чародей останется в строю, выбора не будет.'};
 return {...result,note:'Будет открыто '+available+' карт. Вы сами выберете замену; её способность сработает независимо от силы.'};
}
