import { festivalContent } from './festival.ts';
import { ANY_GEM, type ContentInput } from './schema.ts';

type BuildingInput = ContentInput['buildings'][number];

/** A crafted good and its recipe. The sale value and depth are derived (see checkContent). */
type Row = [id: string, name: string, inputs: string[], multiplierPct: number, description: string];

/**
 * One row per crafted good, shallowest first.
 * Goods are things and occasions, never buildings or places, so players don't look for them in the build menu.
 * Worlds run on this tree, so it stays as it is: changes go in another set of content (apps/web/convex/game.ts).
 */
const crafted: Row[] = [
  // Depth 1: straight from raw goods.
  ['hay', 'Hay', ['clover'], 150, 'Clover that stayed out in the sun.'],
  ['kindling', 'Kindling', ['twig', 'twig'], 160, 'Twigs with somewhere to be.'],
  ['twine', 'Twine', ['twig', 'dew'], 170, 'Holds everything together, including this town.'],
  ['syrup', 'Maple Syrup', ['twig', 'dew', 'dew'], 180, 'From the one twig that happened to be maple.'],
  ['mulch', 'Mulch', ['twig', 'clover'], 150, 'Smells like progress.'],
  ['clover_tea', 'Clover Tea', ['dew', 'clover'], 150, 'Brewed until it stops tasting of lawn.'],
  ['batter', 'Batter', ['clover', 'clover', 'dew'], 170, 'Lumps are traditional.'],
  ['icicle', 'Icicle', ['dew', 'dew', 'dew'], 170, 'Dew that lost track of time.'],
  ['clay', 'Clay', ['pebble', 'dew', 'dew'], 160, 'Mud with prospects.'],
  ['mortar', 'Mortar', ['pebble', 'dew', 'pebble'], 150, 'Sets overnight. Do not sit on it.'],
  ['cobble', 'Cobble', ['pebble', 'pebble', 'pebble'], 150, 'Three pebbles that agreed to share a name.'],
  // With gems.
  ['twinkle', 'Twinkle', [ANY_GEM, 'dew'], 270, 'What a gem does when it thinks nobody is looking.'],
  ['trinket', 'Trinket', [ANY_GEM, ANY_GEM, 'twig'], 200, 'Two gems and a twig, which makes it art.'],
  ['marbles', 'Marbles', [ANY_GEM, ANY_GEM, ANY_GEM, 'pebble'], 270, 'Winner keeps all. The pebble is for practice.'],
  ['rainbow', 'Rainbow', [ANY_GEM, ANY_GEM, ANY_GEM, ANY_GEM, ANY_GEM], 350, 'Five burrows, five colours, one arc.'],

  // Depth 2. The starter's altars ask for burrow_brick by id, so it keeps that id.
  ['burrow_brick', 'Twig Brick', ['mortar', 'pebble', 'twig'], 170, 'Load-bearing, and proud of it.'],
  ['roof_tile', 'Roof Tile', ['clay', 'clay', 'kindling'], 170, 'Keeps the snow where it belongs.'],
  ['skipping_stones', 'Skipping Stones', ['cobble', 'cobble'], 150, 'Two cobbles and a small leap.'],
  ['cogwheel', 'Cogwheel', ['cobble', 'kindling'], 170, 'Round, with teeth. Harmless on its own.'],
  ['charcoal', 'Charcoal', ['kindling', 'hay', 'hay'], 200, 'Burned on purpose, this time.'],
  ['basket', 'Basket', ['twine', 'twine', 'twine'], 180, 'Holds anything except dew.'],
  ['yarn', 'Yarn', ['hay', 'hay', 'twine'], 190, 'Itchy, but it grows on you.'],
  ['picture_frame', 'Picture Frame', ['kindling', 'kindling', 'twine'], 180, 'Makes anything look deliberate.'],
  ['paper', 'Paper', ['mulch', 'mulch', 'dew'], 190, 'Mulch, flattened and asked to behave.'],
  ['paint', 'Paint', ['clay', 'clover', 'clover'], 190, 'Any colour you like, as long as it is clover.'],
  ['pancakes', 'Pancakes', ['batter', 'batter', 'syrup'], 180, 'One is a snack. Two is a plan.'],
  ['dumplings', 'Dumplings', ['batter', 'batter', 'clover_tea'], 180, 'Best eaten before they are counted.'],
  ['granola', 'Granola', ['hay', 'hay', 'syrup'], 190, 'Hay with a marketing budget.'],
  ['pot_of_tea', 'Pot of Tea', ['clay', 'clover_tea', 'clover_tea'], 190, 'Enough for two, or for one long morning.'],
  ['snow_cone', 'Snow Cone', ['icicle', 'syrup'], 190, 'Winter, with syrup on it.'],
  ['snowball', 'Snowball', ['icicle', 'dew'], 200, 'Round, for now.'],
  ['seedling', 'Seedling', ['mulch', 'mulch', 'clover'], 190, 'Small, green and optimistic.'],
  ['flower_pot', 'Flower Pot', ['clay', 'clay', 'mulch'], 170, 'Currently full of mulch and hope.'],
  ['bedroll', 'Bedroll', ['hay', 'hay', 'twig'], 190, 'Round, warm and slightly scratchy.'],
  ['ocarina', 'Ocarina', ['clay', 'clay', 'twig'], 180, 'Plays one note, with feeling.'],
  ['torch', 'Torch', ['kindling', 'twine', 'hay'], 180, 'Hold it by the other end.'],
  // With gems.
  ['lens', 'Lens', ['twinkle', 'cobble', 'dew'], 220, 'Ground on a cobble, with water and patience.'],
  ['wind_chimes', 'Wind Chimes', ['twinkle', 'twinkle', 'twine'], 180, 'The wind finally gets a say.'],
  ['fairy_lights', 'Fairy Lights', ['trinket', 'trinket', 'twine'], 160, 'No fairies were consulted.'],
  ['mosaic', 'Mosaic', [ANY_GEM, ANY_GEM, ANY_GEM, ANY_GEM, 'mortar'], 270, 'Four burrows fit together, if you squint.'],

  // Depth 3. From here on, many recipes have four or five inputs and need a large workshop.
  ['bed_warmer', 'Bed Warmer', ['burrow_brick', 'burrow_brick', 'charcoal'], 140, 'Two hot bricks and a great deal of trust.'],
  ['crocus', 'Crocus', ['skipping_stones', 'skipping_stones', 'mulch', 'mulch'], 130, 'First up every year. Nobody warns it about the snow.'],
  ['garden_human', 'Garden Human', ['clay', 'clay', 'clay', 'paint', 'paint'], 150, 'Stands on the lawn, fishing. Nobody knows why.'],
  ['barbecue', 'Barbecue', ['charcoal', 'charcoal', 'kindling', 'kindling'], 140, 'One groundhog cooks. Nine give advice.'],
  ['snowhog', 'Snowhog', ['snowball', 'snowball', 'twig', 'pebble'], 180, 'A snowman, done properly.'],
  ['mattress', 'Mattress', ['bedroll', 'bedroll', 'bedroll', 'yarn'], 150, 'Three bedrolls thick. Pea not included.'],
  ['clockwork', 'Clockwork', ['cogwheel', 'cogwheel', 'twine'], 150, 'Wind it up and stand back.'],
  ['bell', 'Bell', ['cobble', 'cobble', 'charcoal'], 150, 'Rung for dinner, weddings and hawks.'],
  ['drum', 'Drum', ['basket', 'paper', 'paper'], 150, 'A basket with opinions.'],
  ['scarf', 'Scarf', ['yarn', 'yarn', 'yarn'], 160, 'Long enough for two, if they are friends.'],
  ['mittens', 'Mittens', ['yarn', 'yarn'], 170, 'Sold in pairs, lost one at a time.'],
  ['pillow', 'Pillow', ['yarn', 'hay', 'hay'], 190, 'The quiet half of a good night.'],
  ['bunting', 'Bunting', ['paint', 'paint', 'twine', 'twine'], 150, 'Makes any rope a celebration.'],
  ['ink', 'Ink', ['charcoal', 'clover_tea', 'clover_tea'], 160, 'Dark, strong and nearly drinkable.'],
  ['kite', 'Kite', ['paper', 'paper', 'twine', 'twine'], 150, 'Paper with ambitions.'],
  ['mask', 'Festival Mask', ['paper', 'paper', 'paint'], 150, 'For looking like somebody else, badly.'],
  ['picnic_basket', 'Picnic Basket', ['basket', 'pancakes', 'pot_of_tea'], 140, 'Packed at dawn, finished by nine.'],
  ['hotpot', 'Hotpot', ['dumplings', 'dumplings', 'pot_of_tea'], 140, 'Started last winter. Still going.'],
  ['strong_coffee', 'Strong Coffee', ['charcoal', 'syrup', 'dew', 'dew'], 170, 'Mostly charcoal. Nobody has complained.'],
  ['window_box', 'Window Box', ['flower_pot', 'seedling', 'seedling'], 145, 'A meadow, to scale.'],
  ['sled', 'Sled', ['basket', 'kindling', 'kindling'], 160, 'Downhill is free.'],
  ['night_light', 'Night Light', ['burrow_brick', 'burrow_brick', 'torch'], 140, 'For hibernating with one eye open.'],
  // With gems.
  ['lantern', 'Lantern', ['torch', 'trinket', 'trinket'], 175, 'Bright enough to see your own shadow by.'],
  ['compass', 'Compass', ['cogwheel', 'twinkle', 'twinkle'], 210, 'Points north, which is rarely where the snacks are.'],
  ['snow_globe', 'Snow Globe', ['lens', 'snowball', 'kindling'], 170, 'A small winter that stays where you put it.'],
  ['telescope', 'Telescope', ['lens', 'lens', 'paper'], 135, 'For watching spring from a safe distance.'],
  ['kaleidoscope', 'Kaleidoscope', ['marbles', 'lens', 'paper'], 145, 'The same three marbles, endlessly surprised.'],
  ['star_map', 'Star Map', ['fairy_lights', 'paper', 'paper'], 145, 'Some of the stars are crumbs.'],
  ['glitter_ball', 'Glitter Ball', ['mosaic', 'mosaic', 'twine'], 140, 'Turns slowly, judging your dancing.'],
  ['fireworks', 'Fireworks', ['rainbow', 'charcoal', 'charcoal', 'paper'], 150, 'Loud, brief, and visible from every burrow.'],

  // Depth 4.
  ['almanac', 'Almanac', ['paper', 'paper', 'paper', 'ink'], 140, 'Next year, in advance.'],
  ['smoke_signal', 'Smoke Signal', ['bed_warmer', 'burrow_brick', 'burrow_brick'], 135, 'Says hello, or possibly help.'],
  ['tuba', 'Tuba', ['bell', 'ocarina', 'ocarina'], 140, 'Two ocarinas and a bell, breathing heavily.'],
  ['top_hat', 'Top Hat', ['yarn', 'yarn', 'yarn', 'ink'], 150, 'Worn by those who speak for groundhogs.'],
  ['quilt', 'Patchwork Quilt', ['mittens', 'mittens', 'paint', 'hay', 'hay'], 140, 'Made from every mitten that lost its partner.'],
  ['curtain', 'Curtain', ['scarf', 'paint', 'twine', 'twine'], 150, 'Keeps out the morning, or the audience.'],
  ['snack_wheel', 'Snack Wheel', ['cogwheel', 'cogwheel', 'bunting', 'granola', 'snow_cone'], 125, 'Give it a spin. It always stops at granola.'],
  ['pressed_flowers', 'Pressed Flowers', ['window_box', 'picture_frame', 'picture_frame'], 120, 'Last spring, kept flat.'],
  ['snowball_fight', 'Snowball Fight', ['snowhog', 'snowball', 'skipping_stones', 'torch', 'torch'], 145, 'Went on after dark. Somebody threw a stone.'],
  ['breakfast_in_bed', 'Breakfast in Bed', ['strong_coffee', 'pancakes', 'pillow'], 150, 'The bed is mostly crumbs now.'],
  ['sleigh', 'Sleigh', ['sled', 'bell', 'yarn', 'yarn'], 125, 'A sled that has heard of comfort.'],
  // With gems.
  ['music_box', 'Music Box', ['wind_chimes', 'clockwork'], 150, 'Plays the tune you will hum all day.'],
  ['weather_vane', 'Weather Vane', ['compass', 'kite'], 125, 'Knows which way the wind blows, and says so.'],
  ['barometer', 'Barometer', ['compass', 'lens', 'dew', 'dew'], 135, 'Tap it twice. Look worried.'],
  ['chandelier', 'Chandelier', ['lantern', 'wind_chimes', 'wind_chimes'], 110, 'Too grand for the ceiling it hangs from.'],
  ['orrery', 'Orrery', ['marbles', 'clockwork', 'star_map'], 100, 'Every planet, at a speed you can enjoy.'],
  ['shadow_lantern', 'Shadow Lantern', ['lantern', 'kaleidoscope'], 110, 'Makes your shadow taller and better dressed.'],

  // Depth 5. Winter Feast is an end good, made with no gems at all.
  ['snug_bed', 'Snug Bed', ['quilt', 'mattress', 'pillow'], 120, 'Good for one night, or one winter.'],
  ['fire_alarm', 'Fire Alarm', ['smoke_signal', 'bell', 'twine', 'twine'], 130, 'Smoke in, noise out.'],
  ['backdrop', 'Backdrop', ['curtain', 'picture_frame', 'picture_frame', 'night_light'], 115, 'Anyone looks important in front of it.'],
  ['winter_feast', 'Winter Feast', ['snack_wheel', 'hotpot', 'barbecue'], 105, 'Eat now. The next meal is in March.'],
  ['ice_skates', 'Ice Skates', ['snowball_fight', 'night_light', 'dew', 'dew', 'dew'], 125, 'For falling over faster.'],
  // With gems.
  ['cuckoo_clock', 'Cuckoo Clock', ['music_box', 'clockwork', 'roof_tile'], 120, 'The cuckoo is early. The clock gets the blame.'],
  ['rain_gauge', 'Rain Gauge', ['barometer', 'weather_vane', 'roof_tile'], 100, 'Measures the rain by standing in it.'],
  ['spotlight', 'Spotlight', ['shadow_lantern', 'lens', 'lens', 'cogwheel'], 110, 'Find your light. Then find your shadow.'],
  ['terrarium', 'Terrarium', ['pressed_flowers', 'lens', 'lens', 'seedling'], 130, 'Spring in a jar, ahead of schedule.'],
  ['rocking_horse', 'Rocking Horse', ['music_box', 'sleigh', 'bunting', 'cogwheel'], 105, 'Goes nowhere, beautifully.'],
  ['glad_rags', 'Glad Rags', ['top_hat', 'glitter_ball', 'mittens'], 115, 'Everything you own that sparkles, at once.'],
  ['lullaby', 'Lullaby', ['music_box', 'ocarina', 'ocarina'], 140, 'Nobody has ever heard the second verse.'],

  // Depth 6. End goods: Blue Ribbon (one gem) and Snow Day (two).
  ['four_poster', 'Four-Poster Bed', ['snug_bed', 'twig', 'twig', 'twig', 'twig'], 140, 'A snug bed, plus four twigs.'],
  ['alarm_clock', 'Alarm Clock', ['fire_alarm', 'clockwork', 'twine', 'twine'], 125, 'The same panic, every morning at six.'],
  ['music_stand', 'Music Stand', ['backdrop', 'roof_tile', 'skipping_stones'], 125, 'Holds up the music. The tuba is on its own.'],
  // With gems.
  ['cloud_atlas', 'Cloud Atlas', ['rain_gauge', 'telescope', 'skipping_stones'], 90, 'Out of date by the time you turn the page.'],
  ['ice_swan', 'Ice Swan', ['ice_skates', 'chandelier', 'icicle'], 105, 'Grand, silent, and slightly smaller every day.'],
  ['rude_awakening', 'Rude Awakening', ['cuckoo_clock', 'bell', 'snowball'], 125, 'Rings once. After that it throws the snowball.'],
  ['spare_shadow', 'Spare Shadow', ['spotlight', 'top_hat', 'charcoal'], 100, 'In case the first one goes missing in February.'],
  ['puppet_show', 'Puppet Show', ['backdrop', 'lantern', 'mask', 'twine', 'twine'], 110, 'Strings attached.'],
  ['dance_troupe', 'Dance Troupe', ['glad_rags', 'mask', 'bell'], 110, 'Masks on, bells on, feet more or less together.'],
  ['blue_ribbon', 'Blue Ribbon', ['terrarium', 'crocus', 'garden_human'], 110, 'First prize. Also the only entry.'],
  ['snow_day', 'Snow Day', ['rocking_horse', 'picnic_basket', 'fairy_lights'], 90, 'Three days of fun in one afternoon.'],

  // Depth 7. The dancers name their gems, so between them they need all eight: an eight-seat world.
  ['hibernation_kit', 'Hibernation Kit', ['four_poster', 'bed_warmer', 'burrow_brick', 'burrow_brick'], 120, 'Bed, warmer, and two bricks for the door.'],
  ['marching_band', 'Marching Band', ['music_stand', 'tuba', 'drum'], 95, 'Goes straight on until something stops it.'],
  // With gems.
  ['weather_balloon', 'Weather Balloon', ['cloud_atlas', 'basket', 'yarn', 'yarn'], 115, 'Went up to check the atlas. Has not come down.'],
  ['snow_blower', 'Snow Blower', ['ice_swan', 'cogwheel', 'cogwheel', 'charcoal'], 110, 'Feed in one ice swan. Stand clear.'],
  ['perpetual_calendar', 'Perpetual Calendar', ['alarm_clock', 'orrery', 'paint'], 95, 'Says 2 February. Said it yesterday, too.'],
  ['winter_dancers', 'Winter Dancers', ['quartz', 'mica', 'moonstone', 'lapis', 'dance_troupe'], 115, 'Learned the steps while everyone else slept.'],
  ['spring_dancers', 'Spring Dancers', ['garnet', 'jasper', 'sunstone', 'peridot', 'dance_troupe'], 115, 'First out of the burrow, last off the green.'],
  ['opening_night', 'Opening Night', ['puppet_show', 'spotlight'], 90, 'Everyone knows their lines except the lead.'],

  // Depth 8. End goods: Perfect Nap (one gem) and Grand Finale (five, so a six-seat world).
  ['perfect_nap', 'Perfect Nap', ['hibernation_kit', 'lullaby', 'pot_of_tea'], 105, 'Lasts exactly as long as winter.'],
  ['storm_glass', 'Storm Glass', ['weather_balloon', 'clockwork', 'lens', 'charcoal'], 115, 'Predicts the weather by making it.'],
  ['blizzard', 'Blizzard in a Box', ['snow_blower', 'snow_globe', 'basket'], 120, 'This way up. Especially this way up.'],
  ['deja_vu', 'Déjà Vu', ['perpetual_calendar', 'breakfast_in_bed', 'breakfast_in_bed'], 100, 'The same breakfast, twice.'],
  ['grand_finale', 'Grand Finale', ['opening_night', 'fireworks', 'fireworks'], 90, 'Louder than the rest of the show put together.'],

  // Depth 9. End good: Time Loop (three gems).
  ['official_forecast', 'Official Forecast', ['storm_glass', 'almanac'], 115, 'Signed, stamped and wrong.'],
  ['six_more_weeks', 'Six More Weeks', ['blizzard', 'spare_shadow', 'scarf'], 85, 'It saw its shadow. You know the rest.'],
  ['time_loop', 'Time Loop', ['deja_vu', 'rude_awakening'], 80, 'Every day ends where it began.'],

  // Depth 10.
  ['grand_proclamation', 'Grand Proclamation', ['official_forecast', 'glad_rags', 'ink', 'paper'], 110, 'Read aloud, in hats, to a crowd holding its breath.'],
  ['northern_lights', 'Northern Lights', ['six_more_weeks', 'rainbow', 'rainbow', 'icicle'], 125, 'The sky, practising for May.'],

  // Depth 11. End goods: Early Spring (four gems) and May Day (all eight).
  ['early_spring', 'Early Spring', ['grand_proclamation', 'window_box', 'crocus', 'seedling'], 105, 'No shadow. Everybody out!'],
  ['may_day', 'May Day', ['winter_dancers', 'spring_dancers', 'marching_band', 'northern_lights', 'barbecue'], 75, 'Eight ribbons, eight burrows, one knot.'],
];

const goodsTree: Pick<ContentInput, 'goods' | 'recipes'> = {
  goods: [
    { id: 'twig', name: 'Twig', kind: 'common', value: 15, description: 'Snapped from a low branch.' },
    { id: 'pebble', name: 'Pebble', kind: 'common', value: 18, description: 'Smooth and round, perfect for a burrow wall.' },
    { id: 'dew', name: 'Dew', kind: 'common', value: 5, description: 'Collected at first light.' },
    { id: 'clover', name: 'Clover', kind: 'common', value: 10, description: 'Three leaves, occasionally four.' },
    // Exactly eight gems, so an eight-seat world has one of each. The Winter Dancers use the first four, the Spring Dancers the rest.
    { id: 'quartz', name: 'Quartz', kind: 'gem', value: 40, description: 'Clear as a frozen pond.' },
    { id: 'mica', name: 'Mica', kind: 'gem', value: 40, description: 'Peels off in sheets, like cheap wallpaper.' },
    { id: 'moonstone', name: 'Moonstone', kind: 'gem', value: 45, description: 'Brightest on the longest nights.' },
    { id: 'lapis', name: 'Lapis', kind: 'gem', value: 50, description: 'The exact blue of a December afternoon.' },
    { id: 'garnet', name: 'Garnet', kind: 'gem', value: 50, description: 'Red as the first robin.' },
    { id: 'jasper', name: 'Jasper', kind: 'gem', value: 45, description: 'Warm before the sun even reaches it.' },
    { id: 'peridot', name: 'Peridot', kind: 'gem', value: 40, description: 'Green, and early about it.' },
    { id: 'sunstone', name: 'Sunstone', kind: 'gem', value: 40, description: 'Keeps a little of the afternoon inside.' },
    ...crafted.map(([id, name, , , description]) => ({ id, name, kind: 'crafted' as const, description })),
  ],
  recipes: crafted.map(([id, , inputs, multiplierPct]) => ({ id, output: id, inputs, multiplierPct })),
};

/** Every altar is a 3×3 block that takes goods on the tiles around its statue. */
const altar: Pick<BuildingInput, 'kind' | 'w' | 'h' | 'roles'> = { kind: 'altar', w: 3, h: 3, roles: ['offer', 'offer', 'offer', 'offer', 'solid', 'offer', 'offer', 'offer', 'offer'] };

/**
 * Altars that want goods from the tree. A world has two, or one in practice (`layoutFor` in apps/web/convex/game.ts),
 * and all they want has to come out of one day's harvest. For four players and up, one wants the best good that such a
 * group can make, which takes most of what the map grows; so the other wants mostly gems, and gives back a good
 * harvest. Rewards are placeholders until balancing.
 */
const altars: BuildingInput[] = [
  { ...altar, id: 'frost_altar', name: 'Frost Altar', wants: [{ good: 'mortar', count: 4 }, { good: 'burrow_brick', count: 3 }, { good: 'hotpot', count: 2 }], reward: { salePct: 25 } },
  { ...altar, id: 'twin_altar', name: 'Altar of the Twins', heirs: 2, wants: [{ good: 'trinket', count: 3 }, { good: 'lantern', count: 2 }], reward: { restock: 2 } },
  { ...altar, id: 'jewel_altar', name: 'Jewel Altar', heirs: 4, wants: [{ good: 'twinkle', count: 3 }, { good: 'marbles', count: 2 }, { good: 'mosaic', count: 1 }], reward: { restock: 2 } },
  { ...altar, id: 'thaw_altar', name: 'Thaw Altar', heirs: 4, wants: [{ good: 'early_spring', count: 1 }], reward: { salePct: 50 } },
  { ...altar, id: 'aurora_altar', name: 'Aurora Altar', heirs: 5, wants: [{ good: 'northern_lights', count: 1 }], reward: { salePct: 50 } },
  { ...altar, id: 'eight_altar', name: 'Altar of the Eight', heirs: 8, wants: [{ good: 'may_day', count: 1 }], reward: { salePct: 50 } },
];

/**
 * The full goods tree, with the buildings and roads of the festival set and altars to suit.
 * docs/GOODS.md explains the design and the numbers behind it.
 */
export const treeContent: ContentInput = {
  ...festivalContent,
  ...goodsTree,
  buildings: [...festivalContent.buildings.filter((b) => b.kind !== 'altar'), ...altars],
};
