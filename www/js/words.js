// Word lists for Draw & Guess.
export const WORDS = {
  easy: `apple,ball,banana,bed,bee,bird,boat,book,box,bus,cake,car,cat,chair,clock,cloud,cup,dog,door,duck,egg,eye,fish,flag,flower,fork,frog,hat,heart,house,ice cream,key,kite,lamp,leaf,lion,moon,mouse,nose,pen,pizza,rain,ring,rose,shoe,smile,snake,sock,spoon,star,sun,table,tree,umbrella,window,car,bell,bread,candle,carrot,cherry,drum,glasses,hand,ladder,mango,mountain,pencil,phone,rainbow,robot,shirt,snowman,spider,tomato,train,truck,turtle,watch`.split(','),
  medium: `airplane,anchor,backpack,balloon,bicycle,bridge,butterfly,cactus,camera,castle,chimney,coconut,compass,crown,dinosaur,dolphin,dragon,elephant,envelope,feather,fireworks,giraffe,guitar,hammer,helicopter,igloo,island,jellyfish,kangaroo,lighthouse,lipstick,magnet,mermaid,microphone,mushroom,octopus,owl,paintbrush,parachute,peacock,penguin,piano,pirate,pumpkin,pyramid,rocket,saxophone,scissors,skateboard,snail,sunflower,sword,telescope,tent,tiger,toothbrush,tornado,treasure,unicorn,volcano,waterfall,whale,windmill,zebra,auto rickshaw,cricket bat,kite festival,samosa,lotus,temple,tiffin box,chai,umbrella stand,jalebi`.split(','),
  hard: `astronaut,avalanche,blacksmith,blueprint,bonfire,calendar,campfire,carousel,chandelier,cinema,constellation,dentist,detective,earthquake,eclipse,escalator,fingerprint,fossil,gravity,hibernate,hourglass,hurricane,internet,juggler,labyrinth,library,lightning,magician,marathon,meditation,microscope,migration,nightmare,orchestra,password,photographer,pickpocket,quicksand,reflection,referee,satellite,scarecrow,shadow,skyscraper,sleepwalking,submarine,sunrise,tightrope,time machine,traffic jam,vacation,ventriloquist,wedding,wifi,wildfire,yoga,zipline,bollywood,monsoon,metro train,street food,wedding baraat,selfie,traffic signal`.split(','),
};

export function pickWords(difficulty, n, custom = [], onlyCustom = false) {
  let pool;
  if (onlyCustom && custom.length) pool = custom;
  else if (difficulty === 'mixed') pool = [...WORDS.easy, ...WORDS.medium, ...WORDS.hard, ...custom];
  else pool = [...(WORDS[difficulty] || WORDS.medium), ...custom];
  pool = [...new Set(pool.map(w => w.trim().toLowerCase()).filter(Boolean))];
  const out = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  return out;
}
