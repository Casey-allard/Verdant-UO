// Rules and original item descriptions for the Greyhaven shard.
export const TEMPLATES = [
  {id:'warrior', name:'Warrior', description:'A practiced swordsman with a steady shield arm.', stats:{str:45,dex:10,int:10}, skills:{Swordsmanship:50,Parrying:25,Anatomy:25}, pack:{sword:1,buckler:1,leather:1}, weapon:'sword', armor:'leather', offhand:'buckler'},
  {id:'ranger', name:'Ranger', description:'A woodland archer who earns a living on the frontier.', stats:{str:25,dex:30,int:10}, skills:{Archery:50,Tracking:25,Lumberjacking:25}, pack:{bow:1,arrow:35,leather:1}, weapon:'bow',armor:'leather'},
  {id:'mage', name:'Mage', description:'A student of the arcane arts, versed in reagents and words of power.', stats:{str:10,dex:10,int:45}, skills:{Magery:50,Meditation:25,'Evaluating Intelligence':25}, pack:{staff:1,robe:1,sulfur:12,pearl:8,nightshade:8,bloodMoss:3,mandrake:3,garlic:8,ginseng:8,spiderSilk:8}, weapon:'staff',armor:'robe'}
];
const goods = {
  sword:['Iron longsword','weapon',23,{skill:'Swordsmanship',damage:8}],
  staff:["Wayfarer’s staff",'weapon',13,{skill:'Mace Fighting',damage:5}],
  bow:['Hunting bow','weapon',23,{skill:'Archery',damage:8,range:6}],
  dagger:['Skinning knife','weapon',8,{skill:'Fencing',damage:4}],
  arrow:['Arrow','ammunition',1], buckler:['Wooden buckler','offhand',12,{defense:2}],
  leather:['Leather jerkin','armor',18,{defense:2}], robe:['Linen robe','armor',9,{defense:1}], mail:['Ringmail tunic','armor',42,{defense:5}],
  hatchet:['Hatchet','tool',9],pickaxe:['Pickaxe','tool',12],pole:['Fishing pole','tool',8],shears:['Shears','tool',7],
  log:['Timber','resource',4],ore:['Iron ore','resource',5],ingot:['Iron ingot','resource',11],wool:['Fleece','resource',5],cloth:['Bolt of cloth','resource',10],hide:['Hide','resource',7],
  fish:['Fresh fish','food',5],bread:['Loaf of bread','food',4],bandage:['Clean bandage','supply',3],splint:['Kindling','resource',2],
  nightshade:['Nightshade','reagent',3],bloodMoss:['Blood moss','reagent',4],mandrake:['Mandrake root','reagent',4],sulfur:['Sulfurous ash','reagent',3],pearl:['Black pearl','reagent',4],garlic:['Garlic','reagent',3],ginseng:['Ginseng','reagent',3],spiderSilk:["Spider’s silk",'reagent',3],
  bone:['Ancient bone','treasure',8],gem:['Riverstone gem','treasure',25],recallRune:['Harbor recall rune','relic',35],houseDeed:['Small cottage deed','deed',220]
};
export const ITEMS = Object.fromEntries(Object.entries(goods).map(([id,[name,type,price,extra]])=>[id,{id,name,type,price,...extra}]));
export const RECIPES = [
  {id:'arrows',name:'Fletch arrows',skill:'Bowcraft',materials:{log:1},output:{arrow:8}},
  {id:'bow',name:'Carve a hunting bow',skill:'Bowcraft',materials:{log:4},output:{bow:1}},
  {id:'staff',name:'Carve a staff',skill:'Carpentry',materials:{log:2},output:{staff:1}},
  {id:'buckler',name:'Shape a buckler',skill:'Carpentry',materials:{log:3},output:{buckler:1}},
  {id:'kindling',name:'Split kindling',skill:'Camping',materials:{log:1},output:{splint:3}},
  {id:'ingot',name:'Smelt iron',station:'forge',skill:'Mining',materials:{ore:2},output:{ingot:1}},
  {id:'sword',name:'Forge a longsword',station:'forge',skill:'Blacksmithy',materials:{ingot:2,log:1},output:{sword:1}},
  {id:'mail',name:'Forge ringmail',station:'forge',skill:'Blacksmithy',materials:{ingot:4},output:{mail:1}},
  {id:'cloth',name:'Weave cloth',station:'loom',skill:'Tailoring',materials:{wool:2},output:{cloth:1}},
  {id:'bandages',name:'Cut bandages',skill:'Tailoring',materials:{cloth:1},output:{bandage:6}},
  {id:'leather',name:'Sew a jerkin',skill:'Tailoring',materials:{hide:3},output:{leather:1}},
];
export const SPELLS = [
  {id:'harm',name:'Harm',words:'An Mani',mana:6,reagents:{nightshade:1,spiderSilk:1},target:'enemy',range:5},
  {id:'fireball',name:'Fireball',words:'Vas Flam',mana:9,reagents:{pearl:1},target:'enemy',range:7},
  {id:'heal',name:'Heal',words:'In Mani',mana:4,reagents:{garlic:1,ginseng:1,spiderSilk:1},target:'self'},
  {id:'recall',name:'Recall',words:'Kal Ort Por',mana:11,reagents:{pearl:1,bloodMoss:1,mandrake:1},target:'rune'}
];
export const SKILLS = ['Anatomy','Animal Taming','Archery','Blacksmithy','Bowcraft','Camping','Carpentry','Evaluating Intelligence','Fencing','Fishing','Healing','Lumberjacking','Mace Fighting','Magery','Meditation','Mining','Parrying','Swordsmanship','Tactics','Tailoring','Tracking','Veterinary','Wrestling'];
export const STOCK = ['sword','dagger','staff','bow','arrow','buckler','leather','mail','bandage','bread','hatchet','pickaxe','pole','shears','nightshade','bloodMoss','mandrake','sulfur','pearl','garlic','ginseng','spiderSilk','recallRune','houseDeed'];
export const GUIDES = [
  {id:'gather',name:'An honest living',text:'Harvest a resource in the wild. A hatchet and a fishing pole are in your pack.'},
  {id:'craft',name:'Made by hand',text:'Craft an item. One timber makes a bundle of arrows.'},
  {id:'trade',name:'Market day',text:'Buy or sell goods at the harbor merchant.'},
  {id:'hunt',name:'Beyond the gates',text:'Defeat a creature outside the guarded harbor.'},
  {id:'bank',name:'For safekeeping',text:'Deposit an item or some gold with the banker.'}
];
