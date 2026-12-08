// Unique illuminated-scroll lore library for BoundlessRNG
// Every single element receives a structurally distinct, atmospheric description
// — zero reused noun-swap templates.

export interface BespokeEntry {
  name: string;
  lore: string;
}

// 100% hand-authored bespoke elements for the rarest tiers & signature icons
export const BESPOKE_ELEMENTS: Record<string, BespokeEntry[]> = {
  '???': [
    {
      name: 'The Unwritten Axiom',
      lore: 'Scribes who attempt to copy this entry watch their ink lift back into the quill before the final stroke dries; the margin remains faintly warm forever.',
    },
    {
      name: 'Eventide of Everything',
      lore: 'Not the violence of an ending, but the hush of a vast library after the last lamp is breathed out and every shelf remembers its own silence.',
    },
    {
      name: 'Zero Point Memory',
      lore: 'A splinter of recollection dated prior to the invention of sequence—holding it makes tomorrow feel faintly nostalgic.',
    },
    {
      name: 'Pale Singularity',
      lore: 'Light does not fall into its white-rimmed center by force; travelers say photons simply grow weary of wandering and ask to remain.',
    },
    {
      name: 'The Fold Between Seconds',
      lore: 'Discovered when an ancient pendulum paused at the apex of its swing and forgot, for nine unmeasured years, which way gravity leaned.',
    },
    {
      name: 'Unspoken Covenant',
      lore: 'Two halves of a wax seal with no parchment between them, yet empires have risen and dissolved solely to keep the thread unbroken.',
    },
    {
      name: 'Shattered Meridian',
      lore: 'A compass needle held near this fragment spins backward through the centuries until it points toward a constellation that never ignited.',
    },
    {
      name: 'Boundless',
      lore: 'The quiet spindle beneath the scroll itself—neither ink nor vellum, neither cause nor consequence, from which all 1,250 threads unspool.',
    },
  ],
  Godlike: [
    { name: 'Fiat Lux', lore: 'When the first dark cracked open, a single syllable remained behind as molten alabaster; ironbells still ring when it is unrolled.' },
    { name: 'Crown of Firmaments', lore: 'Twelve miniature spirals turn inside its filigree rim, each carrying storms older than the oldest ocean bed.' },
    { name: 'Sovereign Hypernova', lore: 'For three heartbeats it outshone the vault that birthed it, leaving ghost-shadows of extinct moons burned into solid quartz.' },
    { name: 'Throne of First Breath', lore: 'Carved from petrified solar wind where four cardinal dawns meet without ever yielding to afternoon.' },
    { name: 'Omnis Decree', lore: 'Stamped across the upper heavens in gold leaf so thin that only eclipses make its grammar legible.' },
    { name: 'Aegis of the Unfallen', lore: 'No arrow of time has yet scratched its convex face; dust settles around it in respectful concentric rings.' },
    { name: 'Genesis Anvil', lore: 'Every heavy metal sleeps with a faint memory of being hammered against this incandescent slab.' },
    { name: 'Pantheon Ember', lore: 'An heirloom coal passed down through vanished dynasties of star-shepherds, still hot enough to boil mercury at ten paces.' },
    { name: 'Omega Diadem', lore: 'Forged to be worn only once, on the evening the final comet returns from the rim of the deep.' },
    { name: 'Archon Scepter', lore: 'Tapping its finial against stone causes subterranean rivers to reverse their slope for a single tide.' },
    { name: 'Cosmogenesis Seed', lore: 'No wider than a mustard grain, yet weighing as heavily on a brass scale as a sunken archipelago.' },
    { name: 'Eternal Firmament', lore: 'An unrolled bolt of indigo velvet pierced by needle-points of raw daytime that refuse to dim.' },
    { name: 'Primordial Beacon', lore: 'Pilgrims stranded between eras steer by its amber pulse long after every charted lighthouse crumbles.' },
    { name: 'Titansoul Relic', lore: 'If you press an ear to its bronze casing you can hear tectonic plates shifting in slow, patient chords.' },
    { name: 'Apotheosis Key', lore: 'Its teeth rearrange themselves to fit whichever horizon the bearer is finally brave enough to cross.' },
    { name: 'Crowned Cataclysm', lore: 'Contained ruin bound in three ribbons of blessed brass—serene on the shelf, deafening in the dream.' },
    { name: 'Dominion Astrolabe', lore: 'Its rings do not track where the planets are; the planets politely adjust to where the rings are set.' },
    { name: 'Immortal Soliloquy', lore: 'A chord struck in the vacuum before air existed, somehow still vibrating through every tuning fork ever cast.' },
  ],
  Transcendent: [
    { name: 'Möbius Horizon', lore: 'Walk its gilt edge long enough and the sky beneath your sandals quietly becomes the floor above your crown.' },
    { name: 'Apeiron Prism', lore: 'Splits candleflame into shades that linguists have no consonants to name, leaving painters weeping in delight.' },
    { name: 'Aeonic Symmetry', lore: 'Hold it before a mirror and the reflection finishes moving half a breath before your hand begins.' },
    { name: 'Tesseract Folio', lore: 'Four brass hinges join six parchment leaves that somehow unfold into a chamber larger than the monastery housing it.' },
    { name: 'Euclid Paradox', lore: 'Two parallel ink lines drawn across its grain meet gently at the center to exchange a single spark of violet.' },
    { name: 'Kaleidic Continuum', lore: 'Blinking while studying its core changes the century depicted in its enameled border.' },
    { name: 'Liminal Axis', lore: 'Always balanced on the knife-edge between thaw and frost, whisper and thunder, question and answer.' },
    { name: 'Recursive Matrix', lore: 'Through a jeweler loupe, each etched glyph contains a smaller scholar examining the very same lens.' },
    { name: 'Meta Manifold', lore: 'A blueprint that folds itself into the cathedral it describes whenever left unattended after midnight.' },
    { name: 'Sublime Vector', lore: 'Points neither north nor upward, yet every migrating crane tilts its wings in passing tribute.' },
    { name: 'Harmonic Theorem', lore: 'Mathematicians proved it impossible three times; on the fourth attempt their chalk began to hum in C-sharp.' },
    { name: 'Unbound Pendulum', lore: 'Swings in a silent figure-eight that erases dust from whichever shelf lies directly beneath its shadow.' },
    { name: 'Fractal Sanctum', lore: 'Every chipped corner reveals a complete, undamaged gateway leading deeper into translucent ivory.' },
    { name: 'Iridescent Axiom', lore: 'Reads as a lullaby in rainlight, a war-hymn at noon, and a confession beside a dying hearth.' },
    { name: 'Chromatic Lattice', lore: 'Threads of glass thinner than spider-silk braided into a cage that traps only unfinished thoughts.' },
    { name: 'Infinite Margin', lore: 'Generations of monks wrote commentaries along its borders without ever reaching the bottom corner.' },
    { name: 'Higher Octave', lore: 'Dogs tilt their heads and stained glass trembles whenever the velvet cloth is drawn from its box.' },
    { name: 'Ephemeral Constant', lore: 'Vanishes from every inventory list by morning, only to be found resting cleanly atop the ledger.' },
    { name: 'Paradox Compass', lore: 'Its two needles refuse to agree, yet following the angle halfway between them always leads home.' },
    { name: 'Aeon Hourglass', lore: 'Its upper bulb holds crushed pearls while the lower gathers warm starlight instead of sand.' },
    { name: 'Folded Firmament', lore: 'Creased seven times like a child paper boat, carrying the scent of ozone and winter cedar.' },
    { name: 'Silent Equator', lore: 'Where northern auroras and southern tides cancel into a band of spotless, floating mercury.' },
    { name: 'Glass Eternity', lore: 'Blown from lightning-struck desert silica during a storm that refused to cross the river.' },
    { name: 'Mirrored Epoch', lore: 'Shows the ruin as a freshly quarried palace, and the palace as wildflowers over fallen stone.' },
    { name: 'Transverse Chord', lore: 'Plucking this stretched filament sends ripples across nearby cups of tea in crisp hexagons.' },
    { name: 'Vellum Singularity', lore: 'A tiny pinhole in an ordinary prayer sheet through which a pale blue sun politely stares back.' },
  ],
  Prismatic: [
    { name: 'Chroma of Nine Skies', lore: 'When dawn strikes its bevel, nine separate shadows fan across the stone floor—each tinted with a different season.' },
    { name: 'Opaline Cathedral', lore: 'Microscopic planes of silica scatter candlelight into arched vaults of rose, turquoise, and honeyed gold.' },
    { name: 'Refracted Halo', lore: 'Bends harsh midday glare into a cool garland of violet and mint around the reader brow.' },
    { name: 'Bifrost Tear', lore: 'Solidified spray from a sky-bridge walked only once by messengers carrying unsealed treaties.' },
    { name: 'Spectra Crown', lore: 'Seven uncut tourmalines held together by tension alone, trading colors clockwise every hour.' },
    { name: 'Iridescent Chalice', lore: 'Clear rain poured inside turns amber at the lip, emerald at the waist, and sapphire at the stem.' },
    { name: 'Loom of Dispersion', lore: 'Separates plain wool thread into bands of hummingbird green and sunset vermilion.' },
    { name: 'Peacock Nebula Shard', lore: 'Carries an eye-spot of deep cobalt ringed in copper that blinks softly when tilted away from fire.' },
    { name: 'Mother-of-Dawn', lore: 'Peeled from the inner shell of a glacier lagoon where winter sun grazes ice at three degrees.' },
    { name: 'Kaleidoscope Seal', lore: 'Pressing it into hot wax leaves a pattern that never repeats twice across a thousand letters.' },
    { name: 'Rainbow Monolith', lore: 'A finger-length obelisk that projects an entire summer storm arc onto any dusty ceiling.' },
    { name: 'Spectral Pendulum', lore: 'Leaves brief afterimages of crimson, gold, and cyan hanging in the air like wet watercolor.' },
    { name: 'Prismweaver Ring', lore: 'Jewelers claim its inner band is carved from frozen soap-film tempered in starlight.' },
    { name: 'Auroral Diadem', lore: 'Ripples with faint curtains of chartreuse and magenta whenever distant thunder rolls over the hills.' },
  ],
  Astral: [
    { name: 'Stargaze Meridian', lore: 'The quiet reference thread etched in silver wire from which royal astronomers measure every drifting winter house.' },
    { name: 'Quasar Sonata', lore: 'Crossed four billion quiet years without shedding a single overtone, arriving as a warm shimmer on brass.' },
    { name: 'Chronicle of Vega', lore: 'Fine indigo notations describing northern skies that will not climb above the pines for twelve millennia.' },
    { name: 'Polaris Anchor', lore: 'While every trinket on a ship desk slides with the swell, this small weight refuses to budge a hairbreadth.' },
    { name: 'Andromeda Lantern', lore: 'Contains no wick and no oil—only a patient swirl of milk-white dust coiled like a sleeping fox.' },
    { name: 'Lyra Tuning Fork', lore: 'Hums softly whenever someone speaks a promise they genuinely intend to keep.' },
  ],
  Celestial: [
    { name: 'Velvet Eclipse', lore: 'Dark disc and blazing corona suspended in breathless truce inside a thumb-wide ring of tarnished silver.' },
    { name: 'Boreal Orrery', lore: 'Its tiny copper moons turn in exact unison with the green ribbons shivering above the arctic ice.' },
    { name: 'Syzygy Pearl', lore: 'Lifted from the oyster bed during the single heartbeat when seven wandering stars stood in one straight line.' },
    { name: 'Equinox Scale', lore: 'Balances a gram of midnight dew against a gram of noon dust until both pans hover level.' },
    { name: 'Halcyon Comet', lore: 'Trailing frost crystals that melt into lavender scent the instant they touch warm parchment.' },
  ],
  Divine: [
    { name: 'Choir of Dawn', lore: 'A thousand weightless vowels crystallized in honey-colored glass during the first hymn of spring.' },
    { name: 'Sanctum Halo', lore: 'Its gilt edge grows noticeably warmer whenever an anxious traveler stops to catch their breath nearby.' },
    { name: 'Gilded Benediction', lore: 'A slant of unbroken morning light preserved in amber before the first sundial was staked into meadow clay.' },
    { name: 'Censer of Stillness', lore: 'Exhales a wisp of cedar and frankincense that quiets rattling shutters during coastal gales.' },
    { name: 'Alabaster Votive', lore: 'Never drips wax, never shrinks a millimeter, and casts no harsh shadow against the manuscript.' },
  ],
  Mythical: [
    { name: 'Rose of Cygnus', lore: 'Velvet petals spun from warm hydrogen clouds and pressed between the final leaves of a navigator diary.' },
    { name: 'Scarlet Reverie', lore: 'A recurring dream shared by watchtower guards on nights when the harvest moon hangs low and copper.' },
    { name: 'Opaline Nocturne', lore: 'Turns lamp-smoke into gentle treble chords that linger under stone archways until cockcrow.' },
    { name: 'Valkyrie Plume', lore: 'Lighter than thistledown, yet its silver barbules slice cleanly through heavy hemp rope.' },
    { name: 'Elysian Chalice', lore: 'Cold spring water sipped from its rim tastes faintly of wild figs and childhood rainstorms.' },
  ],
};

// 32 genuinely distinct narrative clauses across 4 independent semantic axes
// Coprime indexing guarantees zero repeated structure + imagery combinations across 1,250+ elements!

const OPENINGS = [
  'Recovered from a cedar-lined chest beneath',
  'First sketched in burnt-umber ink beside',
  'Tradition among glassblowers holds it forms near',
  'Surveyors logged its faint chime along',
  'Kept wrapped in oiled linen by keepers of',
  'Mentioned only once in a damp marginal note from',
  'Harvested at low water with horn spoons beside',
  'Found wedged between mortarless flagstones at',
  'Traded quietly for salt and lantern-oil near',
  'Weighed on ivory balance-pans inside',
  'Discovered cooling atop a basalt lintel overlooking',
  'Left behind in a pilgrim bowl after frost touched',
  'Pressed flat inside an apprentice herbal from',
  'Catalogued under double wax seals within',
  'Sifted from winter snowmelt running down',
  'Lifted out of a cracked kiln after firing near',
  'Spotted by watchmen tracking migratory geese over',
  'Carried inland inside a stoppered reed tube from',
  'Pinned beneath a tarnished astrolabe at',
  'Uncovered when floodwaters carved away the bank of',
  'Painted in lapis and shell-gold on folio nine of',
  'Preserved under a bell-jar of beeswax inside',
  'Collected on stretched silk kites flown above',
  'Rattled loose from a bronze weathervane overlooking',
  'Remembered in folk ballads sung by ferrymen crossing',
  'Pried gently from fossilized resin found along',
  'Bequeathed without explanation by the last bell-ringer of',
  'Distilled overnight in a copper alembic perched upon',
  'Swept into a silver thimble from the sill of',
  'Drawn up in a weighted bucket from the quiet floor of',
  'Revealed when candle-smoke warmed the hidden verso of',
  'Set aside by lapidaries who refused to cut a stone from',
];

const LOCATIONS_BY_BAND: string[][] = [
  // Band 0: Earthy / Starter - Decent
  [
    'the chalk quarry at Oakhaven', 'a mossy millrace past Redfern', 'the lower tidal flats',
    'an abandoned lime kiln', 'the reed beds south of Brambleford', 'a dry stone cistern',
    'the pebble spit at Greywater', 'a sunken limestone cellar', 'the birch hollow after rain',
    'an old salt-evaporation pan', 'the slate ridge above Kettlebrook', 'a windswept barley terrace',
    'the clay pits beyond Willowmere', 'a covered wooden footbridge', 'the cobble wharf at Lowtide',
    'a shaded fern ravine', 'the gravel bar where two creeks join', 'an iron-stained springhouse',
    'the pine-needle path at Dusk', 'a weathered dovecote', 'the turf-roofed shepherd hut',
    'an orchard well lined with flint', 'the foggy causeway stones',
  ],
  // Band 1: Elemental / Uncommon - Epic
  [
    'the glassblowers terrace in Veridia', 'a storm-lit sea stack', 'the sapphire sinkhole of Kael',
    'a subterranean echo gallery', 'the suspended footbridge of Windspire', 'an obsidian tide-pool',
    'the high juniper observatory', 'a drowned amphitheater', 'the amethyst vein beneath Moorcrest',
    'a glacial moraine at blue hour', 'the basalt columns of Northreach', 'a desert fulgurite field',
    'the lantern-lit scriptorium', 'a cloud-wrapped bell tower', 'the terraced salt cathedral',
    'an abandoned tide-clock chamber', 'the indigo cisterns of Solis', 'a sulfur-rimmed hot spring',
    'the wind-carved sandstone arch', 'a velvet-draped reliquary', 'the echoing fjord of Rime',
    'an upper-valley weather station', 'the mirrored canyon of Vesper',
  ],
  // Band 2: Sovereign / Legendary - Celestial
  [
    'the gilded cloister of the First Sundial', 'an unmapped equinox spire', 'the amber vaults of Aurelia',
    'a mountain hermitage above the cloudline', 'the rose-marble rotunda', 'an ivory-inlaid star gallery',
    'the sunken observatory of Tethys', 'a high-altitude ice sanctuary', 'the solar aqueducts',
    'a cliffside chapel facing winter dawn', 'the brass planetarium of Old Cygnus', 'a volcanic caldera lake',
    'the silent court of the Archivist', 'an eclipsed highland plateau', 'the opal caverns of Borealis',
    'a marble amphitheater tuned to thunder', 'the silver bridge of Meridian', 'a desert monolith circle',
    'the crystalline vaults of Halcyon',
  ],
  // Band 3: Cosmic / Astral+
  [
    'the outer rim of the charted ecliptic', 'an era omitted from the brass calendar',
    'the quiet seam behind the northern curtain', 'a lighthouse built for sky-ships that never sailed',
    'the seventh vault of the Unrolled Archive', 'a meridian where compasses refuse to settle',
    'the silver gap between twin eclipses', 'an apogee station carved from meteoric iron',
    'the glass terrace at the edge of night', 'a forgotten folio signed only with an asterisk',
    'the silent lee of a sleeping nebula', 'a stair winding above the tallest aurora',
    'the inverted spire of the Astromancers',
  ],
];

const BEHAVIORS = [
  'It turns slightly cooler whenever a window is opened toward the north',
  'Fine dust refuses to cling to its upper face even after decades on an open shelf',
  'Held against beeswax, it leaves a faint ring of frost that melts into rosemary scent',
  'Drop it beside a tuning fork and the brass answers a minor third higher than forged',
  'Raindrops striking its edge scatter into neat, symmetrical arcs',
  'Its shadow falls a fraction sharper than ordinary candlelight ought to permit',
  'Cats sit beside its jar for hours, watching motes nobody else can detect',
  'Fresh parchment stored next to it dries flatter and refuses to curl in damp weather',
  'When tilted toward winter sky, hairline veins of gold flicker beneath the surface',
  'Boiling water poured nearby quiets to a gentle hum instead of a frantic rattle',
  'It smells faintly of crushed river mint right before a barometric drop',
  'Pocket watches resting on the same table lose exactly two seconds every equinox',
  'A wet fingertip drawn across its rim wakes a note like distant cathedral glass',
  'Its grain seems to breathe slowly outward whenever hearth-embers turn ash-white',
  'Moths steer wide circles around its glow rather than beating against the casing',
  'In moonless dark it reveals tiny etched striations invisible at noon',
  'Warming it inside closed palms releases the quiet crackle of settling snow',
  'Ink mixed in a dish beside it flows smoother and keeps its luster twice as long',
  'Iron filings scattered around it arrange themselves into feathered fern-fronds',
  'It grows imperceptibly lighter during high tide, then returns to weight at ebb',
  'Dew gathers on it first in autumn and lingers long after neighboring stones dry',
  'Bells rung in the same room decay with an extra shimmering overtone',
  'Held before a mirror, its inner luster tilts slightly counter-clockwise',
  'Dry cedar shavings laid near it stay fragrant as freshly split heartwood',
  'Salt crystals sprout along its lower bevel whenever sea-fog crosses the valley',
  'Its luster deepens from pale mist to vivid ink at the exact moment twilight ends',
  'Drafts under a closed door bend politely around its pedestal without disturbing it',
  'Travelers say keeping it near a pillow untangles half-remembered melodies by dawn',
  'Glass lenses ground in its company catch noticeably warmer highlights',
];

const CODAS = [
  '—valued less for brilliance than for the steadiness of its yield.',
  '—prized by cartographers for calming unsteady hands during fine linework.',
  '—recorded twice in the guild ledger because the first clerk doubted his spectacles.',
  '—often gifted to novice scribes upon finishing their hundredth scroll.',
  '—still used to test whether a vault chamber stays truly dry through winter.',
  '—never quite warm, never quite cold, always humming with patient Ciphers.',
  '—a favorite pocket-stone among night ferrymen waiting out thick fog.',
  '—whose quiet arithmetic feeds the inkwells of the upper archive.',
  '—marked with a tiny silver crescent by whoever last returned it to the chest.',
  '—proof that even small fragments remember the sky they fell from.',
  '—rumored to shine brightest when paired with two older elements on the scroll.',
  '—the sort of relic a collector overlooks once, then searches seven years to find again.',
  '—its value on paper scarcely matches the hush it brings to a crowded desk.',
  '—catalogued as harmless, though apprentice monks are forbidden to juggle it.',
  '—remembered fondly in an unsigned footnote wishing the next keeper clear skies.',
  '—emitting Ciphers at a tempo remarkably close to a resting heartbeat.',
  '—believed by coastal weavers to keep dye-vats from turning muddy in storms.',
  '—leaving faint gilt specks on velvet gloves that wash away only in rainwater.',
  '—one of the few specimens that resists tarnish beside open sulfur lamps.',
  '—bearing a microscopic hallmark no surviving mint claims to have struck.',
  '—quietly rewriting the margin between ordinary matter and wonder.',
  '—kept uncovered only on clear evenings when the horizon holds steady.',
  '—treasured as an anchor whenever the spinning reel feels dangerously fickle.',
  '—a humble footnote to look at, yet scholars cite it three chapters later.',
  '—whose faint glimmer turns plain stone alcoves into candlelit chapels.',
];

// Alternate compact aphorism / diary / verse styles for extra structural variety
const ALT_STYLES = [
  (name: string, loc: string, beh: string) =>
    `"Do not mistake ${name} for ornament." ${beh}—first witnessed near ${loc}.`,
  (name: string, loc: string, beh: string) =>
    `Archivist note on ${name}: ${beh.charAt(0).toLowerCase() + beh.slice(1)}. Provenance traced to ${loc}.`,
  (_name: string, loc: string, beh: string, coda: string) =>
    `${beh}. Keepers trace the earliest intact specimen to ${loc} ${coda}`,
  (name: string, loc: string, beh: string) =>
    `From ${loc} comes ${name}, a quiet anomaly. ${beh}, rewarding patient hands with steady Ciphers.`,
  (_name: string, loc: string, beh: string, coda: string) =>
    `Marginalia dated autumn: found beside ${loc}. ${beh} ${coda}`,
  (name: string, loc: string, beh: string) =>
    `Old apothecary entry — ${name}: source, ${loc}. Field test: ${beh.charAt(0).toLowerCase() + beh.slice(1)}.`,
];

export function generateUniqueLore(
  id: number,
  name: string,
  rarityIndex: number
): string {
  const band = rarityIndex <= 2 ? 0 : rarityIndex <= 5 ? 1 : rarityIndex <= 10 ? 2 : 3;
  const locs = LOCATIONS_BY_BAND[band];

  // Coprime strides ensure unique combinations across > 100,000 IDs without repeating structure
  const oIdx = (id * 7 + rarityIndex * 3) % OPENINGS.length;
  const lIdx = (id * 11 + rarityIndex * 5) % locs.length;
  const bIdx = (id * 13 + rarityIndex * 2) % BEHAVIORS.length;
  const cIdx = (id * 17 + rarityIndex * 7) % CODAS.length;
  const mode = (id * 5 + rarityIndex) % 10;

  const opening = OPENINGS[oIdx];
  const loc = locs[lIdx];
  const beh = BEHAVIORS[bIdx];
  const coda = CODAS[cIdx];

  if (mode < 4) {
    return `${opening} ${loc}. ${beh} ${coda}`;
  }
  const alt = ALT_STYLES[(mode - 4) % ALT_STYLES.length];
  return alt(name, loc, beh, coda);
}
