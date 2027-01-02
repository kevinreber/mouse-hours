// Quests, trades and everything anyone says. A dialogue node is { t: [lines], c: [[label, fn]] };
// fn may return the next node. S is the save, G has the verbs (give, take, pay, rep, stage...).
export const TRIBES = {
  mice: { n: 'The Baseboard', c: '#ffcf3a', d: 'Your family. Forty tails behind one wall.' },
  rats: { n: 'The Heap', c: '#ff6b4a', d: 'Rats. They run the alley, the tracks and a pawnshop.' },
  squirrels: { n: 'The Acorn Exchange', c: '#e09a4c', d: 'Squirrels. Bankers with excellent balance.' },
  pigeons: { n: 'The Ledge', c: '#8fd0dc', d: 'Pigeons. They see everything and repeat it for bread.' },
};
export const rank = v => v <= -2 ? 'Enemies' : v < 0 ? 'Wary' : v < 2 ? 'Neutral' : v < 4 ? 'Friends' : 'Family';
import { canStart, goal, NEED } from './friday.js';
const has = (S, k) => (S.inv[k] || 0) > 0, count = (S, p) => Object.keys(S.taken).filter(k => k.startsWith(p)).length;
const LARDER = ['cheddar', 'strawberry', 'heel'];

export const STAGES = [
  { q: 'Empty larder', o: () => 'Talk to Mama Brie', at: () => ['burrow', 'mama'] },
  { q: 'Empty larder', o: S => `Raid Apartment 4B: ${LARDER.map(k => (has(S, k) ? '✓ ' : '') + ({ cheddar: 'cheddar (counter)', strawberry: 'strawberry (big table)', heel: 'sourdough (coffee table)' })[k]).join(', ')}`, at: S => ['apartment', LARDER.find(k => !has(S, k)) || 'exit'] },
  { q: 'Empty larder', o: () => 'Bring the food home to Mama Brie', at: () => ['burrow', 'mama'] },
  { q: 'The toll', o: S => has(S, 'pizza') ? 'Take the pizza to Knuckles at the alley gate' : S.flags.met_knuckles ? 'Find a pizza slice for Knuckles, or ask Duchess the pigeon for another way in' : 'Find a way into the rats\' alley', at: S => ['street', S.flags.met_knuckles && !has(S, 'pizza') ? 'pizza' : 'knuckles'] },
  { q: 'The Don', o: S => S.flags.heap_ok ? 'See Don Provolone' : 'Sneak past the guards to Don Provolone', at: () => ['alley', 'don'] },
  { q: 'The Golden Cap', o: S => S.flags.met_chestnut ? `Get the Golden Cap: trade 5 acorns (${S.inv.acorn || 0}/5), climb up and steal it, or hire the pigeons` : 'Find the squirrels\' oak in Tompkins Green', at: S => ['park', S.flags.met_chestnut && (S.inv.acorn || 0) < 5 ? ([1, 2, 3, 4, 5].map(i => 'acorn' + i).find(k => !S.taken[k]) || 'chestnut') : 'chestnut'] },
  { q: 'The Golden Cap', o: () => 'Bring the Golden Cap to Don Provolone', at: () => ['alley', 'don'] },
  { q: 'Third-Rail Rosie', o: () => 'Find Rosie on the far platform at Crumb St', at: () => ['subway', 'rosie'] },
  { q: 'Third-Rail Rosie', o: S => (S.inv.battery || 0) >= 3 ? 'Bring the batteries to Rosie' : `Find batteries for Rosie's radio (${S.inv.battery || 0}/3)`, at: S => ['subway', (S.inv.battery || 0) >= 3 ? 'rosie' : [1, 2, 3].map(i => 'battery' + i).find(k => !S.taken[k]) || 'rosie'] },
  { q: 'The Manchego job', o: () => 'Take the wheel of Manchego from the Lucky 7 Deli', at: () => ['bodega', 'manchego'] },
  { q: 'The Manchego job', o: () => 'Get out through the cellar hatch!', at: () => ['bodega', 'exit'] },
  { q: 'The Midwinter Feast', o: () => 'Bring everything home to Mama Brie', at: () => ['burrow', 'mama'] },
  { q: 'Mouse hours', o: () => 'The city is yours. Finish favours and hunt for shinies.', at: () => null },
];
export const SIDE = [
  { id: 'star', n: 'A star for Nib', on: S => S.flags.q_star, done: S => S.flags.star_done, o: S => has(S, 'star') ? 'Give Nib the star' : 'Find the glowing star on top of the bookcase in 4B' },
  { id: 'harm', n: 'Grandpa\'s harmonica', on: S => S.flags.q_harm, done: S => S.flags.harm_done, o: S => has(S, 'harmonica') ? 'Return the harmonica' : 'Look under the sofa in 4B' },
  { id: 'fries', n: 'Fries for the Duchess', on: S => S.flags.q_fries, done: S => S.flags.fries_done, o: S => `Find French fries on Mulberry Street (${S.inv.fry || 0}/3)` },
  { id: 'filbert', n: 'The runaway squirrel', on: S => S.flags.q_filbert, done: S => S.flags.filbert, o: () => 'Find Filbert. He was last seen in the rats\' alley' },
  { id: 'friday', n: 'Pest control Friday', on: S => S.flags.note_read || S.flags.friday || S.stage >= 3, done: S => S.flags.friday === 2, o: S => S.flags.friday ? goal.o(S) : S.stage < 3 ? 'Tell Bodkin about the note on the fridge, once the larder is full' : 'Talk to Bodkin. He has news about the yellow note in 4B' },
  { id: 'daisy', n: 'Knuckles in love', on: S => S.flags.q_daisy, done: S => S.flags.rosie_love, o: S => has(S, 'daisy') ? 'Take the winter daisy to Rosie in the subway' : 'Pick the winter daisy by the big rock in Tompkins Green' },
];

const bye = l => [l, () => null];
export function talk(id, G) {
  const S = G.S, f = S.flags, N = (t, ...c) => ({ t: [].concat(t), c });
  const D = {
    mama() {
      if (f.friday === 1) return f.nib_free ? N(['NIB! Oh, my heart. Come here. No, come HERE. Why are you sticky?', 'Pip, you went back in there for the little one. Tonight you sit in the good spool.'], ['It was nothing.', () => { f.friday = 2; G.heart(); G.crumbs(40); G.shiny(2); G.log('Pest control Friday: survived'); G.refresh(); return N(['Listen... he\'s leaving. He told the giant there are no mice in 4B. He charged two hundred and eighty dollars.', f.frank_glued ? 'And he went down the stairs with a glue board on his boot. Nib wants me to say that part twice.' : 'Bodkin has the invoice. He wants to frame it.', 'No more traps in 4B, love. Here: one more heart, and two shinies Nib had hidden in the bow.']); }]) : N(['Nib went after that man\'s "free house", and the hole is no place for a four-week-old tonight.', 'Everything else can wait, Pip. Bring my baby home.']);
      if (S.stage === 0) return N(['There you are, Pip. Come look at this larder.', 'One button. Half a raisin. We are not eating the button.', 'The giant in 4B left food out again: cheddar on the counter, a strawberry on the big table, sourdough by the sofa.', 'Dish towels, tablecloths and curtains are all ladders if you have claws. Stay in the shadows, and if he sees you, get under something.'], ['I\'ll be back before the kettle boils.', () => { G.stage(1); return N('Take the hole marked 4B. And Pip? The metal thing with the cheese on it is NOT a gift. Creep, never run, near a trap.'); }], ['What happens if he catches me?', () => { G.stage(1); return N('A slipper, mostly. You have three hearts. Milk drops mend them. Now go on, the hole marked 4B.'); }]);
      if (S.stage === 1) return N('Cheddar, strawberry, sourdough. All three, love. Press your nose to the air if you lose the scent.');
      if (S.stage === 2) { LARDER.forEach(k => { G.take(k); f['dish_' + k] = 1; }); G.crumbs(15); G.stage(3); return N(['Oh, look at you! The little ones will sleep full tonight.', 'But tonight is only Tuesday\'s problem. Midwinter is coming, and there used to be a Feast.', 'Rats, squirrels, pigeons, mice. One table. Then came the Great Bagel Dispute, and nobody has shared a crumb since.', 'I want that table back. We need four real dishes: chestnuts, a bagel, a churro, and one proper cheese.'], ['Where do I start?', () => N(['With the rats. Nothing moves in this neighbourhood without Don Provolone, and he sits at the back of the alley.', 'Take the hole marked OUTSIDE. Cars are loud, but they are hollow underneath. Mind the wheels.'])]); }
      if (S.stage === 11) return N(['Is that... an entire wheel of Manchego?', 'Pip. You ridiculous, wonderful mouse. Call everyone. CALL EVERYONE.'], ['Light the candles.', () => { G.take('manchego'); f.dish_manchego = 1; G.ending(); }]);
      if (f.ended) return N(S.rep.rats >= 2 && S.rep.squirrels >= 2 && S.rep.pigeons >= 2 ? 'Look at them. A rat passing a squirrel the salt. I never thought I\'d see it.' : 'A good feast. There are still empty seats, though. Do some favours out there and see who turns up.');
      return N(['Four dishes, one table. You\'re doing it, Pip.', S.crumbs > 20 ? 'Your cheeks are full. Bodkin will trade those crumbs for something useful.' : 'Fill your cheeks while you\'re out. Bodkin builds things for crumbs.']);
    },
    gouda() {
      if (has(S, 'harmonica')) { G.take('harmonica'); f.harm_done = 1; G.heart(); return N(['My harmonica! It still smells of sofa.', 'Your grandmother danced to this on a windowsill. The whole city was lit up behind her.', 'Here, my lucky cheese rind. It puts heart in a mouse. One more heart, to be exact.']); }
      if (!f.q_harm) return N(['In my day we walked to the kitchen uphill, both ways. The floors sloped.', 'I lost something, you know. A tiny harmonica. It rolled under the sofa in 4B in the winter of the big snow.'], ['I\'ll look under the sofa.', () => { f.q_harm = 1; G.log('New favour: Grandpa\'s harmonica'); return N('Good pup. The vacuum patrols there. It is round, stupid, and rather pleasant to ride.'); }], ['Tell me about the gangs.', D.lore], bye('Another time, Grandpa.'));
      return D.lore();
    },
    lore: () => N(['The Heap are rats. Loud, proud, and they never forget a favour. Or a debt.', 'The Acorn Exchange are squirrels. Everything is a loan to a squirrel. Read the bark carefully.', 'The Ledge are pigeons. They\'ll tell you anyone\'s business for bread, including yours.', 'Help one and another may sulk. But when you\'re in real trouble, friends open doors. Or cut the lights.']),
    nib() {
      if (f.friday === 1 && f.nib_free) return N('I lived in a HOUSE. It had a DOOR. Tell Mama I was brave.');
      if (f.friday === 1) return Object.keys(f.pest || {}).length < NEED ? N(['Pip! I got a free house! There was cheese in it. Then the door went.', 'I\'m not coming out. There\'s sticky floor and blue candy and a box that SCREAMS.', 'Make them stop and I\'ll come. That\'s the law.'], ['Sit tight.', () => null]) : N(['It went quiet! You did it!', 'The door has a pin. It\'s going to be really, really loud.'], ['Hold on to my neck. (Pull the pin)', () => { G.freeNib(); return null; }], bye('Give me a moment.'));
      if (has(S, 'star')) { G.take('star'); f.star_done = 1; G.shiny(3); G.crumbs(20); return N(['IT GLOWS. IT GLOWS IT GLOWS IT GLOWS.', 'You can have my treasures. All three. I don\'t need them, I have a STAR.']); }
      if (!f.q_star) return N(['Pip Pip Pip! There is a STAR in 4B.', 'A real one. It fell off the ceiling and landed on top of the bookcase. It glows green.', 'I would climb the curtain myself but Mama says I am "four weeks old".'], ['I\'ll get you your star.', () => { f.q_star = 1; G.log('New favour: A star for Nib'); return N('PROMISE? You promised. That\'s the law now.'); }], bye('Maybe when I\'m less busy.'));
      return N(f.star_done ? 'I named it Gary.' : 'Bookcase. Curtain. Top. Star. I drew you a map but then I ate it.');
    },
    bodkin() {
      const start = () => { f.friday = 1; f.pest = {}; G.log('Pest control Friday has begun'); G.sync(); return N(['The hole marked 4B. Watch the man\'s headlamp.', 'And Pip... has anyone seen Nib since supper?']); };
      if (f.friday === 1) return D.shop(f.nib_free ? 'You got the pup! Go on, Mama first. Then we talk upgrades.' : 'Dust for glue, corks for bait, teeth for wires. And hop over the screaming.');
      if (canStart(S)) return N([f.note_read ? 'You read the yellow note too? PEST CONTROL. FRIDAY. Pip, what day do you think it is?' : 'There is a yellow note on the fridge in 4B. It says PEST CONTROL FRIDAY. Pip, it is Friday.', 'His name is Frank. He has a van with a dead mouse painted on it. The mouse is SMILING.'], ['How do we stop him?', () => N([`We don't stop him. We embarrass him. Spoil ${NEED} of his traps and he'll tell the giant there's nothing here.`, 'Glue boards: jump them, or kick dust on them. Bait boxes: cork them, and leave the blue candy alone. The plug-in screamers: hop over the noise and chew the wire.', 'Snappers you know. And if he chases you, remember that he can step in glue as well as anybody.'], ['I\'m going in.', start], bye('Let me get ready first.'))], ['Show me the workbench first.', () => D.shop('Quickly, then.')], bye('Not tonight.'));
      if (f.friday === 2 && !f.framed) { f.framed = 1; return D.shop('Zero mice found. ZERO. I hung the invoice by the stamps. Now, what are you buying?'); }
      return D.shop('Bodkin\'s Fixes. If it\'s broken I fix it. If it isn\'t, I improve it until it is.');
    },
    shop(line) {
      const U = [['shoes', 'Rubber-band shoes: run faster', [25, 55]], ['spring', 'Pen-spring heels: jump higher', [35, 70]], ['thimble', 'Thimble helmet: one more heart', [30, 65]], ['whisk', 'Waxed whiskers: smell twice as far', [20]]];
      const c = U.filter(([k, , p]) => (S.up[k] || 0) < p.length).slice(0, 4).map(([k, n, p]) => { const cost = p[S.up[k] || 0]; return [`${n} (${cost} crumbs)`, () => { if (!G.pay(cost)) return D.shop(`That's ${cost} crumbs and you have ${S.crumbs}. I respect the confidence.`); S.up[k] = (S.up[k] || 0) + 1; if (k === 'thimble') G.heart(); G.applyUp(); return D.shop('There. Don\'t get it wet, don\'t get it hot, don\'t ask what it was.'); }]; });
      return c.length ? N(line, ...c, bye('Just looking.')) : N('You own everything I\'ve ever made. You\'re basically a Swiss Army mouse.');
    },
    knuckles() {
      if (S.stage < 3) return N('Beat it, crumb.');
      if (S.stage > 3) {
        if (f.rosie_love) return N('She said yes to a WALK. Along the TRACKS. I bought a second hat.');
        if (f.snuck && !f.heap_ok) return N('How\'d you get in there?! I was looking at a bird for ONE second!');
        if (!f.q_daisy) return N(['Hey. Pip, right? You go places. Can I ask you something, and if you laugh I\'ll sit on you.', 'There\'s a rat in the subway. Rosie. She runs a radio show for nobody. I listen every night.', 'She said once, on the air, that she never saw a flower in winter.'], ['I\'ll find her one.', () => { f.q_daisy = 1; G.log('New favour: Knuckles in love'); return N('By the big rock in the Green, they say. Tell her it\'s from a listener. No! Tell her it\'s from me. NO. You decide.'); }], bye('I\'m not laughing. Ask me later.'));
        return N('Any flower yet? No rush. I\'m fine. I\'m totally fine.');
      }
      f.met_knuckles = 1;
      if (has(S, 'pizza')) return N(['Is that... pepperoni? With the crust ON?'], ['It\'s yours. Let me see the Don.', () => { G.take('pizza'); G.rep('rats', 2); f.dealt_pizza = f.heap_ok = 1; G.stage(4); return N(['*muffled* You\'re all right, mouse.', 'Go on in. Tell the boys Knuckles vouches for you. Don\'t touch the bottle caps.']); }], ['Half now, half when I\'m out.', () => { G.take('pizza'); G.rep('rats', 1); G.crumbs(12); f.dealt_pizza = f.heap_ok = 1; G.stage(4); return N('Ha! You bargain like a rat. Fine. Half. Get in before I finish it and change my mind.'); }]);
      return N(['Whoa, whoa. This here\'s the Heap. Private garbage.', 'You wanna see the Don, there\'s a toll. One slice of pizza. A real one, with the crust. There\'s one across the street and I am not allowed to leave my post.'], ['One slice. Got it.', () => null], ['And if I just walk past you?', () => N('Then I sit on you. Try the pigeon if you like tricks. Duchess. On the blue crate. Can\'t stand her.')], ['Would 30 crumbs do?', () => { if (!G.pay(30)) return N(`You got ${S.crumbs}. Thirty, or a slice.`); f.dealt_pizza = f.heap_ok = 1; G.rep('rats', 1); G.stage(4); return N('Crumbs spend. Go on through.'); }]);
    },
    duchess() {
      if ((S.inv.fry || 0) >= 3 && f.q_fries) { G.take('fry', 3); f.fries_done = 1; f.intel = 1; G.rep('pigeons', 2); return N(['Three fries! Still warm! Well, not frozen!', 'You are a darling. In return, the Ledge will keep its eyes open for you.', 'Every shiny in this city, dear. We\'ll mark them on your map. We see ALL the shiny things.']); }
      const c = [];
      if (S.stage === 3) { f.met_knuckles = 1; c.push(['Get me past Knuckles. (10 crumbs)', () => { if (!G.pay(10)) return N('Ten crumbs, dear. Gossip is free but flapping is labour.'); f.snuck = 1; G.rep('pigeons', 1); G.rep('rats', -1); G.stage(4); return N(['Consider it done. I shall land on his hat.', 'The way is open, but the guards inside won\'t have heard of you. Keep to the walls until you reach the Don.']); }]); }
      if (!f.q_fries) c.push(['Do you ever need anything fetched?', () => { f.q_fries = 1; G.log('New favour: Fries for the Duchess'); return N(['French fries, dear. Three. There\'s one by the hot dog cart, one under a parked car, one across the road.', 'I would go myself, but I have been hit by that taxi twice and I\'m starting to take it personally.']); }]);
      c.push(['What\'s the word on the street?', D.gossip], bye('Fly safe, Duchess.'));
      return N(f.fries_done ? 'My favourite rodent! Sit, sit. You will not believe what the squirrels are saying.' : ['Coo. A mouse, in daylight! Well, lamplight.', 'I am the Duchess of this block. I know what everybody dropped and where.'], ...c);
    },
    gossip() {
      const g = [['The cat at the Lucky 7? Papaya. She can\'t reach the counter and she cannot fit under a shelf. Vain about both.'], ['The Don lost a golden bottle cap to the squirrels in a card game. He tells people it was "borrowed".'], ['Trains don\'t stop here at night. But there\'s a gutter between the rails, and a mouse lying in it doesn\'t get a scratch.'], ['Cars, dear. Hollow underneath! It\'s only the wheels that hate you.'], ['If the Heap likes you, they\'ll chew the power line at the deli. If WE like you, well, cats adore a pigeon at the window.'], ['A hawk took a nap on the water tower. When its shadow finds you in the Green, get beneath something.']];
      f.g = ((f.g || 0) + 1) % g.length; return N(g[f.g], ['Tell me another.', D.gossip], bye('Useful. Thank you.'));
    },
    don() {
      if (S.stage === 4) {
        const sn = !f.heap_ok; f.heap_ok = 1; G.calm();
        return N([sn ? 'You walked past my guards. Uninvited. Into MY dumpster.' : 'So. Knuckles says you\'re all right.', sn ? '...I like it. Boys! Leave the mouse alone.' : 'Come in, sit. Not on that. That\'s my mother.', 'Your mama wants a feast. I remember the feasts. I remember who walked out, too. It was over a bagel. MY bagel.', 'I got a new one. Everything on it. It\'s yours, if you get back what\'s mine: the Golden Cap. The squirrels in Tompkins Green took it.'], ['I\'ll get your cap.', () => { G.stage(5); return N('Buy it, steal it, talk it out of the tree. I don\'t care how. But they\'ll care how.'); }], ['How did they take it?', () => { G.stage(5); return N('I had three kings. She had three kings. That\'s six kings, Pip. SIX. Go get my cap.'); }]);
      }
      if (S.stage === 5) return N('The Green, mouse. Big oak. Fancy squirrels. My cap.');
      if (S.stage === 6) return N(['Let me see it. Let me SEE it.', '...Bellissimo.'], ['One everything bagel, please.', () => { G.take('cap'); f.dish_bagel = 1; G.rep('rats', 2); G.stage(7); return N(['A deal is a deal. My nephews will roll it over to your mama.', 'You want a churro, you want a way into the deli? Talk to Third-Rail Rosie. She\'s down at Crumb St, on the far platform.', 'Here\'s a MetroCard. It has $1.10 on it. Don\'t spend it all.']); }], ['Will you come to the feast?', () => { G.take('cap'); f.dish_bagel = 1; G.rep('rats', 3); G.stage(7); return N(['...With the squirrels there? Hm.', 'You got nerve. I\'ll think about it. Take the bagel. And this MetroCard.', 'Rosie, down at Crumb St, far platform. She\'s got the churro, and the key to the deli.']); }]);
      return N(S.rep.rats >= 2 ? 'My favourite mouse! When you hit that deli, the lights are gonna have a little accident. You didn\'t hear it from me.' : 'You did your job. The Heap remembers. It also remembers the other stuff.');
    },
    thugA: () => N(['Name\'s Two-Tone. On account of the scarf. I only got the one tone otherwise.', 'You need something shiny traded, see Patty by the yellow awning.']),
    patty(line) {
      const U = [['cork', 'Umbrella scrap: hold jump to glide', 6], ['musk', 'Eau de Garbage: harder to notice', 5], ['rind', 'Aged rind: one more heart', 8]];
      const c = U.filter(([k]) => !S.up[k]).map(([k, n, p]) => [`${n} (${p} shinies)`, () => { if (S.shinies < p) return D.patty(`You're ${p - S.shinies} short, hon. Shinies, not feelings.`); S.shinies -= p; S.up[k] = 1; if (k === 'rind') G.heart(); G.applyUp(); G.rep('rats', 1); return D.patty('Pleasure. No refunds, no receipts, no witnesses.'); }]);
      return N(typeof line === 'string' ? line : ['Pawnshop Patty. Everything here is legally found.', 'I take shinies. Buttons, marbles, pennies. Every place has five, if you\'ve got the nose for it.'], ...(c.length ? c : [['You\'re sold out!', () => N('First time ever, hon. I might take a holiday. In a different bin.')]]), bye('I\'ll keep looking.'));
    },
    filbert() {
      f.met_filbert = 1;
      if (!f.q_filbert) return N(['Shh! I\'m not a squirrel. I\'m a rat. With... a condition. Of the tail.', 'My aunt runs a bank in a tree. She wants me to count acorns until I die. The rats have CARD GAMES.']);
      return N(['Aunt Chestnut sent you, didn\'t she?', 'Out here I\'m somebody. I\'m "Fil the Tail". What would you do?'], ['Go home. She\'s worried sick.', () => { f.filbert = 'home'; G.rep('squirrels', 2); G.rep('rats', -1); G.refresh(); return N(['She\'s worried? She said that? With her face?', '...All right. But I\'m keeping the scarf.']); }], ['Stay. I\'ll tell her you\'re happy.', () => { f.filbert = 'stay'; G.rep('rats', 2); G.rep('squirrels', -1); G.crumbs(20); return N('Really? You\'d do that? Here, take my winnings. Fil the Tail pays his debts!'); }], bye('I need to think about it.'));
    },
    filbert2: () => N('I introduced card games at the Exchange. Aunt Chestnut has already won eleven branches.'),
    chestnut() {
      f.met_chestnut = 1;
      if (S.stage === 5) {
        if ((S.inv.acorn || 0) >= 5) return N(['Five acorns. Unbitten. Grade A.', 'The Exchange honours its contracts. The Golden Cap is yours, and as a loyalty bonus, one sack of roasted chestnuts.'], ['Pleasure doing business.', () => { G.take('acorn', 5); G.give('cap'); f.cap_gone = f.dish_chestnuts = 1; G.rep('squirrels', 2); G.stage(6); G.refresh(); return N('For the feast, is it? Hm. We were invited once. The rat cheated at cards. Do say hello to him.'); }]);
        return N(['Welcome to the Acorn Exchange. Do you have an appointment? No? How refreshing.', 'The Golden Cap is a reserve asset. It lives in the hollow above us and it is not for sale.', 'It is, however, for trade. Five acorns fell from our books and rolled across the Green. Return them and we\'ll talk.', 'The rope is for staff only.'], ['Five acorns. Deal.', () => N('Do stay near cover. We\'ve lost three auditors to that hawk.')], ['Anything else you need?', D.neph], bye('Nice rope.'));
      }
      if (S.stage < 5) return N('By appointment only.');
      if (f.cap_stolen && S.rep.squirrels < 2 && !f.squared) return N(['You have some nerve. A theft, from a BANK.', 'There is a fine. Twenty-five crumbs squares the ledger.'], ['Pay the fine. (25 crumbs)', () => { if (!G.pay(25)) return N('Insufficient funds. Story of this city.'); f.squared = f.dish_chestnuts = 1; G.rep('squirrels', 3); return N('Balanced. I admire a debtor who returns. Take some chestnuts for your table, too.'); }], ['Anything else you need?', D.neph], bye('Worth it.'));
      return !f.filbert && !f.q_filbert ? D.neph() : N(S.rep.squirrels >= 2 ? 'Our valued client! When you visit the Lucky 7, look for a rope at the counter. A small courtesy from the Exchange.' : 'Your account is open. Barely.');
    },
    neph() {
      const f = S.flags; if (f.filbert === 'home') return N('Filbert is home, he owes me eleven branches, and I have never been happier. Do not tell him.'); if (f.filbert === 'stay') return N('Happy, is he? With the RATS? Hm. I see. Thank you for telling me the truth.');
      f.q_filbert = 1; G.log('New favour: The runaway squirrel'); return N(['My nephew, Filbert. He has run off to live in an alley with rats.', 'If you should see a squirrel pretending very badly to be a rat, tell him his aunt would like a word.']);
    },
    hazel(line) {
      return N(typeof line === 'string' ? line : 'Currency desk! Crumbs to shinies, shinies to crumbs. Our rates are terrible and final.', ['Buy 1 shiny (12 crumbs)', () => { if (!G.pay(12)) return D.hazel('Declined. Oh, I do love saying that.'); G.shiny(1); return D.hazel('One shiny. Please don\'t lick it.'); }], ['Sell 1 shiny (8 crumbs)', () => { if (S.shinies < 1) return D.hazel('You can\'t short a shiny you don\'t have.'); S.shinies--; G.crumbs(8); return D.hazel('Eight crumbs. Count them. I did, twice.'); }], bye('I\'ll hold for now.'));
    },
    coo() {
      const c = [];
      if (S.stage === 5) c.push(['Could your flock lift a golden cap? (20 crumbs)', () => { if (!G.pay(20)) return N('Twenty crumbs, sailor. A fleet flies on its stomach.'); G.give('cap'); f.cap_gone = 1; G.rep('pigeons', 2); G.rep('squirrels', -1); f.cap_stolen = 1; G.stage(6); G.refresh(); return N(['ALL WINGS! Operation Shiny Hat!', '...Done. They never look up. Squirrels! Living in a TREE, and they never look up.']); }]);
      if (!f.coo_gift) c.push(['Any wisdom for a small sailor?', () => { f.coo_gift = 1; G.crumbs(10); G.rep('pigeons', 1); return N(['Bread is a tide, little sailor. It comes in and it goes out.', 'Here. Ten crumbs of it. That\'s the tide coming in.']); }]);
      c.push(['Heard anything?', D.gossip], bye('Aye aye.'));
      return N(['Admiral Coo, commanding the statue. We took it in \'09 and we hold it still.', S.rep.pigeons >= 2 ? 'Friend of the flock! When you face that cat, we\'ll put on a show at the window.' : 'State your business. Bread is a business.'], ...c);
    },
    rosie() {
      if (has(S, 'daisy')) { G.take('daisy'); f.rosie_love = 1; G.rep('rats', 2); return N(['...Is that a flower? In winter?', 'From Knuckles? Big Knuckles, with the little hat? He LISTENS?', 'This is Third-Rail Rosie, and tonight\'s first song goes out to a rat at a gate.'], ['Aww.', () => D.rosie()]); }
      if (S.stage === 7) return N(['You\'re live on Third-Rail Radio! Or you would be, if I had any power.', 'Name\'s Rosie. I\'ve got a churro as long as your whole family and a key to the Lucky 7\'s cellar.', 'I\'ll swap both for three batteries. There\'s one on the luggage on the near side, one down between the rails, and one by the bins on this side.'], ['Between the rails?', () => { G.stage(8); return N('Train comes every twenty seconds or so. When it does, lie flat in the gutter in the middle. It goes right over. The copper rail on this side bites, so go under it, never over.'); }], ['Batteries. On it.', () => { G.stage(8); return N('Ladders go down to the tracks on both sides. Yellow ones. When the light comes, get in the middle gutter and think thin thoughts.'); }]);
      if (S.stage === 8) return (S.inv.battery || 0) >= 3 ? N(['Double-As! Full ones! Oh, you beautiful rodent.', 'Testing, testing. Good evening, underground!'], ['The churro and the key?', () => { G.take('battery', 3); f.dish_churro = 1; G.rep('rats', 1); G.stage(9); return N(['Churro\'s already on its way to your mama. Here\'s the key: cellar hatch, across the street, under the yellow awning.', 'The cheese is up on the deli counter. There\'s a stack of crates on the left side. The cat is called Papaya, and she is not on the radio for a reason.', 'Anybody who owes you a favour, tonight\'s the night they\'ll pay it.']); }]) : N('Three batteries. Luggage, rails, bins. Think thin thoughts.');
      return N('You\'re listening to Third-Rail Radio. The weather tonight: still a tunnel.');
    },
    g1: () => N(['The Don does not cry. This is onion. From the bagel.', 'Tell your mama: same time next year. I\'ll bring the bagel. AGAIN.']),
    g2: () => N(['I have audited this feast and I find it... in surplus.', 'The rat dealt me three kings. I let him win. Do not repeat that.']),
    g3: () => N('Everyone is here, darling, and I shall be talking about it until spring.'),
    g4: () => N('He\'s parking his hat. Third-Rail Radio, live from the Baseboard, and we are NOT taking requests from the Don.'),
  };
  return D[id] ? D[id]() : N('...');
}
