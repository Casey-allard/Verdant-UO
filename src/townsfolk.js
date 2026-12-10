import { EXPEDITIONS } from './adventures.js';
// The four names in each town correspond to its outfitter, banker, healer and marshal.
// Keywords are whole utterances so ordinary player conversation can pass by unnoticed.
const roles = ['vendor', 'banker', 'healer', 'trainer'];
const towns = {
  greyhaven: {
    place: 'Greyhaven Harbor',
    names: ['Mara', 'Tallis', 'Sister Elen', 'Captain Rowan'],
    work: 'Out beyond the quay, everyone still measures a day by the harbor bell.',
    where: 'You stand in Greyhaven Harbor. The fishing pier is at 24,39; the old crypt lies southeast.',
    rumor:
      'They say a glass-hearted sentinel sleeps at 52,50 in the Hollow Crypt. Let another traveler take the next blow and its ward will weaken.',
    trade: 'The harbor lands fish and sells cloth. Mara pays well for ingots and timber from inland.',
    hunt: 'Try the Wharf Rat at 20,35 before you venture northwest after the Grey Wolf.',
  },
  alderwick: {
    place: 'Alderwick',
    names: ['Nell Yewhand', 'Orris Pike', 'Lenna Sedge', 'Marshal Ash'],
    work: 'Our bowyers steam yew staves above the forest spring.',
    where: 'This is Alderwick in the Alderwood. Barrow Walk leads southeast to Rootbound Barrow at 185,188.',
    rumor:
      'Wren, the Mosswife, says two roots must wake together. You will find her just southwest of our market.',
    trade: 'Our bowyers sell timber, bows and arrows. Bring iron ingots or fish for a better price.',
    hunt: 'Follow the track to Blackbough Hideaway near 116,143. Red Hal still watches the poaching snares.',
  },
  stonecross: {
    place: 'Stonecross',
    names: ['Garrick Mace', 'Hester Coin', 'Sabin Vale', 'Rolf Dunbar'],
    work: 'The crossing holds the northern highway together when swollen streams swallow the fords.',
    where:
      'Stonecross stands in the Crown Highlands. Crown Road runs east to Highmere; Greenwater Road heads south.',
    rumor:
      'Brass pegs in the stones near 276,197 mark how far Cairnmaw can swing. Bring company to his toll bridge.',
    trade: 'Stonecross ships ore and ingots. The quarry camps will pay for cloth and timber.',
    hunt: 'Find Cairnmaw at 276,197, or hunt the hill trolls before taking on their toll-keeper.',
  },
  highmere: {
    place: 'Highmere',
    names: ['Sally Spindle', 'Hugh Tarn', 'Edith Bell', 'Muir Heather'],
    work: 'The hill watch can see each flock crossing the heather on its way to the dyers.',
    where: 'Highmere sits between Stonecross and Frostwatch. The White Stair climbs northeast out of town.',
    rumor:
      'At the Heather Ring near 525,61 the crofters gather their ewes inside the old stones when the fog rises.',
    trade: 'Our wool and cloth travel far. Bring ore for the smith or fish for the hill kitchens.',
    hunt: 'The high moors shelter harpies. Watch the ledges above Corbie Crag near 420,156.',
  },
  frostwatch: {
    place: 'Frostwatch',
    names: ['Una Rimes', 'Bram Tallow', 'Yrsa White', 'Halvar North'],
    work: 'We keep wood dry and count the lanterns that return along the White Stair.',
    where: 'This is Frostwatch. Follow the Glacier Track northeast to Frostwound at 885,96.',
    rumor:
      'Captain Asta needs a search party. Prepare shelter ahead of the missing surveyor and lead her through before it freezes.',
    trade: 'We sell hides and leather. Bread, timber and ingots are worth hauling over the Stair.',
    hunt: 'White-Ear has claimed the pass at 893,216. The frost wolves around her den are dangerous even apart from the dam.',
  },
  reedbank: {
    place: 'Reedbank',
    names: ['Perrin Reed', 'Petra Sixpence', 'Mother Renn', 'Merrit Wale'],
    work: 'At night we listen to the pilings knock. That tells us how high the fen has risen.',
    where:
      'Reedbank stands over the western fens. The Reed Pilgrimage follows the old shrines toward the Drowned Abbey.',
    rumor:
      'Seven pale lights hover near 217,281. If the ferryman offers you his oar, keep your hands on the bank.',
    trade:
      'Our eelers and herbalists sell fish, garlic and ginseng. Cloth and finished bows travel well here.',
    hunt: 'Look for the Ferryman Without a Face at the Seven Fen Lights. Do not follow a wraith into the reeds alone.',
  },
  brightwater: {
    place: 'Brightwater',
    names: ['Vera Quill', 'Toban Locke', 'Etta Rush', 'Caldus Ferry'],
    work: 'At Brightwater the busiest street is the river, and both banks have a market.',
    where:
      'Brightwater is the Greenwater crossing. Merchant Road runs west to Reedbank and east to Ironholt.',
    rumor:
      'White boot prints mark the road near Painted Ford at 522,527. Lysa’s company waits above the crossing.',
    trade:
      'Brightwater sells cloth and black pearls. Bring raw hides or finished iron ingots on the return journey.',
    hunt: 'The meadow boars range close to town. Seek Lysa Whiteboot’s camp at Painted Ford for a harder fight.',
  },
  ironholt: {
    place: 'Ironholt',
    names: ['Hilda Cinder', 'Dain Grange', 'Tess Hearth', 'Varric Flint'],
    work: 'The night shift can see the color of hot iron from the other side of the square.',
    where: 'This is Ironholt in Cinderfell. Take Slag Road toward Cinder Vault at 787,325.',
    rumor: 'Reeve Halden knows the Red Temper. At three measures of heat, the old mold will take a cast.',
    trade: 'We send out ore, ingots and ringmail. Our furnaces need timber and our crews always need cloth.',
    hunt: 'The Ash Regent walks the slag ridge at 822,298. Two travelers can divide the golem’s attention.',
  },
  sunspire: {
    place: 'Sunspire',
    names: ['Samir Ochre', 'Nara Weft', 'Zala Sun', 'Javed Amber'],
    work: 'The caravan masters know whose shade will last through the hottest hour.',
    where:
      'Sunspire stands above the Amber Wastes. The Glass Trail descends southwest to Glassdeep at 748,760.',
    rumor: 'Ilyra the Lens Keeper saw a rival take the mirror chamber. Turn the lens that catches his guard.',
    trade: 'Sunspire deals in sulfurous ash, mandrake and gems. Its caravans pay for fish and leather.',
    hunt: 'Sable of the Glass Jackals keeps a ruined caravanserai at 721,790. Her picket watches the approaches.',
  },
  thornwall: {
    place: 'Thornwall',
    names: ['Hob Orchard', 'Willa Rosin', 'Jane Russet', 'Aldo Thorn'],
    work: 'Every orchard gate has a notch for the year a boar last broke it.',
    where: 'Thornwall stands on the Southern Road. Saltreach lies west and Sunspire lies east.',
    rumor: 'The trees of the Red Orchard still bear fruit near 591,810, if you can get past the old tuskers.',
    trade: 'Our merchants sell logs, hides and bows. Cloth and ingots fetch better rates here.',
    hunt: 'Split-Tusk broke a stone wall near 419,640 and claimed the orchard behind it.',
  },
  saltreach: {
    place: 'Saltreach',
    names: ['Bessa Salt', 'Corin Ledger', 'Sula Foam', 'Jan Harrow'],
    work: 'When the southerly wind drops, you can hear the bell from the fish sheds all over town.',
    where: 'This is Saltreach on the southern coast. A ferry connects us with Starfall Quay.',
    rumor:
      'Cantor Ysabel can send you to the Drowned Abbey. Sound the salt hymn in order before you reach for the relic.',
    trade: 'We bring fish and spider silk to market. Return with swords or timber for the quays.',
    hunt: 'Beyond the coastal boars, the flooded abbey at 150,585 holds a watcher and a pearl the cantor remembers.',
  },
  starfall: {
    place: 'Starfall Quay',
    names: ['Tarin Star', 'Nessa Sound', 'Miri Palm', 'Olan Keel'],
    work: 'We repair the charts after every autumn storm. The lantern tower stays lit while a skiff is out.',
    where: 'You are on Starfall Isle. Take a skiff or ferry to the mainland harbors.',
    rumor:
      'The chartmakers still gather medicinal roots in their glen near 94,688. Look beyond the chart house.',
    trade: 'The quay sells fish, gems and black pearls. Fresh cloth and forged swords command a good price.',
    hunt: 'The offshore island has harpies in the rocks. Listen for wings before you leave the quay.',
  },
};
const jobs = {
  vendor: 'I outfit travelers and buy what they carry back. Say “vendor buy” beside me to see my goods.',
  banker: 'I keep gold and goods safe in the vault. Say “bank” at my counter.',
  healer: 'I call lost spirits back to their bodies. Seek me here if you fall on the road.',
  trainer: 'I teach the first lessons in a discipline. Say “train” beside me to ask for a lesson.',
  questgiver: 'I commission travelers for a journey. Speak to me directly to accept the work.',
};
const aliases = {
  name: 'name',
  'your name': 'name',
  'what is your name': 'name',
  'who are you': 'name',
  job: 'job',
  'your job': 'job',
  'what do you do': 'job',
  rumor: 'rumor',
  rumors: 'rumor',
  rumour: 'rumor',
  rumours: 'rumor',
  'any rumors': 'rumor',
  'any rumours': 'rumor',
  where: 'where',
  'where am i': 'where',
  location: 'where',
  directions: 'where',
  trade: 'trade',
  'what do you trade': 'trade',
  hunt: 'hunt',
  'where can i hunt': 'hunt',
  'vendor buy': 'shop',
  'vendor sell': 'shop',
  bank: 'bank',
  train: 'train',
};
const serviceRole = { shop: 'vendor', bank: 'banker', train: 'trainer' };
const title = { vendor: 'Outfitter', banker: 'Treasurer', healer: 'Chirurgeon', trainer: 'Marshal' };
const patrons = new Map(EXPEDITIONS.map((d) => [d.giver.id, d.town.toLowerCase()]));
const authoredHarbor = new Set(['mercer', 'tallis', 'elen', 'captain']);
const normalize = (s) =>
  String(s || '')
    .trim()
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[!.?]+$/, '')
    .trim()
    .replace(/\s+/g, ' ');
function city(e) {
  if (Object.hasOwn(towns, e.settlement)) return e.settlement;
  if (patrons.has(e.id)) return patrons.get(e.id);
  if (authoredHarbor.has(e.id)) return 'greyhaven';
  return null;
}
export function citizenName(e) {
  const town = city(e),
    i = roles.indexOf(e.kind);
  if (!town || town === 'greyhaven' || i < 0 || e.id !== town + '-' + e.kind) return e.name;
  return towns[town].names[i] + ', ' + title[e.kind] + ' of ' + towns[town].place;
}
function utterance(words, e) {
  if (Object.hasOwn(aliases, words)) return { keyword: aliases[words], addressed: false };
  const name = normalize(citizenName(e)).split(',')[0];
  const addresses = [name, name.split(' ')[0], e.kind];
  for (const address of addresses) {
    if (!address || !words.startsWith(address)) continue;
    const rest = words.slice(address.length);
    if (!/^[,: ]/.test(rest)) continue;
    const phrase = rest.replace(/^[,: ]+/, '');
    if (Object.hasOwn(aliases, phrase)) return { keyword: aliases[phrase], addressed: true };
  }
  return null;
}
export function answerSpeech(c, people, words, selectedId) {
  if (c.dead || c.sailing || c.transit) return null;
  const said = normalize(words),
    answers = [];
  for (const e of people) {
    if (!Object.hasOwn(jobs, e.kind) || e.alive === false) continue;
    const reach = Math.max(Math.abs(c.x - e.x), Math.abs(c.y - e.y));
    if (reach > 2) continue;
    const parsed = utterance(said, e);
    if (!parsed) continue;
    if (serviceRole[parsed.keyword] && serviceRole[parsed.keyword] !== e.kind) continue;
    answers.push({ e, reach, ...parsed });
  }
  answers.sort(
    (a, b) =>
      Number(b.addressed) - Number(a.addressed) ||
      Number(b.e.id === selectedId) - Number(a.e.id === selectedId) ||
      a.reach - b.reach ||
      a.e.id.localeCompare(b.e.id, 'en'),
  );
  if (!answers.length) return null;
  const { e, keyword, reach } = answers[0],
    name = citizenName(e),
    locale = towns[city(e)] || towns.greyhaven;
  if (serviceRole[keyword])
    return reach === 1 || reach === 0
      ? { actor: e, service: true }
      : { actor: e, reply: 'Come closer and I will attend to you.' };
  if (keyword === 'name') return { actor: e, reply: 'I am ' + name + '.' };
  if (keyword === 'job') return { actor: e, reply: jobs[e.kind] + ' ' + locale.work };
  return { actor: e, reply: locale[keyword] };
}
