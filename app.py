"""
BoundlessRNG — Single-File Python Flask Backend (PythonAnywhere Ready)

PythonAnywhere setup:
  1. Upload `app.py` and `templates/index.html` to `/home/<username>/boundlessrng/`.
  2. In PythonAnywhere Web tab -> WSGI configuration file:
       import sys
       sys.path.insert(0, '/home/<username>/boundlessrng')
       from app import app as application
  3. Optional environment variables for developer accounts (`stargaze`, `dev`):
       DEV_PASSCODE_STARGAZE
       DEV_PASSCODE_DEV
     If unset, the first person to register `stargaze` or `dev` claims the account
     and sets its securely hashed password permanently.
"""

from __future__ import annotations

import functools
import hmac
import json
import math
import os
import random
import re
import secrets
import sqlite3
import time
from typing import Any, Dict, List, Optional, Tuple

from flask import Flask, g, jsonify, request, send_from_directory
from werkzeug.security import check_password_hash, generate_password_hash

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "boundless_rng.db")

app = Flask(__name__, template_folder=os.path.join(BASE_DIR, "templates"))
app.config["JSON_SORT_KEYS"] = False
app.config["MAX_CONTENT_LENGTH"] = 64 * 1024  # 64 KB max JSON payload

DEV_USERNAMES = {"stargaze", "dev"}
USERNAME_RE = re.compile(r"^[a-zA-Z0-9_]{2,20}$")
SESSION_TTL_SEC = 60 * 60 * 24 * 7  # 7 days
MAX_OFFLINE_SEC = 60 * 60 * 72      # 72 hours
FRENZY_LUCK_MULTIPLIER = 3.0

_forced_frenzy_until: float = 0.0

# In-memory lightweight auth rate limiter (per process)
_auth_attempts: Dict[str, Tuple[int, float]] = {}


def check_auth_rate_limit(ip: str) -> bool:
    now = time.time()
    rec = _auth_attempts.get(ip)
    if not rec or now > rec[1]:
        _auth_attempts[ip] = (1, now + 60.0)
        return True
    if rec[0] >= 30:
        return False
    _auth_attempts[ip] = (rec[0] + 1, rec[1])
    return True


# ---------------------------------------------------------------------------
# 15 Rarities (with Prismatic) & 1,250 Deterministic Elements (tapering counts)
# ---------------------------------------------------------------------------

BASE_EQUIP_SLOTS = 3


def get_max_slots(level: int) -> int:
    return BASE_EQUIP_SLOTS + max(0, int(level))


RARITIES: List[Dict[str, Any]] = [
    {"index": 0,  "name": "Starter",      "count": 220, "minOdds": 2,                "maxOdds": 6,                  "minCps": 0.25,          "maxCps": 0.85,            "baseHue": 38,  "hueSpan": 22,  "sat": 24,  "lig": 72, "accentHex": "#cfc3ad", "secondaryHex": "#8f836e", "aura": "orbit",       "cutscene": False},
    {"index": 1,  "name": "Common",       "count": 190, "minOdds": 8,                "maxOdds": 26,                 "minCps": 1.1,           "maxCps": 3.4,             "baseHue": 182, "hueSpan": 30,  "sat": 38,  "lig": 68, "accentHex": "#89cfd6", "secondaryHex": "#4d919a", "aura": "ripple",      "cutscene": False},
    {"index": 2,  "name": "Decent",       "count": 155, "minOdds": 30,               "maxOdds": 96,                 "minCps": 4.2,           "maxCps": 12.5,            "baseHue": 148, "hueSpan": 28,  "sat": 52,  "lig": 62, "accentHex": "#6dd9a7", "secondaryHex": "#359c72", "aura": "prism",       "cutscene": False},
    {"index": 3,  "name": "Uncommon",     "count": 130, "minOdds": 110,              "maxOdds": 460,                "minCps": 16,            "maxCps": 55,              "baseHue": 198, "hueSpan": 28,  "sat": 72,  "lig": 64, "accentHex": "#5cc4f5", "secondaryHex": "#257eb8", "aura": "lattice",     "cutscene": False},
    {"index": 4,  "name": "Rare",         "count": 110, "minOdds": 520,              "maxOdds": 2600,               "minCps": 72,            "maxCps": 260,             "baseHue": 224, "hueSpan": 28,  "sat": 82,  "lig": 68, "accentHex": "#739bff", "secondaryHex": "#3d5fe0", "aura": "vortex",      "cutscene": False},
    {"index": 5,  "name": "Epic",         "count": 90,  "minOdds": 3100,             "maxOdds": 18500,              "minCps": 340,           "maxCps": 1450,            "baseHue": 262, "hueSpan": 32,  "sat": 84,  "lig": 70, "accentHex": "#b388ff", "secondaryHex": "#7645e0", "aura": "halo",        "cutscene": False},
    {"index": 6,  "name": "Legendary",    "count": 75,  "minOdds": 22000,            "maxOdds": 185000,             "minCps": 1950,          "maxCps": 9800,            "baseHue": 38,  "hueSpan": 24,  "sat": 92,  "lig": 64, "accentHex": "#fbbf49", "secondaryHex": "#d97706", "aura": "crown",       "cutscene": False},
    {"index": 7,  "name": "Mythical",     "count": 62,  "minOdds": 220000,           "maxOdds": 2200000,            "minCps": 14500,         "maxCps": 88000,           "baseHue": 334, "hueSpan": 26,  "sat": 90,  "lig": 68, "accentHex": "#fb71a5", "secondaryHex": "#be185d", "aura": "nebula",      "cutscene": True},
    {"index": 8,  "name": "Divine",       "count": 52,  "minOdds": 2600000,          "maxOdds": 24000000,           "minCps": 125000,        "maxCps": 760000,          "baseHue": 47,  "hueSpan": 18,  "sat": 95,  "lig": 78, "accentHex": "#fde68a", "secondaryHex": "#f59e0b", "aura": "seraph",      "cutscene": True},
    {"index": 9,  "name": "Prismatic",    "count": 44,  "minOdds": 28000000,         "maxOdds": 160000000,          "minCps": 920000,        "maxCps": 4400000,         "baseHue": 312, "hueSpan": 280, "sat": 96,  "lig": 74, "accentHex": "#f472b6", "secondaryHex": "#38bdf8", "aura": "prismatic",   "cutscene": True},
    {"index": 10, "name": "Celestial",    "count": 38,  "minOdds": 180000000,        "maxOdds": 950000000,          "minCps": 5200000,       "maxCps": 24000000,        "baseHue": 174, "hueSpan": 30,  "sat": 92,  "lig": 72, "accentHex": "#5eead4", "secondaryHex": "#0ea5e9", "aura": "eclipse",     "cutscene": True},
    {"index": 11, "name": "Astral",       "count": 32,  "minOdds": 1100000000,       "maxOdds": 14000000000,        "minCps": 32000000,      "maxCps": 240000000,       "baseHue": 242, "hueSpan": 34,  "sat": 94,  "lig": 76, "accentHex": "#a5b4fc", "secondaryHex": "#38bdf8", "aura": "astralWeb",   "cutscene": True},
    {"index": 12, "name": "Transcendent", "count": 26,  "minOdds": 18000000000,      "maxOdds": 260000000000,       "minCps": 310000000,     "maxCps": 2400000000,      "baseHue": 292, "hueSpan": 48,  "sat": 94,  "lig": 76, "accentHex": "#f0abfc", "secondaryHex": "#67e8f9", "aura": "fractal",     "cutscene": True},
    {"index": 13, "name": "Godlike",      "count": 18,  "minOdds": 340000000000,     "maxOdds": 6200000000000,      "minCps": 3400000000,    "maxCps": 32000000000,     "baseHue": 14,  "hueSpan": 36,  "sat": 98,  "lig": 68, "accentHex": "#ff9671", "secondaryHex": "#fde047", "aura": "supernova",   "cutscene": True},
    {"index": 14, "name": "???",          "count": 8,   "minOdds": 75000000000000,   "maxOdds": 10000000000000000,  "minCps": 350000000000,  "maxCps": 9500000000000,   "baseHue": 205, "hueSpan": 140, "sat": 100, "lig": 84, "accentHex": "#fef3c7", "secondaryHex": "#f472b6", "aura": "singularity", "cutscene": True},
]

PREFIXES: Dict[str, List[str]] = {
    "Starter":      ["Pale","Quiet","Faint","Dusty","Soft","Dim","Raw","Still","Damp","Mild","Ash","Mist","Drift","Dew","Clay","Silt","Flint","Chalk","Reed","Pebble","Dry","Linen","Vellum","Husk","Soot","Barren"],
    "Common":       ["Brisk","Clear","River","Breeze","Tidal","Frost","Slate","Moss","Cedar","Cinder","Shore","Cloud","Rain","Steam","Pine","Shale","Foam","Creek","Glaze","Gale","Birch","Loam"],
    "Decent":       ["Jade","Verdant","Fern","Polished","Tempered","Woven","Lichen","Glass","Amber","Glint","Meadow","Beryl","Clover","Quartz","Thorn","Grove","Vine","Sage","Loom","Sprig"],
    "Uncommon":     ["Cerulean","Current","Zephyr","Lagoon","Vapor","Cobalt","Rime","Mirage","Fjord","Crest","Prism","Ripple","Cascade","Squall","Monsoon","Sleet","Brine","Atoll","Pelagic","Aero"],
    "Rare":         ["Sapphire","Nocturne","Indigo","Abyssal","Moonlit","Storm","Tempest","Glacier","Vesper","Lapis","Trench","Twilight","Sonar","Rift","Pulse","Nimbus","Vault","Zenith","Azure","Kyanite"],
    "Epic":         ["Amethyst","Velvet","Violet","Arcane","Onyx","Phantom","Runic","Orchid","Dusk","Mirrored","Wraith","Shadow","Ether","Luminous","Enigma","Mystic","Covenant","Obsidian","Veiled","Sable"],
    "Legendary":    ["Solar","Gilded","Aurelian","Crown","Sovereign","Phoenix","Helios","Radiant","Imperial","Sunforged","Citrine","Ember","Golden","Dawn","Solstice","Pyre","Ochre","Monarch","Relic","Triumph"],
    "Mythical":     ["Crimson","Sakura","Nebula","Rosethorn","Seraphic","Fabled","Lotus","Carmine","Garnet","Chalice","Miracle","Valkyrie","Elysian","Bloom","Crystalline","Velour","Opaline","Scarlet","Reverie","Mythic"],
    "Divine":       ["Hallowed","Sanctum","Aureole","Blessed","Empyrean","Haloed","Sacred","Grace","Choir","Hymnal","Alabaster","Serene","Anointed","Censer","Chapel","Votive","Lustrous","Cherubic","Oracular","Mercy"],
    "Prismatic":    ["Spectrum","Refracted","Dichroic","Opal","Rainbow","Iridescent","Kaleidic","Chromatic","Sunbow","Birefringent","Crystal","Glassbow","Lustre","Aureola","Diamond","Polychrome","Glintbow","Spectral","Aurora","Dispersion"],
    "Celestial":    ["Ecliptic","Aurora","Equinox","Lunar","Perihelion","Comet","Corona","Syzygy","Solaria","Galilean","Boreal","Austral","Halcyon","Tethys","Aetherial","Selene","Orbital","Telescopic","Apogee","Meridian"],
    "Astral":       ["Sidereal","Starweave","Stargaze","Quasar","Pulsar","Lyra","Vega","Orion","Cassiopeia","Draconis","Cygnus","Andromeda","Hyperion","Altair","Polaris","Cepheid","Astrolabe","Noctilucent","Astromancer","Zeta"],
    "Transcendent": ["Tesseract","Euclid","Harmonic","Kaleidic","Mobius","Chromatic","Iridescent","Apeiron","Meta","Liminal","Ephemeral","Infinite","Sublime","Paradox","Recursive","Fractal","Aeonic","Higher","Unbound","Hyperbolic"],
    "Godlike":      ["Genesis","Omnis","Apex","Primordial","Hypernova","Cataclysm","Aegis","Pantheon","Sovereignty","Omega","Eternal","Fiat","Dominion","Crowned","Archon","Overlord","Titansoul","Cosmogenesis","Immortal","Throne"],
    "???":          ["Null","Unwritten","Zero","Singularity","Eventide","Hollow","Beyond","Unnamed"],
}

CORES: Dict[str, List[str]] = {
    "Starter":      ["Mote","Grain","Drop","Spark","Wisp","Pebble","Shard","Speck","Haze","Thread"],
    "Common":       ["Stone","Breeze","Stream","Ember","Leaf","Salt","Dew","Frost","Sand","Wave"],
    "Decent":       ["Crystal","Facet","Sprout","Petal","Lens","Charm","Chime","Gleam","Stone","Bloom"],
    "Uncommon":     ["Current","Feather","Tide","Vortex","Mirror","Prism","Spire","Pearl","Gale","Sigil"],
    "Rare":         ["Tempest","Relic","Talisman","Core","Echo","Crest","Compass","Beacon","Vial","Surge"],
    "Epic":         ["Codex","Lantern","Phantasm","Pendulum","Scepter","Veil","Chalice","Resonance","Glyph","Loom"],
    "Legendary":    ["Diadem","Sunstone","Aegis","Phoenix","Crown","Obelisk","Flare","Astrolabe","Banner","Regalia"],
    "Mythical":     ["Blossom","Nebula","Tear","Elegy","Heart","Mirage","Reverie","Sonata","Fable","Sanctuary"],
    "Divine":       ["Aureole","Covenant","Hymn","Feather","Halo","Incense","Mandala","Revelation","Seraph","Litany"],
    "Prismatic":    ["Prism","Facet","Spire","Crown","Refraction","Opal","Chime","Lens","Ribbon","Halo"],
    "Celestial":    ["Eclipse","Equinox","Orrery","Corona","Tide","Solstice","Comet","Horizon","Sphere","Meridian"],
    "Astral":       ["Constellation","Quasar","Nexus","Pulsar","Chronicle","Spiral","Starlight","Compass","Atlas","Rift"],
    "Transcendent": ["Manifold","Continuum","Symmetry","Harmonic","Paradox","Horizon","Mirror","Aeon","Matrix","Axis"],
    "Godlike":      ["Genesis","Supernova","Dominion","Apotheosis","Crowned Star","Firmament","Eternity","Creation","Decree","Throne"],
    "???":          ["Singularity","Paradox","Silence","Absence","End","Origin","Horizon","Axiom"],
}

SIGNATURES: Dict[str, List[Tuple[str, str]]] = {
    "Mythical": [
        ("Rose of Cygnus", "Petals spun from ionized hydrogen and vows that outlived their own empires."),
        ("Scarlet Reverie", "A fever-dream repeated by sleeping red giants once every thousand orbits."),
        ("Opaline Nocturne", "When moonlight pierces its marrow, four distant bells ring in a key no piano owns."),
    ],
    "Divine": [
        ("Choir of Dawn", "A thousand weightless notes suspended inside amber cathedral glass."),
        ("Sanctum Halo", "Its gilded edge burns warmer the closer a pilgrim walks toward quietude."),
        ("Gilded Benediction", "An unbroken shaft of morning cast centuries before the first sundial was carved."),
    ],
    "Prismatic": [
        ("Cathedral of Seven Rays", "Splits a single candle flame into forty-nine stained-glass corridors across the desk."),
        ("Dichroic Sovereign", "Gold when weighed in doubt, turquoise when held up against an honest oath."),
        ("Opaline Sunbow", "Scraped from the underside of an ice halo during a winter solstice eclipse."),
        ("Kaleidic Diadem", "Every blink rearranges its internal facets into a geometry never witnessed twice."),
    ],
    "Celestial": [
        ("Velvet Eclipse", "Moon and corona locked in breathless equilibrium above a tide that refuses to turn."),
        ("Boreal Orrery", "Brass rings turning in strict obedience to magnetic ribbons above the polar sea."),
        ("Syzygy Pearl", "Condensed in the exact heartbeat seven wandering worlds drew a single straight line."),
    ],
    "Astral": [
        ("Stargaze Meridian", "The hairline brass engraving from which every ancient chart of heaven was copied."),
        ("Quasar Sonata", "Crossed four billion light-years through dust and void without flattening a single chord."),
        ("Chronicle of Vega", "An etching of pale blue ink naming constellations that have not yet ignited."),
    ],
    "Transcendent": [
        ("Möbius Horizon", "Walk straight along its gilded rim and return standing inside-out beside your shadow."),
        ("Apeiron Prism", "Shatters blank white light into colours for which human throats lack consonants."),
        ("Aeonic Symmetry", "Reads identically whether unrolled from genesis forward or from ash backward."),
    ],
    "Godlike": [
        ("Fiat Lux", "The first syllable ever pressed into wet dark, still warm around the edges."),
        ("Crown of Firmaments", "Carries twelve nested galaxies like loose pearls threaded on spun brass."),
        ("Sovereign Hypernova", "Outshone its own universe for a single crystalline afternoon."),
        ("Throne of First Ink", "Where the scribe of horizons dipped their reed before naming north or south."),
    ],
    "???": [
        ("The Unwritten Axiom", "A sentence torn out of the bottom of the scroll so probability could keep pretending to be fair."),
        ("Eventide of Everything", "The calm exhale after the very last photon gives up the chase and sits down in the dark."),
        ("Zero Point Memory", "Remembers the exact temperature of the silence before the idea of 'before' was invented."),
        ("Fracture at 0x000", "A hairline crack in the margin where ink runs upward and clocks tick in prime numbers."),
        ("The Redacted Star", "Crossed out of seven thousand sky-atlases, yet still casts a sharp shadow through closed shutters."),
        ("Ouroboros Pause", "The missing heartbeat between the serpent letting go of its tail and biting down again."),
        ("Pale Singularity", "It never bothers pulling starlight inward; stray beams arrive and simply decide not to leave."),
        ("Boundless", "The quiet brass spindle around which all 1,250 threads of the scroll are wound."),
    ],
}

_LORE_OPENINGS = [
    "Found folded between cedar-scented pages of an unsigned ledger",
    "Scraped carefully from a brass astrolabe left out in winter drizzle",
    "Weighed by three blind watchmakers who disagreed on whether it fell upward",
    "First sketched in walnut ink along the margin of a ruined sea chart",
    "Distilled over a dying lantern while an entire harbor slept",
    "Recovered from the dry cistern beneath a collapsed observatory",
    "Caught inside a blown-glass ampoule during an unscheduled solar hush",
    "Catalogued in haste by an archivist whose handwriting trembled midway",
    "Lifted from warm hearth-ash long after the pilgrims broke camp",
    "Passed down in a velvet pillbox with no explanation save a wax seal",
    "Measured against a tuning fork carved from bog-oak and meteoric iron",
    "Discovered clinging to the underside of a bell clapper after vespers",
    "Gathered at low tide where basalt pillars drink the salt mist",
    "Traded for two winters of silence at a crossroads market",
    "Pinned beneath a crystal paperweight that slowly fogged with star-maps",
    "Uncovered when a centuries-old scroll tore along its gilded seam",
    "Pressed dry inside a herbarium alongside ferns that never grew on earth",
    "Spun into a fragile bead by wind spiraling through a hollow minaret",
    "Bartered from a ferryman who refused all silver stamped after noon",
    "Kept behind smoked quartz because candlelight made it hum aloud",
    "Drawn out of rain-soaked slate with a magnetized sewing needle",
    "Sealed inside a copper thimble and buried at the root of an olive tree",
    "Observed hovering half a thumb-width above an open compass rose",
    "Carved loose from frost that refused to thaw beside an iron stove",
    "Recorded only as a footnote until its faint pulse woke the scriptorium",
    "Collected from the lip of a fountain whose water runs warm in January",
    "Swept off a surveyor's desk after a meteor split the clouds overhead",
    "Bottled in olive oil so its edges would stop nicking the parchment",
    "Found resting atop a sundial whose gnomon cast two opposing shadows",
    "Wrapped in unbleached linen bearing the stamp of a vanished guild",
    "Prized by nocturnal glassblowers who swear it softens brittle melts",
    "Drawn onto vellum only by moonlight, since daylight blurs the stroke",
]

_LORE_LOCATIONS = [
    "beside the chalk cliffs of the outer estuary",
    "beneath the wind-carved vaults of the salt abbey",
    "along the drowned causeway north of the lantern reef",
    "inside the third drawer of the Meridian Scriptorium",
    "high on the shale terraces where sheep bells fade",
    "across the quiet glass flats of the lower ecliptic",
    "near the rusted sluice-gates of the old tidal mill",
    "within the octagonal cupola of the silent tower",
    "deep inside the amber veins of the western quarry",
    "upon the frost-bitten ridge overlooking seven valleys",
    "under the vaulted arches of the submerged library",
    "beyond the milestone where royal couriers turn back",
    "amid the reed-beds where migratory cranes wait out storms",
    "at the dead center of the forgotten cloister courtyard",
    "along the basalt shelf warmed by deep thermal vents",
    "where the upper veil brushes the rim of the ionosphere",
    "within a hollow geode rolled ashore after the equinox gale",
    "above the cloud-bank where balloonists lose their bearings",
    "inside a lead-lined coffer dredged from the emerald sound",
    "on the brass rail of the highest suspended aqueduct",
    "among the wind-chimes of the abandoned cliffside hermitage",
    "through the cracked oculus of the sunken planetarium",
    "around the iron stanchions of the polar relay station",
]

_LORE_BEHAVIORS = [
    "turns slightly warmer whenever someone speaks a half-truth nearby",
    "leaves a hairline trail of fine gold dust across fresh blotting paper",
    "rings an octave lower when carried through a narrow stone doorway",
    "bends candle flames three degrees toward whichever window faces east",
    "gathers droplets of cold dew even inside a parched desert tent",
    "slows nearby pocket-watches by four heartbeats every midnight",
    "casts a faint double silhouette that lags a fraction of a second behind",
    "smells faintly of crushed thyme, ozone, and rain on hot flagstones",
    "refuses to gather cobwebs no matter how many decades pass undisturbed",
    "pulses in quiet rhythm with the tide fifty leagues away",
    "makes ordinary ink shimmer like beetle-wings along freshly written vowels",
    "settles back into exact north-south alignment whenever the table is bumped",
    "dims the glare of noon into the soft amber of late October",
    "whispers like dry parchment unrolling whenever a storm crosses the ridge",
    "tastes of snowmelt and distant copper if held beneath the tongue",
    "numbs fingertips gently before warming them like sun-baked brick",
    "erases static from wool cloaks and calms skittish draft horses",
    "sings a brittle harmonic if brushed with the dry barb of a goose quill",
    "turns milk glass briefly transparent around its perimeter",
    "draws stray moths into neat concentric orbits until dawn",
    "causes compass needles to bow slightly downward as if greeting iron",
    "holds onto yesterday's warmth long after frost coats the windowsill",
    "splits harsh lantern-light into hair-thin threads of rose and verdigris",
    "seems heavier in the left palm than in the right by a single grain",
    "quiets ringing ears for anyone seated within arm's reach",
    "etches fleeting geometric frost across pewter cups left too close",
    "brightens for half a breath whenever a shooting star crosses the zenith",
    "answers distant thunder with a low, velvety vibration in the floorboards",
    "keeps wet vellum from curling even in a salt-heavy sea fog",
]

_LORE_CODAS = [
    "Elder scribes list it among the quiet anchors of the scroll.",
    "Apprentices are cautioned never to weigh it twice on the same afternoon.",
    "No twin specimen has ever survived a sea voyage intact.",
    "Its marginalia remain disputed by three rival colleges of optics.",
    "Collectors prize its stillness far above brighter, louder curios.",
    "Keepers log each cipher it yields in red vermilion ink.",
    "Cartographers still borrow its angle when ruling new horizons.",
    "Most travellers walk past a dozen before noticing the first glint.",
    "A single sliver suffices to steady an unbalanced brass orrery.",
    "Watchmen tuck it inside their lapels during the longest winter nights.",
    "Rumour claims the original binder hid one inside the spine itself.",
    "Glassmakers argue whether it formed in fire, pressure, or patience.",
    "Even skeptics lower their voices once it comes out of its silk wrap.",
    "Its index numeral was inked over twice before the ink finally dried.",
    "Astronomers consult its sheen when the sky refuses to clear.",
    "Several alchemists bankrupted themselves trying to coax a duplicate.",
    "In stillness, it yields ciphers with the discipline of a metronome.",
    "Old inventories name it a debt the sky forgot to collect.",
    "No wax seal can completely muffle the warmth leaking from its case.",
    "Mariners claim its glint predicts fair wind three bells before dawn.",
    "Its facets appear rough under a loupe, yet silk-smooth to bare skin.",
    "Chroniclers treat its rediscovery as a sign the page is turning.",
    "It prefers cedar chests and refuses to rest neatly upon bare slate.",
    "Historians date the first sighting to a year with two blue moons.",
    "Whoever holds it briefly remembers the smell of an unvisited library.",
]


def _generate_unique_lore(eid: int, r_idx: int, name: str) -> str:
    h = (eid * 2654435761 + r_idx * 40503) & 0xFFFFFFFF
    o = _LORE_OPENINGS[(eid * 7 + r_idx * 3 + (h % 5)) % len(_LORE_OPENINGS)]
    loc = _LORE_LOCATIONS[(eid * 11 + r_idx * 5 + ((h >> 4) % 7)) % len(_LORE_LOCATIONS)]
    b = _LORE_BEHAVIORS[(eid * 13 + r_idx * 7 + ((h >> 8) % 9)) % len(_LORE_BEHAVIORS)]
    c = _LORE_CODAS[(eid * 17 + r_idx * 11 + ((h >> 12) % 11)) % len(_LORE_CODAS)]
    voice = (eid * 3 + r_idx) % 8
    if voice == 0:
        return f"{o}, it {b}. {c}"
    if voice == 1:
        return f"It {b}, though originally {o.lower()} {loc}. {c}"
    if voice == 2:
        return f"{o} {loc}; keepers note it {b}."
    if voice == 3:
        return f"{c} {o}, where it {b}."
    if voice == 4:
        return f"Known from entries dated {loc}, {name} {b}. {c}"
    if voice == 5:
        return f"Scroll entry #{eid:04d}: {o.lower()}. In open air it {b}."
    if voice == 6:
        return f"Witnessed {loc}, this specimen {b}. {c}"
    return f"{o} {loc}. Even sealed under wax, it {b}."


def _hsl_to_hex(h: float, s: float, l: float) -> str:
    hue = h % 360.0
    sat = max(0.0, min(100.0, s)) / 100.0
    lig = max(0.0, min(100.0, l)) / 100.0
    c = (1.0 - abs(2.0 * lig - 1.0)) * sat
    x = c * (1.0 - abs((hue / 60.0) % 2.0 - 1.0))
    m = lig - c / 2.0
    r = g_ = b = 0.0
    if hue < 60:
        r, g_ = c, x
    elif hue < 120:
        r, g_ = x, c
    elif hue < 180:
        g_, b = c, x
    elif hue < 240:
        g_, b = x, c
    elif hue < 300:
        r, b = x, c
    else:
        r, b = c, x
    return "#{:02x}{:02x}{:02x}".format(
        round((r + m) * 255), round((g_ + m) * 255), round((b + m) * 255)
    )


def _round_nice_odds(val: float) -> int:
    if val < 20:
        return round(val)
    if val < 100:
        return round(val / 2.0) * 2
    mag = 10 ** (math.floor(math.log10(val)) - 1)
    return int(round(val / mag) * mag)


def _make_symbol(name: str, eid: int) -> str:
    words = re.sub(r"[^A-Za-z\s]", "", name).strip().split()
    if len(words) >= 2:
        return (words[0][0] + words[1][0]).upper()
    if words and len(words[0]) >= 2:
        return (words[0][0] + words[0][1]).upper()
    return f"E{eid % 10}"


def _build_catalog() -> List[Dict[str, Any]]:
    rng = random.Random(420771337)
    catalog: List[Dict[str, Any]] = []
    used: set[str] = set()
    eid = 1

    for cfg in RARITIES:
        rname = cfg["name"]
        count = cfg["count"]
        sigs = SIGNATURES.get(rname, [])
        pairs = [(p, c) for p in PREFIXES[rname] for c in CORES[rname]]
        rng.shuffle(pairs)
        pair_idx = 0

        for i in range(count):
            t = 1.0 if count == 1 else i / (count - 1)
            odds_raw = cfg["minOdds"] * ((cfg["maxOdds"] / cfg["minOdds"]) ** t)
            odds = 10_000_000_000_000_000 if (i == count - 1 and rname == "???") else max(2, _round_nice_odds(odds_raw))

            cps_raw = cfg["minCps"] * ((cfg["maxCps"] / cfg["minCps"]) ** t)
            cps = round(cps_raw, 2) if cps_raw < 10 else round(cps_raw)

            sig_slot = i - (count - len(sigs))
            name = ""
            lore = ""
            if 0 <= sig_slot < len(sigs) and sigs[sig_slot][0] not in used:
                name, lore = sigs[sig_slot]
            else:
                while pair_idx < len(pairs):
                    pref, core = pairs[pair_idx]
                    pair_idx += 1
                    cand = f"{pref} Essence" if pref == core else f"{pref} {core}"
                    if cand not in used:
                        name = cand
                        break
                if not name:
                    name = f"{rname} Resonance {i + 1}"
                lore = _generate_unique_lore(eid, cfg["index"], name)

            used.add(name)
            hue = (cfg["baseHue"] + (rng.random() - 0.5) * cfg["hueSpan"] * 2 + t * 14 + 360) % 360
            sec_hue = (hue + 28 + rng.random() * 34) % 360
            primary = _hsl_to_hex(hue, cfg["sat"], cfg["lig"])
            secondary = _hsl_to_hex(sec_hue, min(100, cfg["sat"] + 6), max(46, cfg["lig"] - 14))
            glow = _hsl_to_hex(hue, 100, min(92, cfg["lig"] + 14))

            catalog.append({
                "id": eid,
                "name": name,
                "symbol": _make_symbol(name, eid),
                "rarity": rname,
                "rarityIndex": cfg["index"],
                "odds": odds,
                "cps": cps,
                "primary": primary,
                "secondary": secondary,
                "glow": glow,
                "hue": round(hue, 1),
                "aura": cfg["aura"],
                "rings": 1 + (cfg["index"] // 3) + (i % 2),
                "particles": 16 + cfg["index"] * 7 + (i % 9),
                "spinSpeed": round(0.4 + rng.random() * 0.65 + cfg["index"] * 0.04, 3),
                "lore": lore,
            })
            eid += 1
    return catalog


ELEMENTS: List[Dict[str, Any]] = _build_catalog()
ELEMENT_BY_ID: Dict[int, Dict[str, Any]] = {e["id"]: e for e in ELEMENTS}
RARITY_MAP: Dict[str, Dict[str, Any]] = {r["name"]: r for r in RARITIES}
ELEMENTS_BY_RARITY: Dict[str, List[Dict[str, Any]]] = {
    r["name"]: [e for e in ELEMENTS if e["rarity"] == r["name"]] for r in RARITIES
}

UPGRADES: Dict[str, Dict[str, Any]] = {
    "luck":    {"name": "Fortune Lens",    "baseCost": 15,  "costGrowth": 2.35, "maxLevel": 80},
    "ciphers": {"name": "Aether Conduit",  "baseCost": 25,  "costGrowth": 2.45, "maxLevel": 80},
    "speed":   {"name": "Chrono Coil",     "baseCost": 40,  "costGrowth": 2.60, "maxLevel": 25},
    "slots":   {"name": "Resonance Slots", "baseCost": 180, "costGrowth": 6.50, "maxLevel": 5},
    "multi":   {"name": "Burst Prism",     "baseCost": 350, "costGrowth": 7.20, "maxLevel": 4},
}


def get_upgrade_cost(key: str, level: int) -> int:
    u = UPGRADES[key]
    return int(math.floor(u["baseCost"] * (u["costGrowth"] ** level)))


LUCK_BOOSTERS: List[Dict[str, Any]] = [
    {"id": "clover",              "name": "Clover",              "multiplier": 2,    "cost": 85,             "tagline": "A quiet four-leaf charm tuned for today's run."},
    {"id": "luck_pistol",         "name": "Luck Pistol",         "multiplier": 3,    "cost": 340,            "tagline": "Fires focused bursts of bent probability."},
    {"id": "luck_engine",         "name": "Luck Engine",         "multiplier": 5,    "cost": 1_500,          "tagline": "Twin brass flywheels spinning odds in your favor."},
    {"id": "luck_booster",        "name": "Luck Booster",        "multiplier": 7,    "cost": 6_500,          "tagline": "Pressurized aether injector for rarer threads."},
    {"id": "fortune_turbine",     "name": "Fortune Turbine",     "multiplier": 12,   "cost": 32_000,         "tagline": "Compresses starlight into denser anomaly streams."},
    {"id": "probability_rifle",   "name": "Probability Rifle",   "multiplier": 20,   "cost": 165_000,        "tagline": "Long-range sighting along unlikely horizons."},
    {"id": "starlight_catalyst",  "name": "Starlight Catalyst",  "multiplier": 35,   "cost": 920_000,        "tagline": "Ignites dormant celestial resonance."},
    {"id": "astral_reactor",      "name": "Astral Reactor",      "multiplier": 60,   "cost": 6_200_000,      "tagline": "Sustained orbital fusion of pure chance."},
    {"id": "chrono_dice",         "name": "Chrono Dice",         "multiplier": 110,  "cost": 45_000_000,     "tagline": "Rolls each instant twice and keeps the brighter."},
    {"id": "quantum_beacon",      "name": "Quantum Beacon",      "multiplier": 220,  "cost": 380_000_000,    "tagline": "Summons waveforms across collapsed timelines."},
    {"id": "celestial_overdrive", "name": "Celestial Overdrive", "multiplier": 500,  "cost": 4_200_000_000,  "tagline": "Redlines the ecliptic loom beyond safe tolerances."},
    {"id": "omniscience_core",    "name": "Omniscience Core",    "multiplier": 1250, "cost": 55_000_000_000, "tagline": "Glimpses forbidden outcomes written outside the index."},
]
BOOSTER_BY_ID: Dict[str, Dict[str, Any]] = {b["id"]: b for b in LUCK_BOOSTERS}


def get_today_utc(ts: Optional[float] = None) -> str:
    return time.strftime("%Y-%m-%d", time.gmtime(ts if ts is not None else time.time()))


def get_booster_multiplier(booster_id: Optional[str]) -> float:
    if not booster_id:
        return 1.0
    b = BOOSTER_BY_ID.get(booster_id)
    return float(b["multiplier"]) if b else 1.0


def get_single_roll_cost(rolls_today: int) -> int:
    n = max(0, int(rolls_today))
    cost = 1
    cap = 10_000_000_000_000_000
    for _ in range(n):
        nxt = math.ceil(cost * 1.25)
        cost = nxt if nxt > cost else cost + 1
        if cost >= cap:
            return cap
    return cost


def get_burst_roll_cost(rolls_today: int, count: int) -> int:
    return sum(get_single_roll_cost(rolls_today + i) for i in range(count))


def get_sell_value(el: Dict[str, Any]) -> int:
    return max(1, int(round(el["cps"] * 14 + (el["odds"] ** 0.42) * 0.9)))


def get_frenzy_info(ts: Optional[float] = None) -> Dict[str, Any]:
    now = ts if ts is not None else time.time()
    if _forced_frenzy_until > now:
        return {
            "active": True,
            "secondsRemaining": int(math.ceil(_forced_frenzy_until - now)),
            "secondsUntilNext": 0,
            "multiplier": FRENZY_LUCK_MULTIPLIER,
        }
    gm = time.gmtime(now)
    sec_in_hour = gm.tm_min * 60 + gm.tm_sec
    if sec_in_hour < 300:
        return {
            "active": True,
            "secondsRemaining": 300 - sec_in_hour,
            "secondsUntilNext": 0,
            "multiplier": FRENZY_LUCK_MULTIPLIER,
        }
    return {
        "active": False,
        "secondsRemaining": 0,
        "secondsUntilNext": 3600 - sec_in_hour,
        "multiplier": 1.0,
    }


def get_luck_multiplier(level: int) -> float:
    return 1.0 if level <= 0 else float(f"{1.22 ** level:.3g}")


def get_cipher_multiplier(level: int) -> float:
    return 1.0 if level <= 0 else float(f"{1.55 ** level:.3g}")


def get_cooldown_ms(level: int) -> int:
    return max(120, round(920 * (0.91 ** level)))


def get_multi_roll_count(level: int) -> int:
    counts = [1, 2, 3, 5, 10]
    return counts[min(len(counts) - 1, max(0, level))]


def compute_cps(equipped: List[int], inventory: Dict[str, int], cipher_lv: int) -> float:
    base = 0.0
    eq_set = set(equipped)
    for eid in equipped:
        el = ELEMENT_BY_ID.get(eid)
        if el:
            base += el["cps"]
    for k, cnt in inventory.items():
        if int(cnt) > 0:
            eid = int(k)
            if eid not in eq_set:
                el = ELEMENT_BY_ID.get(eid)
                if el:
                    base += el["cps"] * 0.1
    return base * get_cipher_multiplier(cipher_lv)


def roll_element(luck_multiplier: float = 1.0) -> Dict[str, Any]:
    eff = max(1.0, luck_multiplier)
    sys_rng = secrets.SystemRandom()
    for r in range(len(RARITIES) - 1, 0, -1):
        cfg = RARITIES[r]
        if cfg["name"] == "???":
            boost = eff ** 0.36
        elif r >= 11:
            boost = eff ** 0.68
        elif r >= 7:
            boost = eff ** 0.82
        else:
            boost = eff ** 0.92
        tier_base = min(0.28, (1.0 / cfg["minOdds"]) * 1.15)
        cap = 0.12 if r >= 12 else 0.40
        p = min(cap, tier_base * boost)
        if sys_rng.random() < p:
            return _pick_in_rarity(cfg["name"], eff, sys_rng)
    return _pick_in_rarity("Starter", eff, sys_rng)


def _pick_in_rarity(rarity: str, luck: float, sys_rng: random.SystemRandom) -> Dict[str, Any]:
    lst = ELEMENTS_BY_RARITY[rarity]
    bias = max(0.55, 1.75 - math.log10(max(1.0, luck)) * 0.10)
    u = sys_rng.random() ** bias
    idx = min(len(lst) - 1, int((1.0 - u) * len(lst)))
    return lst[idx]


# ---------------------------------------------------------------------------
# SQLite Database Layer (Parameterized Queries Only)
# ---------------------------------------------------------------------------

def get_db() -> sqlite3.Connection:
    if "db" not in g:
        conn = sqlite3.connect(DB_PATH, timeout=15)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL")
        conn.execute("PRAGMA foreign_keys=ON")
        g.db = conn
    return g.db


@app.teardown_appcontext
def close_db(_exc: Optional[BaseException]) -> None:
    conn = g.pop("db", None)
    if conn is not None:
        conn.close()


def init_db() -> None:
    conn = sqlite3.connect(DB_PATH)
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL,
            username_lower TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            is_dev INTEGER NOT NULL DEFAULT 0,
            banned INTEGER NOT NULL DEFAULT 0,
            ban_reason TEXT NOT NULL DEFAULT '',
            ciphers REAL NOT NULL DEFAULT 25,
            last_accrual REAL NOT NULL,
            total_rolls INTEGER NOT NULL DEFAULT 0,
            rolls_today INTEGER NOT NULL DEFAULT 0,
            roll_day TEXT NOT NULL DEFAULT '',
            active_booster TEXT,
            auto_sell_below INTEGER,
            last_roll REAL NOT NULL DEFAULT 0,
            rarest_element_id INTEGER,
            inventory_json TEXT NOT NULL DEFAULT '{}',
            equipped_json TEXT NOT NULL DEFAULT '[]',
            favorites_json TEXT NOT NULL DEFAULT '[]',
            upgrades_json TEXT NOT NULL DEFAULT '{"luck":0,"speed":0,"ciphers":0,"slots":0,"multi":0}',
            dev_luck_boost REAL NOT NULL DEFAULT 1,
            created_at REAL NOT NULL
        )
        """
    )
    # Safe auto-migration for pre-existing PythonAnywhere SQLite databases
    existing_cols = {r[1] for r in conn.execute("PRAGMA table_info(users)").fetchall()}
    migrations = [
        ("banned", "INTEGER NOT NULL DEFAULT 0"),
        ("ban_reason", "TEXT NOT NULL DEFAULT ''"),
        ("rolls_today", "INTEGER NOT NULL DEFAULT 0"),
        ("roll_day", "TEXT NOT NULL DEFAULT ''"),
        ("active_booster", "TEXT"),
        ("auto_sell_below", "INTEGER"),
        ("blessing_day", "TEXT NOT NULL DEFAULT ''"),
        ("sold_today", "INTEGER NOT NULL DEFAULT 0"),
        ("best_rarity_today", "INTEGER NOT NULL DEFAULT -1"),
        ("fused_today", "INTEGER NOT NULL DEFAULT 0"),
        ("boosters_bought_today", "INTEGER NOT NULL DEFAULT 0"),
        ("claimed_quests_json", "TEXT NOT NULL DEFAULT '[]'"),
    ]
    for col, col_def in migrations:
        if col not in existing_cols:
            conn.execute(f"ALTER TABLE users ADD COLUMN {col} {col_def}")
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS sessions (
            token TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL,
            expires_at REAL NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS chat_messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL,
            is_dev INTEGER NOT NULL DEFAULT 0,
            kind TEXT NOT NULL DEFAULT 'chat',
            text TEXT NOT NULL,
            color TEXT NOT NULL DEFAULT '',
            created_at REAL NOT NULL
        )
        """
    )
    conn.commit()
    conn.close()


_CHAT_RATE: Dict[str, float] = {}


def _append_chat(conn: sqlite3.Connection, username: str, is_dev: bool, kind: str, text: str, color: str = "") -> Dict[str, Any]:
    now_ms = int(time.time() * 1000)
    cur = conn.execute(
        "INSERT INTO chat_messages (username, is_dev, kind, text, color, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        (username, 1 if is_dev else 0, kind, text, color, now_ms),
    )
    # Trim old rows beyond the most recent 120
    conn.execute(
        "DELETE FROM chat_messages WHERE id NOT IN (SELECT id FROM chat_messages ORDER BY id DESC LIMIT 120)"
    )
    return {
        "id": cur.lastrowid,
        "username": username,
        "isDev": bool(is_dev),
        "kind": kind,
        "text": text,
        "color": color or None,
        "createdAt": now_ms,
    }


def _fmt_odds_short(odds: float) -> str:
    if odds >= 1e12:
        return f"1 in {odds/1e12:.1f}T"
    if odds >= 1e9:
        return f"1 in {odds/1e9:.1f}B"
    if odds >= 1e6:
        return f"1 in {odds/1e6:.1f}M"
    if odds >= 1e3:
        return f"1 in {odds/1e3:.1f}K"
    return f"1 in {int(round(odds))}"


DAILY_QUESTS: List[Dict[str, Any]] = [
    {"id": "roll_5", "target": 5, "baseReward": 40, "cpsSeconds": 12, "metric": "rolls_today"},
    {"id": "roll_10", "target": 10, "baseReward": 85, "cpsSeconds": 20, "metric": "rolls_today"},
    {"id": "roll_25", "target": 25, "baseReward": 340, "cpsSeconds": 45, "metric": "rolls_today"},
    {"id": "roll_50", "target": 50, "baseReward": 1200, "cpsSeconds": 95, "metric": "rolls_today"},
    {"id": "sell_5", "target": 5, "baseReward": 120, "cpsSeconds": 25, "metric": "sold_today"},
    {"id": "sell_20", "target": 20, "baseReward": 520, "cpsSeconds": 60, "metric": "sold_today"},
    {"id": "fuse_1", "target": 1, "baseReward": 180, "cpsSeconds": 35, "metric": "fused_today"},
    {"id": "fuse_3", "target": 3, "baseReward": 680, "cpsSeconds": 75, "metric": "fused_today"},
    {"id": "booster_1", "target": 1, "baseReward": 160, "cpsSeconds": 30, "metric": "boosters_bought_today"},
    {"id": "find_rare", "target": 4, "baseReward": 240, "cpsSeconds": 40, "metric": "best_rarity_today"},
    {"id": "find_epic", "target": 5, "baseReward": 600, "cpsSeconds": 70, "metric": "best_rarity_today"},
    {"id": "find_legendary", "target": 6, "baseReward": 1600, "cpsSeconds": 120, "metric": "best_rarity_today"},
]
DAILY_QUEST_BY_ID = {q["id"]: q for q in DAILY_QUESTS}


def _compute_mastery(u: Dict[str, Any]) -> Dict[str, int]:
    inv = u["inventory"]
    unique_count = len(inv)
    anomaly_count = 0
    for k in inv.keys():
        el = ELEMENT_BY_ID.get(int(k))
        if el and el["rarity"] == "???":
            anomaly_count += 1
    rarest = ELEMENT_BY_ID.get(u["rarest_element_id"]) if u["rarest_element_id"] else None
    rarest_idx = rarest["rarityIndex"] if rarest else -1
    tr = u["total_rolls"]
    ciph = u["ciphers"]
    rules = [
        (tr >= 1, 2, 2),
        (tr >= 100, 4, 3),
        (tr >= 500, 7, 6),
        (tr >= 1000, 12, 10),
        (unique_count >= 50, 5, 5),
        (unique_count >= 250, 10, 10),
        (unique_count >= 500, 14, 14),
        (rarest_idx >= 7, 6, 5),
        (rarest_idx >= 9, 10, 8),
        (rarest_idx >= 11, 14, 12),
        (ciph >= 100_000, 5, 8),
        (anomaly_count >= 1, 15, 15),
    ]
    luck_pct = 0
    cps_pct = 0
    for ok, lp, cp in rules:
        if ok:
            luck_pct += lp
            cps_pct += cp
    return {"anomalyCount": anomaly_count, "luckPct": luck_pct, "cpsPct": cps_pct}


init_db()


def _env_dev_passcode(username_lower: str) -> str:
    if username_lower == "stargaze":
        return os.environ.get("DEV_PASSCODE_STARGAZE", "").strip()
    if username_lower == "dev":
        return os.environ.get("DEV_PASSCODE_DEV", "").strip()
    return ""


def _parse_user_row(row: sqlite3.Row) -> Dict[str, Any]:
    keys = row.keys()
    today = get_today_utc()
    r_day = (row["roll_day"] if "roll_day" in keys and row["roll_day"] else today)
    ab = row["active_booster"] if "active_booster" in keys else None
    if ab not in BOOSTER_BY_ID:
        ab = None
    asb = row["auto_sell_below"] if "auto_sell_below" in keys else None
    if asb is not None:
        asb = int(asb)
        if asb < 1 or asb > 12:
            asb = None
    return {
        "id": row["id"],
        "username": row["username"],
        "username_lower": row["username_lower"],
        "is_dev": bool(row["is_dev"]),
        "banned": bool(row["banned"]) if "banned" in keys else False,
        "ban_reason": str(row["ban_reason"] or "") if "ban_reason" in keys else "",
        "ciphers": float(row["ciphers"]),
        "last_accrual": float(row["last_accrual"]),
        "total_rolls": int(row["total_rolls"]),
        "rolls_today": int(row["rolls_today"] or 0) if "rolls_today" in keys else 0,
        "roll_day": r_day,
        "active_booster": ab,
        "auto_sell_below": asb,
        "last_roll": float(row["last_roll"]),
        "rarest_element_id": row["rarest_element_id"],
        "inventory": json.loads(row["inventory_json"] or "{}"),
        "equipped": json.loads(row["equipped_json"] or "[]"),
        "favorites": json.loads(row["favorites_json"] or "[]"),
        "upgrades": json.loads(row["upgrades_json"] or '{"luck":0,"speed":0,"ciphers":0,"slots":0,"multi":0}'),
        "dev_luck_boost": float(row["dev_luck_boost"] or 1.0),
        "blessing_day": str(row["blessing_day"] or "") if "blessing_day" in keys else "",
        "sold_today": int(row["sold_today"] or 0) if "sold_today" in keys else 0,
        "best_rarity_today": int(row["best_rarity_today"]) if "best_rarity_today" in keys and row["best_rarity_today"] is not None else -1,
        "fused_today": int(row["fused_today"] or 0) if "fused_today" in keys else 0,
        "boosters_bought_today": int(row["boosters_bought_today"] or 0) if "boosters_bought_today" in keys else 0,
        "claimed_quests_today": json.loads(row["claimed_quests_json"] or "[]") if "claimed_quests_json" in keys else [],
    }


def _sync_daily(u: Dict[str, Any], ts: Optional[float] = None) -> None:
    today = get_today_utc(ts)
    if u["roll_day"] != today:
        u["roll_day"] = today
        u["rolls_today"] = 0
        u["active_booster"] = None
        u["sold_today"] = 0
        u["best_rarity_today"] = -1
        u["fused_today"] = 0
        u["boosters_bought_today"] = 0
        u["claimed_quests_today"] = []


def _accrue_and_save(conn: sqlite3.Connection, u: Dict[str, Any], now: Optional[float] = None) -> float:
    ts = now if now is not None else time.time()
    _sync_daily(u, ts)
    elapsed = min(MAX_OFFLINE_SEC, max(0.0, ts - u["last_accrual"]))
    base_cps = compute_cps(u["equipped"], u["inventory"], int(u["upgrades"].get("ciphers", 0)))
    mastery = _compute_mastery(u)
    cps = base_cps * (1.0 + mastery["cpsPct"] / 100.0)
    if elapsed > 0 and cps > 0:
        u["ciphers"] += cps * elapsed
    u["last_accrual"] = ts
    conn.execute(
        """
        UPDATE users
        SET ciphers = ?, last_accrual = ?, total_rolls = ?, rolls_today = ?,
            roll_day = ?, active_booster = ?, auto_sell_below = ?, last_roll = ?,
            rarest_element_id = ?, inventory_json = ?, equipped_json = ?,
            favorites_json = ?, upgrades_json = ?, dev_luck_boost = ?,
            banned = ?, ban_reason = ?, blessing_day = ?, sold_today = ?,
            best_rarity_today = ?, fused_today = ?, boosters_bought_today = ?,
            claimed_quests_json = ?
        WHERE id = ?
        """,
        (
            u["ciphers"],
            u["last_accrual"],
            u["total_rolls"],
            u["rolls_today"],
            u["roll_day"],
            u["active_booster"],
            u["auto_sell_below"],
            u["last_roll"],
            u["rarest_element_id"],
            json.dumps(u["inventory"]),
            json.dumps(u["equipped"]),
            json.dumps(u["favorites"]),
            json.dumps(u["upgrades"]),
            u["dev_luck_boost"],
            1 if u["banned"] else 0,
            u["ban_reason"],
            u["blessing_day"],
            u["sold_today"],
            u["best_rarity_today"],
            u["fused_today"],
            u["boosters_bought_today"],
            json.dumps(u["claimed_quests_today"]),
            u["id"],
        ),
    )
    return cps


def _serialize_user(u: Dict[str, Any], cps: float, now: Optional[float] = None) -> Dict[str, Any]:
    ts = now if now is not None else time.time()
    _sync_daily(u, ts)
    rarest = ELEMENT_BY_ID.get(u["rarest_element_id"]) if u["rarest_element_id"] else None
    up = u["upgrades"]
    multi = get_multi_roll_count(int(up.get("multi", 0)))
    b_mult = get_booster_multiplier(u["active_booster"])
    frenzy = get_frenzy_info(ts)
    mastery = _compute_mastery(u)
    eff_luck = (
        get_luck_multiplier(int(up.get("luck", 0)))
        * (1.0 + mastery["luckPct"] / 100.0)
        * b_mult
        * frenzy["multiplier"]
        * (max(1.0, u["dev_luck_boost"]) if u["is_dev"] else 1.0)
    )
    today = get_today_utc(ts)
    return {
        "id": str(u["id"]),
        "username": u["username"],
        "isDev": u["is_dev"],
        "banned": u["banned"],
        "ciphers": u["ciphers"],
        "cps": cps,
        "totalRolls": u["total_rolls"],
        "rollsToday": u["rolls_today"],
        "rollDay": u["roll_day"],
        "nextRollCost": get_single_roll_cost(u["rolls_today"]),
        "nextBurstCost": get_burst_roll_cost(u["rolls_today"], multi),
        "activeBooster": u["active_booster"],
        "boosterMultiplier": b_mult,
        "autoSellBelow": u["auto_sell_below"],
        "uniqueCount": len(u["inventory"]),
        "ownedUniqueCount": sum(1 for v in u["inventory"].values() if int(v) > 0),
        "rarestElementId": u["rarest_element_id"],
        "rarestElement": rarest,
        "inventory": u["inventory"],
        "equipped": u["equipped"],
        "favorites": u["favorites"],
        "maxSlots": get_max_slots(int(up.get("slots", 0))),
        "upgrades": up,
        "effectiveLuck": eff_luck,
        "devLuckBoost": u["dev_luck_boost"] if u["is_dev"] else 1.0,
        "cooldownMs": get_cooldown_ms(int(up.get("speed", 0))),
        "multiRollCount": multi,
        "frenzy": frenzy,
        "serverTime": int(ts * 1000),
        "blessingClaimedToday": u["blessing_day"] == today,
        "blessingAmount": max(50, int(round(cps * 45))),
        "soldToday": u["sold_today"],
        "bestRarityToday": u["best_rarity_today"],
        "fusedToday": u["fused_today"],
        "boostersBoughtToday": u["boosters_bought_today"],
        "claimedQuestsToday": u["claimed_quests_today"],
        "anomalyCount": mastery["anomalyCount"],
        "masteryLuckPct": mastery["luckPct"],
        "masteryCpsPct": mastery["cpsPct"],
    }


def _issue_session(conn: sqlite3.Connection, user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    conn.execute(
        "INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)",
        (token, user_id, time.time() + SESSION_TTL_SEC),
    )
    return token


def require_auth(fn):
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        auth = request.headers.get("Authorization", "")
        if not auth.startswith("Bearer "):
            return jsonify({"error": "Authentication required."}), 401
        token = auth[7:].strip()
        if not token:
            return jsonify({"error": "Authentication required."}), 401
        conn = get_db()
        row = conn.execute(
            """
            SELECT u.* FROM sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.token = ? AND s.expires_at > ?
            """,
            (token, time.time()),
        ).fetchone()
        if not row:
            return jsonify({"error": "Session expired. Please sign in again."}), 401
        u = _parse_user_row(row)
        if u["banned"] and u["username_lower"] not in DEV_USERNAMES:
            conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
            conn.commit()
            reason_txt = f" Reason: {u['ban_reason']}" if u["ban_reason"] else ""
            return jsonify({"error": f"This account has been banned.{reason_txt}"}), 403
        g.current_user = u
        g.current_token = token
        return fn(*args, **kwargs)
    return wrapper


def require_dev(fn):
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        u = getattr(g, "current_user", None)
        if not u or not u["is_dev"] or u["username_lower"] not in DEV_USERNAMES:
            return jsonify({"error": "Developer access restricted to stargaze and dev."}), 403
        return fn(*args, **kwargs)
    return wrapper


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@app.route("/")
def index():
    # Serve raw HTML without Jinja2 parsing so inline JS/CSS braces never collide
    return send_from_directory(os.path.join(BASE_DIR, "templates"), "index.html", mimetype="text/html")


@app.route("/api/catalog")
def api_catalog():
    return jsonify({"rarities": RARITIES, "elements": ELEMENTS, "boosters": LUCK_BOOSTERS})


@app.route("/api/frenzy")
def api_frenzy():
    now = time.time()
    return jsonify({
        "frenzy": get_frenzy_info(now),
        "forced": _forced_frenzy_until > now,
        "serverTime": int(now * 1000),
    })


@app.route("/api/auth/status")
def api_auth_status():
    conn = get_db()
    unclaimed = []
    for d in sorted(DEV_USERNAMES):
        exists = conn.execute("SELECT 1 FROM users WHERE username_lower = ?", (d,)).fetchone()
        if not exists and not _env_dev_passcode(d):
            unclaimed.append(d)
    total = conn.execute("SELECT COUNT(*) AS c FROM users WHERE COALESCE(banned, 0) = 0").fetchone()["c"]
    return jsonify({"unclaimedDevs": unclaimed, "totalPlayers": total})


@app.route("/api/register", methods=["POST"])
def api_register():
    if not check_auth_rate_limit(request.remote_addr or "unknown"):
        return jsonify({"error": "Too many requests. Wait a moment and try again."}), 429

    body = request.get_json(silent=True) or {}
    username = body.get("username", "").strip() if isinstance(body.get("username"), str) else ""
    password = body.get("password", "") if isinstance(body.get("password"), str) else ""

    if not USERNAME_RE.match(username):
        return jsonify({"error": "Username must be 2-20 characters (letters, numbers, underscores)."}), 400
    if len(password) < 6 or len(password) > 128:
        return jsonify({"error": "Password must be between 6 and 128 characters."}), 400

    lower = username.lower()
    if lower in DEV_USERNAMES and _env_dev_passcode(lower):
        return jsonify({"error": "This developer account is locked by server configuration. Sign in instead."}), 403

    conn = get_db()
    if conn.execute("SELECT 1 FROM users WHERE username_lower = ?", (lower,)).fetchone():
        return jsonify({"error": "That username is already taken."}), 409

    is_dev = 1 if lower in DEV_USERNAMES else 0
    now = time.time()
    pw_hash = generate_password_hash(password)
    cur = conn.execute(
        """
        INSERT INTO users (username, username_lower, password_hash, is_dev, ciphers, roll_day, last_accrual, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (username, lower, pw_hash, is_dev, 5000.0 if is_dev else 25.0, get_today_utc(now), now, now),
    )
    user_id = cur.lastrowid
    token = _issue_session(conn, user_id)
    conn.commit()
    row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    u = _parse_user_row(row)
    return jsonify({"token": token, "user": _serialize_user(u, 0.0, now)}), 201


@app.route("/api/login", methods=["POST"])
def api_login():
    if not check_auth_rate_limit(request.remote_addr or "unknown"):
        return jsonify({"error": "Too many requests. Wait a moment and try again."}), 429

    body = request.get_json(silent=True) or {}
    username = body.get("username", "").strip() if isinstance(body.get("username"), str) else ""
    password = body.get("password", "") if isinstance(body.get("password"), str) else ""
    if not username or not password or len(password) > 128:
        return jsonify({"error": "Enter both a username and password."}), 400

    lower = username.lower()
    conn = get_db()
    env_pass = _env_dev_passcode(lower)

    if lower in DEV_USERNAMES and env_pass:
        if not hmac.compare_digest(password.encode("utf-8"), env_pass.encode("utf-8")):
            return jsonify({"error": "Invalid username or password."}), 401
        row = conn.execute("SELECT * FROM users WHERE username_lower = ?", (lower,)).fetchone()
        if not row:
            now = time.time()
            cur = conn.execute(
                """
                INSERT INTO users (username, username_lower, password_hash, is_dev, ciphers, last_accrual, created_at)
                VALUES (?, ?, ?, 1, 5000.0, ?, ?)
                """,
                (lower, lower, generate_password_hash(password), now, now),
            )
            row = conn.execute("SELECT * FROM users WHERE id = ?", (cur.lastrowid,)).fetchone()
        u = _parse_user_row(row)
        u["is_dev"] = True
        cps = _accrue_and_save(conn, u)
        token = _issue_session(conn, u["id"])
        conn.commit()
        return jsonify({"token": token, "user": _serialize_user(u, cps)})

    row = conn.execute("SELECT * FROM users WHERE username_lower = ?", (lower,)).fetchone()
    if not row or not check_password_hash(row["password_hash"], password):
        return jsonify({"error": "Invalid username or password."}), 401

    u = _parse_user_row(row)
    if u["banned"] and lower not in DEV_USERNAMES:
        reason_txt = f" Reason: {u['ban_reason']}" if u["ban_reason"] else ""
        return jsonify({"error": f"This account has been banned.{reason_txt}"}), 403
    cps = _accrue_and_save(conn, u)
    token = _issue_session(conn, u["id"])
    conn.commit()
    return jsonify({"token": token, "user": _serialize_user(u, cps)})


@app.route("/api/logout", methods=["POST"])
@require_auth
def api_logout():
    conn = get_db()
    conn.execute("DELETE FROM sessions WHERE token = ?", (g.current_token,))
    conn.commit()
    return jsonify({"ok": True})


@app.route("/api/me")
@require_auth
def api_me():
    conn = get_db()
    u = g.current_user
    cps = _accrue_and_save(conn, u)
    conn.commit()
    return jsonify({"user": _serialize_user(u, cps)})


@app.route("/api/roll", methods=["POST"])
@require_auth
def api_roll():
    conn = get_db()
    u = g.current_user
    now = time.time()
    _accrue_and_save(conn, u, now)
    cooldown_sec = get_cooldown_ms(int(u["upgrades"].get("speed", 0))) / 1000.0
    if now - u["last_roll"] < max(0.06, cooldown_sec - 0.045):
        return jsonify({"error": "Resonance recharging."}), 429

    max_burst = get_multi_roll_count(int(u["upgrades"].get("multi", 0)))
    body = request.get_json(silent=True) or {}
    req_count = body.get("count")
    count = max(1, min(max_burst, int(req_count))) if isinstance(req_count, int) else max_burst

    has_owned = any(int(v) > 0 for v in u["inventory"].values())
    single_cost = get_single_roll_cost(u["rolls_today"])
    is_emergency_free = (not has_owned) and (u["ciphers"] < single_cost) and (count == 1)
    roll_cost = 0 if is_emergency_free else get_burst_roll_cost(u["rolls_today"], count)

    if u["ciphers"] < roll_cost:
        return jsonify({"error": f"Not enough Ciphers. Need {roll_cost:,} Ciphers for this roll.", "rollCost": roll_cost}), 400

    u["ciphers"] -= roll_cost
    frenzy = get_frenzy_info(now)
    mastery = _compute_mastery(u)
    eff_luck = (
        get_luck_multiplier(int(u["upgrades"].get("luck", 0)))
        * (1.0 + mastery["luckPct"] / 100.0)
        * get_booster_multiplier(u["active_booster"])
        * frenzy["multiplier"]
        * (max(1.0, u["dev_luck_boost"]) if u["is_dev"] else 1.0)
    )
    max_slots = get_max_slots(int(u["upgrades"].get("slots", 0)))
    rolls = []
    total_auto_sold = 0

    for _ in range(count):
        next_num = u["total_rolls"] + 1
        pity_mult = 5.0 if (next_num % 50 == 0) else (2.0 if (next_num % 10 == 0) else 1.0)
        el = roll_element(eff_luck * pity_mult)
        key = str(el["id"])
        is_new = key not in u["inventory"]
        prev = int(u["inventory"].get(key, 0))

        cur_rarest = ELEMENT_BY_ID.get(u["rarest_element_id"]) if u["rarest_element_id"] else None
        if not cur_rarest or el["odds"] > cur_rarest["odds"]:
            u["rarest_element_id"] = el["id"]

        should_auto_sell = (
            u["auto_sell_below"] is not None
            and el["rarityIndex"] < u["auto_sell_below"]
            and el["rarity"] != "???"
            and el["id"] not in u["favorites"]
        )
        if el["rarityIndex"] > u["best_rarity_today"]:
            u["best_rarity_today"] = el["rarityIndex"]
        if should_auto_sell:
            sold_for = get_sell_value(el)
            u["inventory"][key] = prev
            u["ciphers"] += sold_for
            u["sold_today"] += 1
            total_auto_sold += sold_for
            rolls.append({"element": el, "isNew": is_new, "autoSold": True, "soldFor": sold_for})
        else:
            u["inventory"][key] = prev + 1
            if len(u["equipped"]) < max_slots and el["id"] not in u["equipped"]:
                u["equipped"].append(el["id"])
            rolls.append({"element": el, "isNew": is_new, "autoSold": False, "soldFor": 0})

        if el["rarity"] == "???":
            _append_chat(conn, "SYSTEM", False, "anomaly", f"{u['username']} discovered something...")
        elif el["rarityIndex"] >= 9:
            _append_chat(
                conn,
                "SYSTEM",
                False,
                "announcement",
                f"{u['username']} unveiled {el['name']} ({el['rarity']} · {_fmt_odds_short(el['odds'])})",
                el.get("primary", ""),
            )

        u["total_rolls"] += 1
        u["rolls_today"] += 1

    u["last_roll"] = now
    cps = _accrue_and_save(conn, u, now)
    conn.commit()
    best = max(rolls, key=lambda r: r["element"]["odds"])
    return jsonify({
        "rolls": rolls,
        "best": best,
        "rollCost": roll_cost,
        "totalAutoSoldCiphers": total_auto_sold,
        "user": _serialize_user(u, cps, now),
    })


@app.route("/api/booster", methods=["POST"])
@require_auth
def api_booster():
    body = request.get_json(silent=True) or {}
    bid = body.get("boosterId", "").strip() if isinstance(body.get("boosterId"), str) else ""
    booster = BOOSTER_BY_ID.get(bid)
    if not booster:
        return jsonify({"error": "Unknown luck booster."}), 400
    conn = get_db()
    u = g.current_user
    now = time.time()
    _accrue_and_save(conn, u, now)
    if booster["multiplier"] <= get_booster_multiplier(u["active_booster"]):
        return jsonify({"error": "You already have an equal or stronger booster active today."}), 400
    if u["ciphers"] < booster["cost"]:
        return jsonify({"error": "Not enough Ciphers for this booster."}), 400
    u["ciphers"] -= booster["cost"]
    u["active_booster"] = booster["id"]
    u["boosters_bought_today"] += 1
    cps = _accrue_and_save(conn, u, now)
    conn.commit()
    return jsonify({"booster": booster, "user": _serialize_user(u, cps, now)})


@app.route("/api/sell", methods=["POST"])
@require_auth
def api_sell():
    body = request.get_json(silent=True) or {}
    eid = body.get("elementId")
    mode = body.get("mode") if body.get("mode") in ("one", "dupes", "all") else "one"
    if not isinstance(eid, int) or eid not in ELEMENT_BY_ID:
        return jsonify({"error": "Invalid element."}), 400
    el = ELEMENT_BY_ID[eid]
    conn = get_db()
    u = g.current_user
    now = time.time()
    _accrue_and_save(conn, u, now)
    key = str(eid)
    cnt = int(u["inventory"].get(key, 0))
    if cnt <= 0:
        return jsonify({"error": "No copies available to sell."}), 400
    is_fav = eid in u["favorites"]
    if mode == "one":
        if is_fav and cnt <= 1:
            return jsonify({"error": "Unfavorite this element before selling your last copy."}), 400
        sell_count = 1
    elif mode == "dupes":
        sell_count = max(0, cnt - 1)
        if sell_count <= 0:
            return jsonify({"error": "No duplicate copies to sell."}), 400
    else:
        if is_fav:
            return jsonify({"error": "Unfavorite this element before selling all copies."}), 400
        sell_count = cnt

    rem = cnt - sell_count
    u["inventory"][key] = rem
    if rem <= 0:
        u["equipped"] = [x for x in u["equipped"] if x != eid]
    gained = sell_count * get_sell_value(el)
    u["ciphers"] += gained
    u["sold_today"] += sell_count
    cps = _accrue_and_save(conn, u, now)
    conn.commit()
    return jsonify({"soldCount": sell_count, "gainedCiphers": gained, "user": _serialize_user(u, cps, now)})


@app.route("/api/sell-bulk", methods=["POST"])
@require_auth
def api_sell_bulk():
    body = request.get_json(silent=True) or {}
    below = body.get("belowRarityIndex")
    if not isinstance(below, int) or below < 1 or below > 14:
        return jsonify({"error": "Choose a valid rarity threshold."}), 400
    conn = get_db()
    u = g.current_user
    now = time.time()
    _accrue_and_save(conn, u, now)
    fav_set = set(u["favorites"])
    eq_set = set(u["equipped"])
    sold_count = 0
    gained = 0
    for key, val in list(u["inventory"].items()):
        cnt = int(val)
        if cnt <= 0:
            continue
        eid = int(key)
        if eid in fav_set or eid in eq_set:
            continue
        el = ELEMENT_BY_ID.get(eid)
        if not el or el["rarity"] == "???" or el["rarityIndex"] >= below:
            continue
        sold_count += cnt
        gained += cnt * get_sell_value(el)
        u["inventory"][key] = 0
    u["ciphers"] += gained
    u["sold_today"] += sold_count
    cps = _accrue_and_save(conn, u, now)
    conn.commit()
    return jsonify({"soldCount": sold_count, "gainedCiphers": gained, "user": _serialize_user(u, cps, now)})


@app.route("/api/autosell", methods=["POST"])
@require_auth
def api_autosell():
    body = request.get_json(silent=True) or {}
    raw = body.get("belowRarityIndex")
    conn = get_db()
    u = g.current_user
    if raw is None or raw == "":
        u["auto_sell_below"] = None
    elif isinstance(raw, int) and 1 <= raw <= 13:
        u["auto_sell_below"] = raw
    else:
        return jsonify({"error": "Invalid auto-sell rarity tier."}), 400
    cps = _accrue_and_save(conn, u)
    conn.commit()
    return jsonify({"user": _serialize_user(u, cps)})


@app.route("/api/equip", methods=["POST"])
@require_auth
def api_equip():
    body = request.get_json(silent=True) or {}
    eid = body.get("elementId")
    if not isinstance(eid, int) or eid not in ELEMENT_BY_ID:
        return jsonify({"error": "Invalid element."}), 400
    conn = get_db()
    u = g.current_user
    if int(u["inventory"].get(str(eid), 0)) <= 0:
        return jsonify({"error": "You do not own this element."}), 400

    max_slots = get_max_slots(int(u["upgrades"].get("slots", 0)))
    if eid in u["equipped"]:
        u["equipped"] = [x for x in u["equipped"] if x != eid]
    else:
        if len(u["equipped"]) >= max_slots:
            worst = min(u["equipped"], key=lambda x: ELEMENT_BY_ID[x]["cps"])
            u["equipped"].remove(worst)
        u["equipped"].append(eid)

    cps = _accrue_and_save(conn, u)
    conn.commit()
    return jsonify({"user": _serialize_user(u, cps)})


@app.route("/api/auto-equip", methods=["POST"])
@require_auth
def api_auto_equip():
    conn = get_db()
    u = g.current_user
    max_slots = get_max_slots(int(u["upgrades"].get("slots", 0)))
    owned = [
        ELEMENT_BY_ID[int(k)]
        for k, v in u["inventory"].items()
        if int(v) > 0 and int(k) in ELEMENT_BY_ID
    ]
    owned.sort(key=lambda e: e["cps"], reverse=True)
    u["equipped"] = [e["id"] for e in owned[:max_slots]]
    cps = _accrue_and_save(conn, u)
    conn.commit()
    return jsonify({"user": _serialize_user(u, cps)})


@app.route("/api/favorite", methods=["POST"])
@require_auth
def api_favorite():
    body = request.get_json(silent=True) or {}
    eid = body.get("elementId")
    if not isinstance(eid, int) or eid not in ELEMENT_BY_ID:
        return jsonify({"error": "Invalid element."}), 400
    conn = get_db()
    u = g.current_user
    if eid in u["favorites"]:
        u["favorites"] = [x for x in u["favorites"] if x != eid]
    else:
        u["favorites"].append(eid)
    cps = _accrue_and_save(conn, u)
    conn.commit()
    return jsonify({"user": _serialize_user(u, cps)})


@app.route("/api/upgrade", methods=["POST"])
@require_auth
def api_upgrade():
    body = request.get_json(silent=True) or {}
    key = body.get("key")
    if key not in UPGRADES:
        return jsonify({"error": "Unknown upgrade."}), 400
    conn = get_db()
    u = g.current_user
    _accrue_and_save(conn, u)
    cur_lv = int(u["upgrades"].get(key, 0))
    if cur_lv >= UPGRADES[key]["maxLevel"]:
        return jsonify({"error": "Upgrade already at maximum level."}), 400
    cost = get_upgrade_cost(key, cur_lv)
    if u["ciphers"] < cost:
        return jsonify({"error": "Not enough Ciphers."}), 400
    u["ciphers"] -= cost
    u["upgrades"][key] = cur_lv + 1
    cps = _accrue_and_save(conn, u)
    conn.commit()
    return jsonify({"user": _serialize_user(u, cps)})


@app.route("/api/chat", methods=["GET", "POST"])
def api_chat():
    conn = get_db()
    if request.method == "GET":
        try:
            after = int(request.args.get("after", "0"))
        except ValueError:
            after = 0
        if after > 0:
            rows = conn.execute(
                "SELECT id, username, is_dev, kind, text, color, created_at FROM chat_messages WHERE id > ? ORDER BY id ASC LIMIT 80",
                (after,),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT id, username, is_dev, kind, text, color, created_at FROM (SELECT * FROM chat_messages ORDER BY id DESC LIMIT 80) ORDER BY id ASC"
            ).fetchall()
        return jsonify({
            "messages": [
                {
                    "id": r["id"],
                    "username": r["username"],
                    "isDev": bool(r["is_dev"]),
                    "kind": r["kind"],
                    "text": r["text"],
                    "color": r["color"] or None,
                    "createdAt": int(r["created_at"]),
                }
                for r in rows
            ]
        })

    # POST requires valid Bearer token
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        return jsonify({"error": "Sign in to chat."}), 401
    tok = auth_header[7:].strip()
    srow = conn.execute("SELECT user_id, expires_at FROM sessions WHERE token = ?", (tok,)).fetchone()
    if not srow or srow["expires_at"] < time.time():
        return jsonify({"error": "Session expired."}), 401
    urow = conn.execute("SELECT * FROM users WHERE id = ?", (srow["user_id"],)).fetchone()
    if not urow:
        return jsonify({"error": "Account not found."}), 401
    u = _parse_user_row(urow)
    if u["banned"] and u["username_lower"] not in DEV_USERNAMES:
        return jsonify({"error": "This account has been banned."}), 403

    now = time.time()
    last = _CHAT_RATE.get(u["username_lower"], 0.0)
    if now - last < 1.4:
        return jsonify({"error": "Please wait a moment before sending another message."}), 429
    body = request.get_json(silent=True) or {}
    raw = body.get("text", "")
    if not isinstance(raw, str):
        return jsonify({"error": "Invalid message."}), 400
    cleaned = " ".join("".join(ch if ord(ch) >= 32 else " " for ch in raw).split()).strip()
    if not cleaned:
        return jsonify({"error": "Message cannot be empty."}), 400
    if len(cleaned) > 220:
        return jsonify({"error": "Message must be 220 characters or fewer."}), 400
    _CHAT_RATE[u["username_lower"]] = now
    msg = _append_chat(conn, u["username"], u["is_dev"], "chat", cleaned)
    conn.commit()
    return jsonify({"message": msg}), 201


@app.route("/api/fuse", methods=["POST"])
@require_auth
def api_fuse():
    body = request.get_json(silent=True) or {}
    r_idx = body.get("rarityIndex")
    if not isinstance(r_idx, int) or r_idx < 0 or r_idx > 7:
        return jsonify({"error": "Select a valid tier to fuse (Starter through Mythical)."}), 400
    conn = get_db()
    u = g.current_user
    now = time.time()
    _accrue_and_save(conn, u, now)
    fav_set = set(u["favorites"])
    eq_set = set(u["equipped"])
    candidates = []
    total_avail = 0
    for k, cnt in u["inventory"].items():
        cnt_i = int(cnt)
        if cnt_i <= 0:
            continue
        eid = int(k)
        el = ELEMENT_BY_ID.get(eid)
        if not el or el["rarityIndex"] != r_idx:
            continue
        protect = 1 if (eid in fav_set or eid in eq_set) else 0
        avail = max(0, cnt_i - protect)
        if avail > 0:
            candidates.append((k, avail))
            total_avail += avail
    if total_avail < 5:
        return jsonify({"error": "Need 5 spare copies of that tier."}), 400
    rem = 5
    for k, avail in candidates:
        if rem <= 0:
            break
        take = min(avail, rem)
        u["inventory"][k] = max(0, int(u["inventory"][k]) - take)
        rem -= take
    next_pool = [e for e in ELEMENTS if e["rarityIndex"] == r_idx + 1]
    if not next_pool:
        return jsonify({"error": "Cannot fuse above Mythical."}), 400
    forged = random.choice(next_pool)
    fk = str(forged["id"])
    is_new = fk not in u["inventory"]
    u["inventory"][fk] = int(u["inventory"].get(fk, 0)) + 1
    u["fused_today"] += 1
    if forged["rarityIndex"] > u["best_rarity_today"]:
        u["best_rarity_today"] = forged["rarityIndex"]
    cur_rarest = ELEMENT_BY_ID.get(u["rarest_element_id"]) if u["rarest_element_id"] else None
    if not cur_rarest or forged["odds"] > cur_rarest["odds"]:
        u["rarest_element_id"] = forged["id"]
    if forged["rarityIndex"] >= 8:
        _append_chat(conn, "SYSTEM", False, "announcement", f"{u['username']} forged {forged['name']} ({forged['rarity']})", forged.get("primary", ""))
    cps = _accrue_and_save(conn, u, now)
    conn.commit()
    return jsonify({"forged": forged, "isNew": is_new, "user": _serialize_user(u, cps, now)})


@app.route("/api/blessing", methods=["POST"])
@require_auth
def api_blessing():
    conn = get_db()
    u = g.current_user
    now = time.time()
    cps = _accrue_and_save(conn, u, now)
    today = get_today_utc(now)
    if u["blessing_day"] == today:
        return jsonify({"error": "Today's Celestial Blessing has already been claimed."}), 400
    amount = max(50, int(round(cps * 45)))
    u["ciphers"] += amount
    u["blessing_day"] = today
    cps = _accrue_and_save(conn, u, now)
    conn.commit()
    return jsonify({"amount": amount, "user": _serialize_user(u, cps, now)})


@app.route("/api/quest-claim", methods=["POST"])
@require_auth
def api_quest_claim():
    body = request.get_json(silent=True) or {}
    qid = body.get("questId", "")
    if not isinstance(qid, str) or qid not in DAILY_QUEST_BY_ID:
        return jsonify({"error": "Unknown quest."}), 400
    q = DAILY_QUEST_BY_ID[qid]
    conn = get_db()
    u = g.current_user
    now = time.time()
    cps = _accrue_and_save(conn, u, now)
    if qid in u["claimed_quests_today"]:
        return jsonify({"error": "Quest reward already claimed today."}), 400
    progress = int(u.get(q["metric"], 0))
    if progress < q["target"]:
        return jsonify({"error": "Quest objective not yet complete."}), 400
    reward = max(int(q["baseReward"]), int(round(cps * float(q["cpsSeconds"]))))
    u["ciphers"] += reward
    u["claimed_quests_today"].append(qid)
    cps = _accrue_and_save(conn, u, now)
    conn.commit()
    return jsonify({"reward": reward, "questId": qid, "user": _serialize_user(u, cps, now)})


@app.route("/api/leaderboard")
def api_leaderboard():
    sort_by = "rarest" if request.args.get("sort") == "rarest" else "ciphers"
    conn = get_db()
    now = time.time()
    rows = conn.execute("SELECT * FROM users WHERE COALESCE(banned, 0) = 0").fetchall()
    players = []
    for row in rows:
        u = _parse_user_row(row)
        cps = _accrue_and_save(conn, u, now)
        rarest = ELEMENT_BY_ID.get(u["rarest_element_id"]) if u["rarest_element_id"] else None
        players.append({
            "username": u["username"],
            "isDev": u["is_dev"],
            "ciphers": u["ciphers"],
            "cps": cps,
            "totalRolls": u["total_rolls"],
            "uniqueCount": len(u["inventory"]),
            "rarest": {
                "id": rarest["id"],
                "name": rarest["name"],
                "symbol": rarest["symbol"],
                "rarity": rarest["rarity"],
                "rarityIndex": rarest["rarityIndex"],
                "odds": rarest["odds"],
                "primary": rarest["primary"],
                "secondary": rarest["secondary"],
            } if rarest else None,
        })
    conn.commit()
    if sort_by == "rarest":
        players.sort(key=lambda p: (p["rarest"]["odds"] if p["rarest"] else 0, p["ciphers"]), reverse=True)
    else:
        players.sort(key=lambda p: (p["ciphers"], p["rarest"]["odds"] if p["rarest"] else 0), reverse=True)
    return jsonify({"sort": sort_by, "totalPlayers": len(players), "players": players})


@app.route("/api/dev/grant", methods=["POST"])
@require_auth
@require_dev
def api_dev_grant():
    body = request.get_json(silent=True) or {}
    conn = get_db()
    u = g.current_user
    _accrue_and_save(conn, u)
    if body.get("resetCiphers") is True:
        u["ciphers"] = 0.0
        u["last_accrual"] = time.time()
    if body.get("resetDailyRolls") is True:
        u["rolls_today"] = 0
    if isinstance(body.get("addCiphers"), (int, float)) and math.isfinite(body["addCiphers"]):
        u["ciphers"] += max(0.0, min(1e18, float(body["addCiphers"])))
    if isinstance(body.get("removeCiphers"), (int, float)) and math.isfinite(body["removeCiphers"]):
        u["ciphers"] = max(0.0, u["ciphers"] - max(0.0, min(1e18, float(body["removeCiphers"]))))
    if isinstance(body.get("luckBoost"), (int, float)) and math.isfinite(body["luckBoost"]):
        u["dev_luck_boost"] = max(1.0, min(1e12, float(body["luckBoost"])))
    cps = _accrue_and_save(conn, u)
    conn.commit()
    return jsonify({"user": _serialize_user(u, cps)})


@app.route("/api/dev/spawn", methods=["POST"])
@require_auth
@require_dev
def api_dev_spawn():
    body = request.get_json(silent=True) or {}
    chosen = None
    if isinstance(body.get("elementId"), int):
        chosen = ELEMENT_BY_ID.get(body["elementId"])
    elif isinstance(body.get("rarity"), str) and body["rarity"] in ELEMENTS_BY_RARITY:
        chosen = secrets.choice(ELEMENTS_BY_RARITY[body["rarity"]])
    if not chosen:
        return jsonify({"error": "Specify a valid elementId or rarity."}), 400

    conn = get_db()
    u = g.current_user
    key = str(chosen["id"])
    is_new = key not in u["inventory"]
    u["inventory"][key] = int(u["inventory"].get(key, 0)) + 1
    u["total_rolls"] += 1
    cur_rarest = ELEMENT_BY_ID.get(u["rarest_element_id"]) if u["rarest_element_id"] else None
    if not cur_rarest or chosen["odds"] > cur_rarest["odds"]:
        u["rarest_element_id"] = chosen["id"]
    cps = _accrue_and_save(conn, u)
    conn.commit()
    return jsonify({"element": chosen, "isNew": is_new, "user": _serialize_user(u, cps)})


@app.route("/api/dev/users")
@require_auth
@require_dev
def api_dev_users():
    conn = get_db()
    rows = conn.execute("SELECT * FROM users ORDER BY is_dev DESC, banned DESC, username_lower ASC").fetchall()
    users = []
    now = time.time()
    for row in rows:
        u = _parse_user_row(row)
        _sync_daily(u, now)
        users.append({
            "username": u["username"],
            "isDev": u["is_dev"],
            "banned": u["banned"],
            "banReason": u["ban_reason"],
            "ciphers": u["ciphers"],
            "totalRolls": u["total_rolls"],
            "rollsToday": u["rolls_today"],
        })
    return jsonify({"users": users})


@app.route("/api/dev/ban", methods=["POST"])
@require_auth
@require_dev
def api_dev_ban():
    body = request.get_json(silent=True) or {}
    target_name = body.get("username", "").strip() if isinstance(body.get("username"), str) else ""
    banned = body.get("banned") is not False
    reason = body.get("reason", "").strip()[:140] if isinstance(body.get("reason"), str) else ""
    if not target_name:
        return jsonify({"error": "Enter a username."}), 400
    lower = target_name.lower()
    if lower in DEV_USERNAMES:
        return jsonify({"error": "Developer accounts cannot be banned."}), 403
    conn = get_db()
    row = conn.execute("SELECT id, username FROM users WHERE username_lower = ?", (lower,)).fetchone()
    if not row:
        return jsonify({"error": f'Account "{target_name}" not found.'}), 404
    conn.execute(
        "UPDATE users SET banned = ?, ban_reason = ? WHERE id = ?",
        (1 if banned else 0, reason if banned else "", row["id"]),
    )
    if banned:
        conn.execute("DELETE FROM sessions WHERE user_id = ?", (row["id"],))
    conn.commit()
    return jsonify({"ok": True, "target": {"username": row["username"], "banned": banned, "banReason": reason if banned else ""}})


@app.route("/api/dev/frenzy", methods=["POST"])
@require_auth
@require_dev
def api_dev_frenzy():
    global _forced_frenzy_until
    body = request.get_json(silent=True) or {}
    raw_mins = body.get("durationMinutes", 5)
    mins = float(raw_mins) if isinstance(raw_mins, (int, float)) and math.isfinite(raw_mins) else 5.0
    now = time.time()
    if mins <= 0:
        _forced_frenzy_until = 0.0
    else:
        _forced_frenzy_until = now + min(60.0, max(0.5, mins)) * 60.0
    conn = get_db()
    u = g.current_user
    cps = _accrue_and_save(conn, u, now)
    conn.commit()
    return jsonify({
        "frenzy": get_frenzy_info(now),
        "forced": _forced_frenzy_until > now,
        "user": _serialize_user(u, cps, now),
    })


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=False)
