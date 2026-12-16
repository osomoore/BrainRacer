/** Faery Tale aspects and variants. Ids, names, stats and tags follow docs/FAERY.md. */
import type { AspectDef, StatId, Variant } from '../../core/types';

export const FAERY_ASPECTS: readonly AspectDef[] = [
  { id: 'clothes', label: 'Clothes', starters: ['clothes.leafDress', 'clothes.furCoat'], visibleFromTop: true },
  { id: 'wings', label: 'Wings', starters: ['wings.leaf', 'wings.dragonfly'], visibleFromTop: true },
  { id: 'wand', label: 'Wand', starters: ['wand.sparkle', 'wand.shrink'], visibleFromTop: true },
  { id: 'element', label: 'Element', starters: ['element.wind', 'element.fire'], visibleFromTop: true },
  { id: 'shoes', label: 'Shoes', starters: ['shoes.barefoot', 'shoes.climbing'], visibleFromTop: true },
  { id: 'lantern', label: 'Lantern', starters: ['lantern.none', 'lantern.glowMoss'], visibleFromTop: true },
  { id: 'head', label: 'Head', starters: ['head.hair', 'head.woolenCap'], visibleFromTop: true },
  { id: 'song', label: 'Song', starters: ['song.humming', 'song.lullaby'], visibleFromTop: false },
  { id: 'extra', label: 'Extra', starters: ['extra.none', 'extra.umbrella'], visibleFromTop: true },
  { id: 'friend', label: 'Friend', starters: ['friend.onFoot', 'friend.squirrel'], visibleFromTop: true },
];

type S = Partial<Record<StatId, number>>;
const v = (id: string, name: string, stats: S, tags: string[], note: string): Variant =>
  ({ id, aspect: id.split('.')[0], name, stats, tags, note });

export const FAERY_VARIANTS: readonly Variant[] = [
  // Clothes
  v('clothes.leafDress', 'Leaf Dress', {}, ['natural', 'camo:leaf'], 'Default dress; blends with leaves.'),
  v('clothes.ballGown', 'Ball Gown', { style: 5, quiet: -1, speed: -1, fly: -1 }, ['fancy'], 'A fancy gown for the palace ball.'),
  v('clothes.barkArmor', 'Bark Armor', { tough: 5, speed: -1, fly: -1, quiet: -1 }, ['armor', 'natural'], 'Strong armor made from bark.'),
  v('clothes.shadowCloak', 'Shadow Cloak', { quiet: 4, glow: -1, style: -1 }, ['cloak'], 'A quiet cloak that dims your glow.'),
  // Keep the saved part ID so existing owners and equipped outfits carry over.
  v('clothes.furCoat', 'Winter Dress', { warmth: 5, tough: 1, speed: -1, swim: -2 }, [], 'An icy-blue dress with warm quilted lining. It slows you down in water.'),

  // Wings
  v('wings.leaf', 'Leaf Wings', { fly: 1 }, ['wings', 'natural', 'camo:leaf'], 'Default wings; help you fly a little.'),
  v('wings.butterfly', 'Butterfly Wings', { fly: 3, style: 4 }, ['wings', 'fancy'], 'Pretty wings for flying in style.'),
  v('wings.dragonfly', 'Dragonfly Wings', { fly: 4, speed: 3, quiet: -1 }, ['wings'], 'Fast wings with a little flutter.'),
  v('wings.feathery', 'Feathery Wings', { fly: 3, quiet: 3, warmth: 2 }, ['wings'], 'Soft wings that fly quietly and keep you warm.'),
  v('wings.beetle', 'Beetle Wings', { fly: 2, tough: 4, speed: -1 }, ['wings', 'armor'], 'Strong beetle wings with a sturdy shell.'),

  // Wand
  v('wand.sparkle', 'Sparkle', { magic: 1 }, [], 'A little magic spark.'),
  v('wand.dazzle', 'Dazzle', { glow: 2, magic: 1, quiet: -1 }, ['dazzle'], 'Bright magic that can be seen from far away.'),
  v('wand.enlarge', 'Enlarge', { magic: 2, carry: 1 }, ['enlarge'], 'Makes things in the world grow.'),
  v('wand.shrink', 'Shrink', { magic: 2, quiet: 1 }, ['shrink'], 'Makes things in the world small.'),
  v('wand.disenchant', 'Disenchant', { magic: 3 }, ['disenchant'], 'Breaks a spell.'),
  v('wand.enchant', 'Enchant', { magic: 3, style: 1 }, ['enchant'], 'Adds a little magic and style.'),

  // Element
  v('element.wind', 'Wind', { fly: 1, speed: 1 }, ['element:wind'], 'Wind helps you fly and move.'),
  v('element.fire', 'Fire', { glow: 2, warmth: 2 }, ['element:fire'], 'Fire gives light and warmth.'),
  v('element.ice', 'Ice', { tough: 1, warmth: -2 }, ['element:ice'], 'Ice helps you stay cool, but makes you less warm.'),
  v('element.water', 'Water', { swim: 3 }, ['element:water'], 'Water helps you swim.'),
  v('element.earth', 'Earth', { carry: 2, tough: 1 }, ['element:earth'], 'Earth makes you strong enough to carry more.'),

  // Shoes
  v('shoes.barefoot', 'Barefoot', { quiet: 1 }, ['natural'], 'Default bare feet; step quietly.'),
  v('shoes.ballet', 'Ballet Shoes', { quiet: 2, speed: 1, style: 2 }, [], 'Graceful shoes for quiet, quick steps.'),
  v('shoes.climbing', 'Climbing Boots', { climb: 4, tough: 1, quiet: -1 }, ['boots'], 'Boots for climbing high places.'),
  v('shoes.flippers', 'Flippers', { swim: 4, speed: -1, climb: -1 }, ['flippers'], 'Flippers help you swim but slow your steps.'),
  v('shoes.ruby', 'Ruby Slippers', { speed: 4, style: 3 }, ['fancy'], 'Fast, fancy ruby slippers.'),
  v('shoes.glass', 'Glass Slippers', { style: 5, speed: -1, tough: -1 }, ['fancy', 'glass'], 'Fancy glass slippers; walk with care.'),

  // Lantern
  v('lantern.none', 'No Lantern', {}, [], 'Default; carries no lantern.'),
  v('lantern.glowMoss', 'Glow Moss', { glow: 2, quiet: 1 }, ['natural'], 'Quiet light from glowing moss.'),
  v('lantern.moonBeam', 'Moon Beam', { glow: 3, magic: 1 }, [], 'A bright beam of moonlight.'),
  v('lantern.starlight', 'Starlight', { glow: 3, magic: 2, style: 2 }, ['fancy'], 'Bright, magical starlight.'),
  v('lantern.sunrise', 'Sunrise Shine', { glow: 4, warmth: 2 }, [], 'Bright light that brings warmth.'),

  // Head
  v('head.hair', 'Hairstyle', {}, [], 'Default hairstyle.'),
  v('head.leafBonnet', 'Leaf Bonnet', { quiet: 2 }, ['natural', 'camo:leaf'], 'A quiet bonnet made of leaves.'),
  v('head.woolenCap', 'Woolen Cap', { warmth: 3 }, ['furry'], 'A warm woolen cap.'),
  v('head.pointyHat', 'Pointy Hat', { magic: 2, style: 2 }, [], 'A pointy hat for magic and style.'),
  v('head.helmet', 'Helmet', { tough: 4, quiet: -1, style: -1 }, ['armor'], 'A strong helmet that is heavy and plain.'),

  // Song
  v('song.humming', 'Humming', { song: 1 }, [], 'Default; hum a little tune.'),
  v('song.love', 'Love Song', { song: 3, style: 2 }, ['song:love'], 'A lovely song, sung in style.'),
  v('song.lullaby', 'Lullaby', { song: 3, quiet: 2 }, ['song:lullaby'], 'A quiet song to help someone sleep.'),
  v('song.morning', 'Morning Song', { song: 3, glow: 1 }, ['song:morning'], 'A bright song for the morning.'),
  v('song.working', 'Working Song', { song: 3, carry: 2 }, ['song:working'], 'A song to help with a big job.'),
  v('song.wish', 'Wish Song', { song: 4, magic: 2 }, ['song:wish'], 'A song that carries a wish.'),

  // Extra
  v('extra.none', 'Empty Handed', {}, [], 'Default; carries no extra item.'),
  v('extra.bell', 'Bell', { song: 2 }, ['bell'], 'A little bell to ring.'),
  v('extra.loveNote', 'Love Note', { style: 1 }, ['loveNote'], 'A note that adds a little style.'),
  v('extra.umbrella', 'Umbrella', { tough: 2, warmth: 1, fly: 1 }, ['umbrella'], 'An umbrella for rain and wind.'),
  v('extra.pixieDust', 'Pixie Dust', { magic: 3, fly: 2, glow: 1 }, ['pixieDust'], 'Sparkly dust for magic, flying and light.'),
  v('extra.basket', 'Picnic Basket', { carry: 4, fly: -1, quiet: -1 }, ['basket'], 'Carries a lot, but is heavy and noisy.'),

  // Friend
  v('friend.onFoot', 'Just Me', {}, [], 'Default; travel with no friend along.'),
  v('friend.firefly', 'Fire Fly', { fly: 2, glow: 3, speed: 1 }, ['friend', 'friend:air'], 'A flying fire fly that glows.'),
  v('friend.squirrel', 'Squirrel', { climb: 4, speed: 2, carry: 1 }, ['friend', 'friend:ground'], 'A quick squirrel that climbs well.'),
  v('friend.frog', 'Frog', { swim: 3, climb: 1, carry: 1 }, ['friend', 'friend:water'], 'A frog for swimming and carrying.'),
  v('friend.bumblebee', 'Bumblebee', { fly: 3, speed: 2, carry: 1 }, ['friend', 'friend:air'], 'A speedy flying bumblebee.'),
  v('friend.seahorse', 'Seahorse', { swim: 5, carry: 1 }, ['friend', 'friend:water'], 'A seahorse for swimming and carrying.'),
];
