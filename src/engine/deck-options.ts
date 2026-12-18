export const deckMethods=[
 {id:'random',name:'Среди друзей',description:'10 случайных особых карт из 30 доступных. По умолчанию состав скрыт до розыгрыша карт.'},
 {id:'druid',name:'Группа друида',description:'Друид и ещё 9 случайных особых карт.'},
 {id:'draft',name:'Выберите их',description:'По кругу каждый игрок выбирает одну особую карту. Остальные до десяти добавляются случайно.'},
 {id:'traditional',name:'Традиционный набор',description:'Десять карт из самых ранних наборов игры.'}
] as const;
export type DeckMethod=typeof deckMethods[number]['id'];
export type DeckOptions={method:DeckMethod;reveal:boolean};
export const traditionalSpecials=['Archmage','Bahamut','Dracolich','Dragonslayer','Druid','Fool','Priest','Princess','Thief','Tiamat'];
export function parseDeckOptions(mode:'full'|'special',value:unknown):DeckOptions{
 if(value===undefined)return {method:'random',reveal:false};
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Некорректные настройки колоды.');
 const v=value as Record<string,unknown>,method=v.method===undefined?'random':v.method;
 if(!deckMethods.some(m=>m.id===method)||v.reveal!==undefined&&typeof v.reveal!=='boolean')throw Error('Выберите допустимый способ составления колоды.');
 const result={method:method as DeckMethod,reveal:v.reveal===true};
 if(mode==='special'&&(result.method!=='random'||result.reveal))throw Error('Альтернативное составление доступно для полной колоды. Легендарная содержит все 30 особых карт.');
 return result;
}
export function deckMethodName(method?:DeckMethod){return deckMethods.find(m=>m.id===method)?.name||deckMethods[0].name}
