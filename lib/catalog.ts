import { line, fonts, type Design, type Layer, type Page } from "./studio"

const designs: Design[] = []
export const artwork: Record<string, number> = {}
function add(id: string, name: string, category: string, num: number, ink: string, layers: Layer[]) {
  artwork[id] = num
  designs.push({
    id,
    name,
    category,
    premium: ![2, 3, 9, 10].includes(num),
    active: true,
    page: {
      background: "/api/art/" + id,
      color: "#fff8f0",
      layers: layers.map((l) => ({ ...l, color: ink })),
    },
  })
}
const first = (y: number, x = 300, width = 430) =>
  line("First name", "Aarav", y, 52, undefined, fonts[1], x, width)
const second = (y: number, x = 300, width = 430) =>
  line("Second name", "Mira", y, 52, undefined, fonts[1], x, width)
const date = (y: number, x = 300, width = 380) =>
  line("Date", "18 February 2027", y, 27, undefined, fonts[0], x, width)
const time = (y: number, x = 300, width = 190) =>
  line("Time", "6:00 PM", y, 24, undefined, fonts[0], x, width)
const venue = (y: number, x = 300, width = 400) =>
  line("Venue", "The Rose Garden, Jaipur", y, 25, undefined, fonts[0], x, width)
const names = (y: number) => line("Couple", "Aarav & Mira", y, 50, undefined, fonts[1])
const split = (y: number) => [date(y, 185, 195), time(y, 415, 140)]
add("nikah-royale", "Nikah Royale", "Muslim", 10, "#324c34", [
  first(355),
  second(488),
  date(600),
  time(641),
  venue(686),
])
add("noor-palace", "Noor Palace", "Muslim", 11, "#923746", [
  first(285),
  second(406),
  date(483),
  time(535, 180, 124),
  line("Day", "Thursday", 535, 24, undefined, fonts[0], 410, 130),
  venue(618),
])
add("celestial-night", "Celestial Night", "Christian", 15, "#283956", [
  first(259),
  second(407),
  ...split(558),
  venue(674),
])
add("aayat-of-love", "Aayat of Love", "Muslim", 12, "#643330", [
  first(258),
  second(390),
  date(450, 215, 100),
  time(450, 396, 98),
  venue(515),
])
add("blessed-promise", "Blessed Promise", "Christian", 14, "#324e79", [
  first(157, 194, 180),
  second(157, 406, 175),
  date(337, 102, 165),
  time(337, 258, 110),
  venue(337, 421, 192),
])
add("barakah-gold", "Barakah Gold", "Muslim", 13, "#4c371a", [names(489), date(563), time(607), venue(660)])
add("mangalam-vivaah", "Mangalam Vivaah", "Hindu", 1, "#96193c", [
  first(253),
  second(348),
  ...split(550),
  venue(671),
])
add("mehndi-celebration-premium", "Mehndi Celebration", "Hindu", 4, "#ffedba", [
  line("Title", "Mehndi night", 216, 57, undefined, fonts[1]),
  names(305),
  date(375),
  time(415),
  venue(460, 245, 333),
])
add("garden-romance-premium", "Garden Romance", "Christian", 5, "#77502b", [
  first(175),
  second(306),
  ...split(471),
  venue(577),
])
add("elegant-couple", "Elegant Couple", "Christian", 6, "#493725", [
  first(261),
  second(378),
  ...split(610),
  venue(704),
])
add("sanskriti-vivah", "Sanskriti Vivah", "Hindu", 7, "#98213f", [
  line("Invitation", "You are warmly invited", 247),
  names(324),
  date(471),
  time(511),
  venue(555, 300, 288),
])
add("kalyanam-gold", "Kalyanam Gold", "Hindu", 8, "#972531", [
  names(434),
  date(493),
  time(540),
  venue(596, 300, 316),
])

add("engagement", "Rose vows", "Engagement", 2, "#753640", [
  line("Title", "Engagement", 171, 32),
  line("Couple", "Aarav & Mira", 255, 58, undefined, fonts[1], 300, 275),
  line("Invitation", "Please join us to celebrate", 345, 21, undefined, fonts[0], 300, 240),
  date(520),
  time(567),
  venue(620),
])
add("save-the-date", "The announcement", "Save the Date", 3, "#572669", [
  line("Title", "Save the Date", 176, 34),
  names(252),
  date(329),
  venue(384),
])
add("housewarming", "A new address", "Housewarming", 9, "#55210c", [
  line("Title", "Housewarming", 184, 42),
  line("Host", "The Patels", 484, 54, undefined, fonts[1]),
  date(545),
  time(585),
  venue(628),
])

const occasions: [string, string, string, string, string, Page["frame"], string, string][] = [
  [
    "Haldi",
    "Golden morning",
    "#ffe290",
    "#814413",
    "#b64f14",
    "Petals",
    "Aarav & Mira",
    "A little turmeric, a lot of love",
  ],
  [
    "Mehndi",
    "Henna garden",
    "#163c32",
    "#ffe6bd",
    "#e5ad62",
    "Arches",
    "Mira",
    "An afternoon of henna and laughter",
  ],
  [
    "Sangeet",
    "An evening of music",
    "#292443",
    "#ffdab2",
    "#cf975a",
    "Stars",
    "Aarav & Mira",
    "Put on your dancing shoes",
  ],
  [
    "Reception",
    "After the vows",
    "#501d30",
    "#fff1d2",
    "#eba986",
    "Arches",
    "Aarav & Mira",
    "Dinner and dancing to follow",
  ],
  [
    "Anniversary",
    "Still in love",
    "#fff6df",
    "#7a3036",
    "#ba8249",
    "Petals",
    "Kiran & Dev",
    "Celebrating twenty years together",
  ],
  [
    "Baby shower",
    "Little blossom",
    "#e3f0e8",
    "#254239",
    "#699886",
    "Petals",
    "Ananya",
    "A little one is on the way",
  ],
  [
    "Birthday",
    "Birthday stars",
    "#f5e4ff",
    "#492363",
    "#9651a2",
    "Stars",
    "Tara",
    "Join us for cake and wishes",
  ],
]
for (const [category, name, color, ink, foil, frame, person, greeting] of occasions) {
  const id = category.toLowerCase().replaceAll(" ", "-")
  const layers = [
    line("Title", category.toUpperCase().split("").join(" "), 199, 23, ink, fonts[2], 300, 380),
    line("Honouree", person, 320, 78, ink, fonts[1], 300, 408),
    line("Invitation", greeting, 411, 27, ink, fonts[0], 300, 422),
    date(512),
    time(558),
    venue(610),
  ].map((l) => ({ ...l, color: ink }))
  designs.push({
    id,
    name,
    category,
    premium: false,
    active: true,
    page: { color, foil, frame, background: "", layers },
  })
}
export const builtins = designs
