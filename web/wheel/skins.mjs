// The order is part of the save format. A baker and a wheel can be mixed freely.
// A baker palette runs from fabric to trim to pin. A wheel uses paste, wax and stamp.
export const bakers = []
export const rounds = []
const collections = [
  'Original',
  'Strawberry Glasshouse',
  'Lantern Harbor',
  'Taffy Express',
  'Pearl Reef',
  'Paper Festival',
  'Moon Observatory',
]
function add(tier, name, description, colors, cheese, note, rind, effect = null) {
  const id = bakers.length
  const collection = collections[id < 4 ? 0 : 1 + Math.floor((id - 4) / 6)]
  const swatch = codes => codes.split(' ').map(color => '#' + color)
  bakers.push({ name, description, collection, colors: swatch(colors), tier })
  rounds.push({ name: cheese, description: note, collection, colors: swatch(rind), tier, effect })
}

add(
  1,
  'Ginger',
  'A crescent wave from the chef in the floury toque.',
  'd77d38 245962 fcb851',
  'Alpine Gold',
  'A toasted rind with a little rolling sun.',
  'ffd067 c57c27 8b3822',
)
add(
  1,
  'Biscuit',
  'Two quick claps to dust off the flour.',
  'f2d9af 284856 ffeac0',
  'Daisy Wax',
  'Red wax pressed with ivory petals.',
  'ffd481 e8573b fff0c1',
)
add(
  1,
  'Truffle',
  'A sprig of rosemary gets a good sniff.',
  '9e5836 952f32 ffe0ac',
  'Rosemary',
  'Fresh green sprigs on a savory wheel.',
  'ffdb83 60712c abc83b',
)
add(
  1,
  'Honey',
  'A paw to the heart, then a curtsy.',
  'efbd7b ffab36 fff3ce',
  'Moonberry',
  'Berry flecks under a golden crescent.',
  'f5aaca 4a3761 ffb535',
)

// Strawberry Glasshouse
add(
  1,
  'Pip',
  'A berry for the basket, one for the road.',
  'e94347 397c47 ffe37e',
  'Wildberry',
  'Leafy berries set into strawberry wax.',
  'ffcf95 d22148 ffe487',
)
add(
  1,
  'Sprout',
  'Two little leaves stretch toward the sun.',
  'bd5733 568343 9be567',
  'Garden Pea',
  'Split pea pods with sweet round peas.',
  'ffed9c 57762b bcef69',
)
add(
  2,
  'Petal',
  'The petals open with a twist of the wrists.',
  'f97192 8c2857 ffd260',
  'Rosemilk',
  'A spiral rose on rosewater cream.',
  'ffcfbc b73966 ffabb3',
)
add(
  2,
  'Drizzle',
  'A long pour for the thirsty seedlings.',
  '1e938b 103a54 ffc23b',
  'Raindrop',
  'Turquoise glaze with rings of rain.',
  'ffdb8d 117872 9bf9f5',
)
add(
  3,
  'Bumble',
  'Watch the wings beat under the striped bonnet.',
  'ffb52e 54283a ffefd2',
  'Honeycomb',
  'A little bee circles seven glowing honey cells.',
  'ffdd7d 753923 ffbd2a',
  'honey',
)
add(
  4,
  'Morel',
  'A shy peek from behind a rolled cuff.',
  'dc3e2a 712533 fff2ca',
  'Woodland',
  'A pair of little spotted mushrooms.',
  'ffe4ad 63452c ff7351',
)

// Lantern Harbor
add(
  1,
  'Skipper',
  'A crisp salute from the captain.',
  '163c6a fff3cf e8492b',
  'Sea Salt',
  'White anchors on a deep blue rind.',
  'ffdd97 17496b fff4ca',
)
add(
  1,
  'Buoy',
  'A life ring rocks from side to side.',
  'f8752d 125e76 fff2c9',
  'Lifeline',
  'Coral rescue rings on the open sea.',
  'ffe3b8 0d697d ff844f',
)
add(
  2,
  'Beacon',
  'Two paws shade the eyes on lookout duty.',
  'de3e38 244058 fff0bd',
  'North Light',
  'A brass lighthouse sweeps the road with twin beams.',
  'ffdc82 313357 ffd353',
  'beacon',
)
add(
  2,
  'Koi',
  'A pair of fins sweeps a lazy S.',
  'ef7040 b12e32 fff8d8',
  'Koi Pond',
  'Golden fish swim around a jade wheel.',
  'ffdda2 156355 ff9144',
)
add(
  3,
  'Monsoon',
  'One raindrop, caught in a waiting paw.',
  '2683a4 142754 fbca55',
  'Cloudbreak',
  'Silver clouds with a flash of lightning.',
  'f5dfa4 28396c ffcc2d',
)
add(
  4,
  'Glow',
  'A little flame sheltered from the wind.',
  'e73a2a 771533 ffcd54',
  'Harbor Fire',
  'Paper lanterns swing from a copper cord.',
  'ffd5a1 60234a ff8e27',
  'festoon',
)

// Taffy Express
add(
  1,
  'Ticket',
  'A brass baton marks the downbeat.',
  '227261 182f42 f9b942',
  'Brass Rail',
  'Riveted spokes with a polished hub.',
  'ffca7c 21474f ecb057',
)
add(
  1,
  'Bonbon',
  'Two paws twist a candy wrapper shut.',
  'ea538d 8a2662 fff2bd',
  'Taffy Twist',
  'Twisted sweets wrapped in pink wax.',
  'ffdba9 b92764 fff5c6',
)
add(
  2,
  'Ganache',
  'A formal bow under a melting top hat.',
  '6f3430 361d32 ff986c',
  'Cocoa Nib',
  'Scored squares of milk chocolate.',
  'f5c784 50272b d9804b',
)
add(
  2,
  'Peppermint',
  'A peppermint stick spins end over end.',
  '3da898 225b69 fffbcd',
  'Mint Stripe',
  'Candy lights sway as you speed up and brake.',
  'ffe7a7 107463 fffbdd',
  'garland',
)
add(
  3,
  'Scoops',
  'Catch the scoop before it melts.',
  'e689b0 4b3157 ffd370',
  'Sundae',
  'A cherry-topped cone in plum wax.',
  'ffceb1 742d64 fff6af',
)
add(
  4,
  'Piston',
  'Two pistons pump in opposite directions.',
  '24576c 983234 ffc443',
  'Night Train',
  'Every turn drives a little brass piston.',
  'ffca89 172f4a ffcc46',
  'crank',
)

// Pearl Reef
add(
  1,
  'Pearl',
  'A shell opens to reveal a pearl.',
  'ff9892 b5446a fffada',
  'Nacre',
  'Open fan shells with pearly centers.',
  'ffceaa c95160 fff2c3',
)
add(
  1,
  'Fin',
  'Long strokes through imaginary waves.',
  '318ac1 1c406b fcdf70',
  'Blue Current',
  'A curling wave with drops of foam.',
  'ffe5a0 1460a7 99f5ed',
)
add(
  2,
  'Starfish',
  'Five points spread wide in a star jump.',
  'f27043 963240 ffec8f',
  'Lagoon',
  'Stippled sea stars over a turquoise rind.',
  'ffdf94 0b7071 ff9255',
)
add(
  2,
  'Bubble',
  'A single bubble floats past the diving bell.',
  'ca7433 034e5d 8adfea',
  'Porthole',
  'Watch the needle climb as the wheel spins faster.',
  'ffd880 7c4227 7fede7',
  'dial',
)
add(
  3,
  'Anemone',
  'Two ribbons drift a beat apart.',
  'ad63cd 583576 ffb1dc',
  'Sea Glass',
  'Tiny jellyfish on a violet current.',
  'ffcbce 4c3373 f995da',
)
add(
  4,
  'Atoll',
  'Coral branches sway in the current.',
  'fb644b 236a74 ffe9b0',
  'Coral Lace',
  'Reef branches tipped with ivory buds.',
  'ffda92 155364 ff785a',
)

// Paper Festival
add(
  1,
  'Pinwheel',
  'Two spokes turn in opposite directions.',
  'e44353 185e78 fedd61',
  'Paper Wind',
  'Folded paper sails turn on a jade pin.',
  'ffe79a 963244 ffc644',
  'pinwheel',
)
add(
  1,
  'Lan',
  'A flick of the fan cools a warm cheek.',
  'e04331 6a2330 fbe584',
  'Silk Fan',
  'Scalloped fans on ink-blue wax.',
  'ffdf9a 2d355d ff7e47',
)
add(
  2,
  'Origami',
  'A paper crane banks on folded wings.',
  '387fa4 173865 fff2c9',
  'Flight',
  'An ivory crane in mid-flight.',
  'ffdb82 1c6480 fff6d8',
)
add(
  2,
  'Wish',
  'A kite string comes in paw over paw.',
  'ffc336 c9394a 097d7a',
  'Tailwind',
  'Diamond kites and knotted tails.',
  'ffde90 27515c ffd83e',
)
add(
  3,
  'Drummer',
  'Two drumsticks and a double tap.',
  'b72e37 241f43 ffb540',
  'Downbeat',
  'Laced red drums with golden rims.',
  'ffd788 44233d fe6550',
)
add(
  4,
  'Parade',
  'Follow the dragon through a curling dance.',
  '068674 8e2834 ffcd3c',
  'Dragonfruit',
  'Ruby fruit with a golden dragon seal.',
  'ff9ca2 12705b ffc941',
)

// Moon Observatory
add(
  1,
  'Lens',
  'A steady paw tracks a distant star.',
  '514c98 29234a f1ad45',
  'Stargazer',
  'A brass telescope under the stars.',
  'ffde87 392d67 ffbf49',
)
add(
  1,
  'Orbit',
  'One paw circles the other like a moon.',
  '4980b3 312958 ffc551',
  'Halo',
  'A tiny moon travels around an ice-blue planet.',
  'ffd985 372852 88d8fa',
  'orrery',
)
add(
  2,
  'Launch',
  'A countdown, a crouch and a rocket launch.',
  'e84b3a 213562 fff0bc',
  'Liftoff',
  'Rocket fins and a trail of sparks.',
  'ffce8b 242961 ff7540',
)
add(
  2,
  'Nova',
  'One paw points the way for a shooting star.',
  'f7a932 b13963 ffe978',
  'Comet',
  'A bright star with twin streaming tails.',
  'ffd473 842460 ffe151',
)
add(
  3,
  'Eclipse',
  'Two paws pass like the sun and the moon.',
  '272349 6b52ac ffc55b',
  'Umbra',
  'A dark moon slips across a golden sun.',
  'f7b487 241b46 ffcc56',
  'eclipse',
)
add(
  4,
  'Solstice',
  'A glowing arc sweeps up from the horizon.',
  'f6ad38 15385d 74e2de',
  'Daybreak',
  'A citrus sun with gold and blue rays.',
  'ffce64 174460 ffd645',
)
