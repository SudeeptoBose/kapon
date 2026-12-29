"use client";
import { create } from "zustand";
import type { Column, Ground, Plan, Quake, Quality, Room, RoomKind, Soil } from "./building";
import type { Band } from "./risk";
import type { View } from "./store";

export type Lang = "en" | "bn";

/** Bangla digits when the page is in Bangla. */
export const bn = (v: number | string) => String(v).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[+d]);

const en = {
  num: (v: number | string) => String(v),
  switchTo: "বাংলা", switchLabel: "বাংলায় দেখুন",
  title: "See how a Dhaka building breaks, and where it is safer to be",
  loading: "Building the model…",
  noModel: "This device cannot show the 3D model. The room comparison and advice below still work.",
  modelLabel: "3D model of an apartment building",
  views: { shake: "Building", strain: "Weak points", rooms: "Rooms" } as Record<View, string>,
  viewLabel: "View", zoomIn: "Zoom in", zoomOut: "Zoom out",
  strainKey: ["Sound", "Strained", "Giving way"], roomKey: ["Lower risk", "Medium", "Higher"],
  settings: "Building and earthquake settings",
  shaking: "Shaking",
  levels: [
    ["Moderate", "Felt by everyone. Things rattle and fall."],
    ["Strong", "The strongest level reported in Bangladesh on 21 November 2025."],
    ["Very strong", "Weak buildings start to fail."],
    ["Severe", "Heavy damage where columns are poor."],
    ["Extreme", "Even good buildings are badly damaged."],
  ],
  intensity: ["intensity V", "intensity VI", "intensity VII", "intensity VIII", "intensity upper VIII"],
  pga: (g: number) => `${g} g`,
  quakeType: "Type of earthquake", quake: { near: "Close by", fault: "City fault", far: "Far, huge" } as Record<Quake, string>,
  groundFloor: "Ground floor", ground: { parking: "Open parking", shops: "Shops", walled: "Flats" } as Record<Ground, string>,
  construction: "Construction", quality: { weak: "Weak", typical: "Typical", strong: "Strong" } as Record<Quality, string>,
  land: "Land", soil: { firm: "Firm", filled: "Filled-in" } as Record<Soil, string>,
  storeys: "Storeys",
  odds: (n: number) => `Collapses in ${n} test quakes`,
  start: "Start the quake", pause: "Pause", resume: "Continue", again: "Run it again",
  rebuild: "Rebuild", slow: "Slow motion", other: "Different quake",
  clock: (t: string, sway: number) => `${t} s${sway > 1 ? `, sway drawn ${sway}× larger` : ""}`,
  timeLabel: "Time in the earthquake", seconds: (t: number) => `${t} seconds`,
  still: "Standing still. Press Start the quake.",
  gaveWay: (level: number, t: string) => `Level ${level} gave way ${t} seconds in, so ${level === 1 ? "the whole building dropped" : "the floors above dropped"}.`,
  standingDamaged: "Still standing, but damaged. Nobody should go back in until an engineer has checked it.",
  standingFine: "Still standing with little damage.",
  swaying: "Swaying. Drop, cover and hold on.",
  columnGoing: (level: number, c: Column) => `A column is giving way on level ${level}: ${c.place}.`,
  railing: "The roof railing is falling to the street.",
  wallsGoing: (level: number) => `Brick walls are falling on level ${level}.`,

  tank: "The water tanks are coming off the roof.",
  head: "The stair room on the roof is breaking up.",
  wallsThrown: (level: number) => `The shaking is throwing down brick walls on level ${level}.`,

  whyTitle: "The top shakes most. Why does the bottom break first?",
  whyLead: "Higher floors are whipped back and forth harder, so railings, tanks and loose walls come down there. But the columns at the bottom must push back for every floor above them, so the building itself usually gives way low down.",
  whyShake: "Hardest shaking of each floor", whyLoad: "Sideways push on its columns and walls", roof: "Roof",
  tonnes: (v: number) => `${v} tonnes`,
  whyRoofMore: (r: string) => `In the quake you set, the roof shakes ${r} times as hard as the ground.`,
  whyRoofLess: "In the quake you set, the lowest floor gives in so early that it stops passing the full shaking up, which spares the roof.",
  whyThenFalls: "Then that floor fails, and the roof comes down with everything else.",
  quakeLong: {
    near: ["Close by, moderate", "Like 21 November 2025. A few seconds of rapid shaking. It cracks walls and throws down railings, but is often over before the columns fail."],
    fault: ["Magnitude 7 on a fault near the city", "Longer, with one big push that can shove the ground floor past its limit."],
    far: ["Magnitude 8 or more, far away", "Slow swaying that lasts. It wears columns down swing after swing and suits taller buildings, so at the same strength more of them fall."],
  } as Record<Quake, [string, string]>,

  roomsTitle: "Compare the rooms on your level",
  roomsLead: "Pick a level. Colours compare the rooms for the building and shaking you set above. A white ring marks the spot in each room furthest from outside walls and falling brick. Upper levels are crushed less often, but that is no reason to climb while it shakes.",
  level: (n: number, top: boolean) => `Level ${n}${top ? ", top" : ""}`, levelLabel: "Level",
  groundUse: { parking: "Parking", shops: "Shops", walled: "Ground flats" } as Record<Ground, string>,
  crushed: (n: string, of: number, use: string) => `${use ? `${use}, ` : ""}crushed in ${n} of ${of}`,
  bestTitle: (room: string, level: number) => `${room} compares best on level ${level}`,
  noneTitle: "No room on this level is a good place in this quake",
  noneBody: (room: string) => `The building itself is the danger here. ${room} still ranks first, but strengthening the ground floor would help far more than changing rooms.`,
  onlyIf: "Only move there if it is a few steps away. If not, drop where you are.",
  running: (n: number) => `Running ${n} test quakes…`,
  band: { lower: "lower risk", medium: "medium risk", higher: "higher risk" } as Record<Band, string>,
  planLabel: "Floor plan with each room coloured by risk", road: "Road side",
  kinds: { bed: "Bedroom", living: "Living room", dining: "Dining", kitchen: "Kitchen", bath: "Bathroom", store: "Store", stairs: "Stairs and lift", other: "Other room" } as Record<RoomKind, string>,
  short: { bed: "Bedroom", living: "Living", dining: "Dining", kitchen: "Kitchen", bath: "Bath", store: "Store", stairs: "Stairs", other: "Room" } as Record<RoomKind, string>,
  note: (kind: RoomKind, outside: number, balcony: boolean) => {
    const walls = outside === 0 ? "No outside walls." : outside === 1 ? "One outside wall with a window." : `${outside === 2 ? "Two" : outside === 3 ? "Three" : "Four"} outside walls with windows.`;
    if (kind === "bed") return `${walls} Wardrobes can topple.`;
    if (kind === "living") return balcony ? "Large glass doors to the balcony on the road side." : `${walls} Watch for a heavy TV and shelves.`;
    if (kind === "dining") return outside === 0 ? "Away from outside walls, and it has a table to get under." : `${walls} It has a table to get under.`;
    if (kind === "bath") return "Small, with brick on all sides, tiles and a mirror.";
    if (kind === "store") return "Loaded shelves can empty onto you.";
    if (kind === "kitchen") return "Gas, hot oil and loaded shelves.";
    if (kind === "stairs") return "Falls and crushes on stairs hurt many people in November 2025. Never use the lift.";
    return walls;
  },

  escapeTitle: "Downstairs, roof, or stay where you are?",
  escapeLead: "The shaking ends long before most people could get out. Staying low under something sturdy takes about two seconds.",
  from: "Starting level", pace: "Walking pace",
  paces: { drill: "Average adult in a fire drill", older: "Older adult, slower" },
  drop: "Drop, cover, hold on", about: (n: number) => `about ${n} s`, secs: (n: number) => `${n} s`,
  shakeRow: ["The shaking", "The length reported for 21 November 2025. Bigger quakes last longer."],
  downRow: "Down to the street",
  downNote: (passed: number) => `When the shaking stops you would ${passed < 1 ? "still be on your first flight of stairs" : `be only ${passed} ${passed === 1 ? "level" : "levels"} down, on the stairs`}, and the way out is through the ground floor.`,
  upRow: ["Up to the roof", "You are on the stairs during the shaking, then beside railings and water tanks. A falling railing killed three people in Old Dhaka that day."],

  planTitle: "A plan for your household",
  steps: [
    ["Before", [
      "Agree one spot per room with everyone at home, and one open place to meet outside.",
      "Fix wardrobes, shelves and the gas cylinder to the wall. Move beds away from windows.",
      "Keep shoes, a torch and medicines by the bed.",
      "Ask a structural engineer to look at the ground-floor columns, above all if the building has open parking or added floors.",
    ]],
    ["While it shakes", [
      "Drop to your knees, get under a sturdy table and hold on. No table: crouch low, away from windows, and cover your head and neck.",
      "In bed, stay there and put a pillow over your head.",
      "Upstairs: stay off the stairs, the balcony, the roof and the lift.",
      "On the ground floor: go out only if open ground is a few steps away and nothing can fall on you. Do not shelter among the columns of an open parking floor.",
    ]],
    ["When it stops", [
      "Put on shoes. Turn off the gas if you can reach it.",
      "Check the stairs, then walk down together. Do not run and do not use the lift.",
      "Go to open ground, clear of walls, railings and wires. Expect aftershocks.",
      "If the stairs are blocked, stay put and make noise. In Bangladesh call 999, or 102 for the Fire Service.",
    ]],
  ] as [string, string[]][],

  methodTitle: "What this can and cannot tell you",
  method: [
    ["This is a made-up building, not yours.", "It is based on a published study of a six-storey building on the edge of Dhaka. The rooms, column sizes and wall layout are typical guesses."],
    ["A calculation decides what breaks.", "It works like the step-by-step shaking analysis engineers use: every column and brick wall is a spring that cracks, weakens and lets go, and each floor can also throw down its own walls. Engineers would use measured sizes, tested concrete and recorded quakes. We use typical values and made-up shaking. We tuned it so that few buildings fall at the intensity reported in November 2025, because few did."],
    ["The falling pieces are an illustration.", "Once a level gives way, a simple energy estimate decides how many more are crushed and a physics engine drops the rest. Neither is a prediction."],
    ["Room colours are a comparison, not a chance of survival.", "They mix the test results with our own judgement about glass, gas, shelves and stairs. No room is guaranteed safe."],
    ["No structural engineer has reviewed this yet.", "Do not use it to decide whether a real building is safe. Cracked columns, exposed steel or a leaning building need an engineer now."],
  ],
  ownLead: ["This is a sketch of your building, not a survey of it.", "It uses the measurements you gave. Anything you did not know, such as column size, steel or concrete strength, is a guess, and so are windows and doors. A real building can be much weaker or stronger than its sketch."],
  madeBy: "Made by",
  sources: "Sources",
  sourceNames: [
    "Six-storey Dhaka building study: floor area, 14 columns, height and steel",
    "Low-strength brick-chip concrete in Dhaka, 16th World Conference on Earthquake Engineering",
    "How far brick-filled concrete frames lean before each stage of damage, NZSEE Bulletin",
    "Measured shaking of roofs compared with the ground in California buildings",
    "Where brick walls fall out in 4, 6 and 8-storey frames, Bulletin of Earthquake Engineering",
    "Collapsed buildings in Türkiye, 2023: most had a weak storey, MDPI Buildings",
    "Whether a falling floor crushes the next: energy balance",
    "How slowly deep ground sways in Dhaka, IISEE",
    "Deaths and injuries on 21 November 2025, Prothom Alo",
    "Length and strongest intensity of that quake, Wikipedia",
    "Walking speed on stairs in fire drills, NIST",
    "Evacuation speeds of older adults, NIST",
    "Staying safe during an earthquake, CDC",
    "Earthquake messages for households, Red Cross and Red Crescent",
  ],
};

export type Text = typeof en;

const PLACE_BN: Record<string, string> = {
  front: "সামনের সারি", back: "পেছনের সারি", middle: "মাঝের সারি", stair: "সিঁড়ির পাশে",
  left: "বাঁ দিক", right: "ডান দিক", "centre-left": "মাঝখানের বাঁয়ে", "centre-right": "মাঝখানের ডানে",
};

const bangla: Text = {
  num: bn,
  switchTo: "English", switchLabel: "View in English",
  title: "ভূমিকম্পে ঢাকার বাড়ি কীভাবে ভাঙে, আর কোথায় থাকা তুলনামূলক নিরাপদ",
  loading: "মডেল তৈরি হচ্ছে…",
  noModel: "এই ডিভাইসে থ্রিডি মডেল দেখানো যাচ্ছে না। নিচের ঘরের তুলনা ও পরামর্শ দেখা যাবে।",
  modelLabel: "একটি আবাসিক ভবনের থ্রিডি মডেল",
  views: { shake: "ভবন", strain: "দুর্বল জায়গা", rooms: "ঘর" },
  viewLabel: "দৃশ্য", zoomIn: "কাছে আনুন", zoomOut: "দূরে নিন",
  strainKey: ["ঠিক আছে", "চাপে আছে", "ভেঙে যাচ্ছে"], roomKey: ["কম ঝুঁকি", "মাঝারি", "বেশি"],
  settings: "ভবন ও ভূমিকম্পের সেটিংস",
  shaking: "কাঁপুনি",
  levels: [
    ["মাঝারি", "সবাই টের পায়। জিনিসপত্র নড়ে ও পড়ে যায়।"],
    ["জোরালো", "২১ নভেম্বর ২০২৫-এ বাংলাদেশে পাওয়া সর্বোচ্চ মাত্রা।"],
    ["খুব জোরালো", "দুর্বল ভবন ভাঙতে শুরু করে।"],
    ["তীব্র", "কলাম দুর্বল হলে বড় ক্ষতি হয়।"],
    ["চরম", "ভালো ভবনেরও বড় ক্ষতি হয়।"],
  ],
  intensity: ["তীব্রতা ৫", "তীব্রতা ৬", "তীব্রতা ৭", "তীব্রতা ৮", "তীব্রতা ৮-এর ওপরের দিক"],
  pga: (g) => `${bn(g)} g`,
  quakeType: "কোন ধরনের ভূমিকম্প", quake: { near: "কাছের", fault: "শহরের ফল্ট", far: "দূরের বিশাল" },
  groundFloor: "নিচতলা", ground: { parking: "খোলা পার্কিং", shops: "দোকান", walled: "ফ্ল্যাট" },
  construction: "নির্মাণের মান", quality: { weak: "দুর্বল", typical: "সাধারণ", strong: "মজবুত" },
  land: "জমি", soil: { firm: "শক্ত মাটি", filled: "ভরাট জমি" },
  storeys: "কত তলা",
  odds: (n) => `${bn(n)}টি পরীক্ষামূলক ভূমিকম্পে ধস`,
  start: "ভূমিকম্প শুরু করুন", pause: "থামান", resume: "চালিয়ে যান", again: "আবার চালান",
  rebuild: "আগের অবস্থায়", slow: "ধীরগতি", other: "অন্য ভূমিকম্প",
  clock: (t, sway) => `${bn(t)} সেকেন্ড${sway > 1 ? `, দুলুনি ${bn(sway)} গুণ বড় করে দেখানো` : ""}`,
  timeLabel: "ভূমিকম্পের সময়", seconds: (t) => `${bn(t)} সেকেন্ড`,
  still: "ভবন স্থির আছে। ‘ভূমিকম্প শুরু করুন’ চাপুন।",
  gaveWay: (level, t) => `${bn(t)} সেকেন্ডের মাথায় ${level === 1 ? "নিচতলা ভেঙে পুরো ভবন" : `${bn(level)} তলা ভেঙে ওপরের তলাগুলো`} ধসে পড়েছে।`,
  standingDamaged: "ভবন দাঁড়িয়ে আছে, তবে ক্ষতি হয়েছে। প্রকৌশলী পরীক্ষা করার আগে কেউ ভেতরে ফিরবেন না।",
  standingFine: "ভবন দাঁড়িয়ে আছে, ক্ষতি সামান্য।",
  swaying: "ভবন দুলছে। নিচু হোন, আড়াল নিন, ধরে থাকুন।",
  columnGoing: (level, c) => {
    const i = c.place.indexOf(" ");
    return `${level === 1 ? "নিচতলার" : `${bn(level)} তলার`} একটি কলাম ভেঙে যাচ্ছে: ${PLACE_BN[c.place.slice(0, i)]}, ${PLACE_BN[c.place.slice(i + 1)]}।`;
  },
  railing: "ছাদের রেলিং রাস্তায় ভেঙে পড়ছে।",
  wallsGoing: (level) => `${level === 1 ? "নিচতলার" : `${bn(level)} তলার`} ইটের দেয়াল ভেঙে পড়ছে।`,

  tank: "ছাদের পানির ট্যাংক পড়ে যাচ্ছে।",
  head: "ছাদের সিঁড়িঘর ভেঙে পড়ছে।",
  wallsThrown: (level) => `ঝাঁকুনিতে ${level === 1 ? "নিচতলার" : `${bn(level)} তলার`} ইটের দেয়াল ছিটকে পড়ছে।`,

  whyTitle: "ওপরের তলা বেশি কাঁপে, তবু নিচতলা আগে ভাঙে কেন?",
  whyLead: "ওপরের তলাগুলো বেশি জোরে দোলে, তাই রেলিং, পানির ট্যাংক ও আলগা দেয়াল সেখানেই বেশি পড়ে। কিন্তু নিচের কলামগুলোকে ওপরের সব তলার ধাক্কা সামলাতে হয়, তাই ভবন সাধারণত নিচের দিকেই ভাঙে।",
  whyShake: "প্রতিটি তলার সবচেয়ে জোরালো ঝাঁকুনি", whyLoad: "কলাম ও দেয়ালে পাশের দিকের ধাক্কা", roof: "ছাদ",
  tonnes: (v) => `${bn(v)} টন`,
  whyRoofMore: (r) => `আপনার বেছে নেওয়া ভূমিকম্পে ছাদ মাটির চেয়ে ${bn(r)} গুণ জোরে কাঁপে।`,
  whyRoofLess: "আপনার বেছে নেওয়া ভূমিকম্পে নিচের তলা এত আগে দুর্বল হয়ে যায় যে পুরো ঝাঁকুনি আর ওপরে পৌঁছায় না, তাই ছাদ কম কাঁপে।",
  whyThenFalls: "এরপর সেই তলা ভেঙে পড়ে, আর ছাদ সবকিছুর সঙ্গে নিচে নেমে আসে।",
  quakeLong: {
    near: ["কাছের মাঝারি ভূমিকম্প", "২১ নভেম্বর ২০২৫-এর মতো। কয়েক সেকেন্ডের দ্রুত ঝাঁকুনি। দেয়াল ফাটে, রেলিং পড়ে, তবে কলাম ভাঙার আগেই প্রায়ই থেমে যায়।"],
    fault: ["শহরের কাছের ফল্টে ৭ মাত্রা", "বেশি সময় ধরে চলে, সঙ্গে একটি বড় ধাক্কা, যা নিচতলাকে সহ্যসীমার বাইরে ঠেলে দিতে পারে।"],
    far: ["দূরের ৮ বা তার বেশি মাত্রা", "ধীর দুলুনি, অনেকক্ষণ ধরে চলে। প্রতিটি দোলায় কলাম দুর্বল হয়, আর উঁচু ভবন বেশি দোলে। তাই একই জোরে বেশি ভবন ধসে।"],
  },

  roomsTitle: "আপনার তলার ঘরগুলো তুলনা করুন",
  roomsLead: "একটি তলা বেছে নিন। ওপরে বেছে নেওয়া ভবন ও কাঁপুনি অনুযায়ী রং দিয়ে ঘরগুলোর তুলনা দেখানো হয়েছে। সাদা বৃত্তটি প্রতিটি ঘরের সেই জায়গা, যা বাইরের দেয়াল ও ভেঙে পড়া ইট থেকে সবচেয়ে দূরে। ওপরের তলা কম চাপা পড়ে, কিন্তু তাই বলে কাঁপুনির সময় ওপরে উঠবেন না।",
  level: (n, top) => `${n === 1 ? "নিচতলা" : `${bn(n)} তলা`}${top ? ", সবার ওপরে" : ""}`, levelLabel: "তলা",
  groundUse: { parking: "পার্কিং", shops: "দোকান", walled: "ফ্ল্যাট" },
  crushed: (n, of, use) => `${use ? `${use}, ` : ""}${bn(of)} বারে ${bn(n)} বার চাপা পড়েছে`,
  bestTitle: (room, level) => `${bn(level)} তলায় তুলনামূলক ভালো জায়গা: ${room}`,
  noneTitle: "এই ভূমিকম্পে এই তলার কোনো ঘরই ভালো জায়গা নয়",
  noneBody: (room) => `এখানে ভবনটিই আসল বিপদ। তুলনায় ${room} এগিয়ে, কিন্তু ঘর বদলানোর চেয়ে নিচতলা মজবুত করা অনেক বেশি কাজে দেবে।`,
  onlyIf: "মাত্র কয়েক পা দূরে হলেই সেখানে যান। না হলে যেখানে আছেন সেখানেই নিচু হোন।",
  running: (n) => `${bn(n)}টি পরীক্ষামূলক ভূমিকম্প চলছে…`,
  band: { lower: "কম ঝুঁকি", medium: "মাঝারি ঝুঁকি", higher: "বেশি ঝুঁকি" },
  planLabel: "ঝুঁকি অনুযায়ী রং করা ফ্ল্যাটের নকশা", road: "রাস্তার দিক",
  kinds: { bed: "শোবার ঘর", living: "বসার ঘর", dining: "খাবার ঘর", kitchen: "রান্নাঘর", bath: "বাথরুম", store: "স্টোর", stairs: "সিঁড়ি ও লিফট", other: "অন্য ঘর" },
  short: { bed: "শোবার ঘর", living: "বসার ঘর", dining: "খাবার ঘর", kitchen: "রান্নাঘর", bath: "বাথরুম", store: "স্টোর", stairs: "সিঁড়ি", other: "ঘর" },
  note: (kind, outside, balcony) => {
    const walls = outside === 0 ? "বাইরের দিকে কোনো দেয়াল নেই।" : `${["এক", "দুই", "তিন", "চার"][outside - 1]} দিকে জানালাসহ বাইরের দেয়াল।`;
    if (kind === "bed") return `${walls} আলমারি উল্টে পড়তে পারে।`;
    if (kind === "living") return balcony ? "রাস্তার দিকে বারান্দার বড় কাচের দরজা।" : `${walls} ভারী টিভি ও তাক থেকে সাবধান।`;
    if (kind === "dining") return outside === 0 ? "বাইরের দেয়াল থেকে দূরে, আর নিচে ঢোকার মতো টেবিল আছে।" : `${walls} নিচে ঢোকার মতো টেবিল আছে।`;
    if (kind === "bath") return "ছোট জায়গা, চারদিকে ইটের দেয়াল, টাইলস ও আয়না।";
    if (kind === "store") return "তাকের ভারী জিনিস গায়ে পড়তে পারে।";
    if (kind === "kitchen") return "গ্যাস, গরম তেল ও ভরা তাক।";
    if (kind === "stairs") return "২০২৫ সালের নভেম্বরে সিঁড়িতে পড়ে ও ভিড়ের চাপে অনেকে আহত হন। কখনো লিফট ব্যবহার করবেন না।";
    return walls;
  },

  escapeTitle: "নিচে নামবেন, ছাদে যাবেন, নাকি যেখানে আছেন সেখানেই থাকবেন?",
  escapeLead: "বেশির ভাগ মানুষ বের হওয়ার অনেক আগেই কাঁপুনি থেমে যায়। মজবুত কিছুর নিচে নিচু হতে লাগে প্রায় দুই সেকেন্ড।",
  from: "কোন তলা থেকে", pace: "হাঁটার গতি",
  paces: { drill: "মহড়ায় গড় প্রাপ্তবয়স্ক", older: "বয়স্ক মানুষ, ধীরে" },
  drop: "নিচু হোন, আড়াল নিন, ধরে থাকুন", about: (n) => `প্রায় ${bn(n)} সেকেন্ড`, secs: (n) => `${bn(n)} সেকেন্ড`,
  shakeRow: ["কাঁপুনি", "২১ নভেম্বর ২০২৫-এর ভূমিকম্পের জানা স্থায়িত্ব। বড় ভূমিকম্প আরও বেশি সময় থাকে।"],
  downRow: "নিচে রাস্তা পর্যন্ত",
  downNote: (passed) => `কাঁপুনি থামার সময় আপনি ${passed < 1 ? "তখনো সিঁড়ির প্রথম ধাপগুলোতেই থাকবেন" : `মাত্র ${bn(passed)} তলা নেমে সিঁড়িতেই থাকবেন`}, আর বের হওয়ার পথ নিচতলার ভেতর দিয়ে।`,
  upRow: ["ওপরে ছাদ পর্যন্ত", "কাঁপুনির সময় আপনি থাকবেন সিঁড়িতে, তারপর রেলিং ও পানির ট্যাংকের পাশে। সেদিন পুরান ঢাকায় রেলিং ভেঙে তিনজন মারা যান।"],

  planTitle: "আপনার পরিবারের প্রস্তুতি",
  steps: [
    ["আগে", [
      "বাড়ির সবাই মিলে প্রতিটি ঘরে একটি জায়গা ঠিক করুন, আর বাইরে মিলিত হওয়ার একটি খোলা জায়গা ঠিক করুন।",
      "আলমারি, তাক ও গ্যাস সিলিন্ডার দেয়ালের সঙ্গে আটকে দিন। খাট জানালা থেকে সরিয়ে রাখুন।",
      "খাটের পাশে জুতা, টর্চ ও ওষুধ রাখুন।",
      "নিচতলার কলামগুলো একজন স্ট্রাকচারাল প্রকৌশলীকে দেখান, বিশেষ করে খোলা পার্কিং থাকলে বা পরে তলা বাড়ানো হলে।",
    ]],
    ["কাঁপুনির সময়", [
      "হাঁটু গেড়ে নিচু হোন, মজবুত টেবিলের নিচে ঢুকে ধরে থাকুন। টেবিল না থাকলে জানালা থেকে দূরে নিচু হয়ে মাথা ও ঘাড় ঢাকুন।",
      "খাটে থাকলে সেখানেই থাকুন, বালিশ দিয়ে মাথা ঢাকুন।",
      "ওপরের তলায় থাকলে সিঁড়ি, বারান্দা, ছাদ ও লিফট থেকে দূরে থাকুন।",
      "নিচতলায় থাকলে কেবল তখনই বের হোন, যখন খোলা জায়গা কয়েক পা দূরে আর মাথার ওপর কিছু পড়ার ভয় নেই। খোলা পার্কিংয়ের কলামের মাঝে আশ্রয় নেবেন না।",
    ]],
    ["থামার পর", [
      "জুতা পরুন। নাগালে থাকলে গ্যাস বন্ধ করুন।",
      "আগে সিঁড়ি দেখে নিন, তারপর সবাই একসঙ্গে হেঁটে নামুন। দৌড়াবেন না, লিফট ব্যবহার করবেন না।",
      "দেয়াল, রেলিং ও তার থেকে দূরে খোলা জায়গায় যান। আবার কাঁপুনি হতে পারে।",
      "সিঁড়ি বন্ধ থাকলে সেখানেই থাকুন ও শব্দ করুন। ৯৯৯ নম্বরে, অথবা ফায়ার সার্ভিসের ১০২ নম্বরে ফোন করুন।",
    ]],
  ],

  methodTitle: "এটি কী বলতে পারে, আর কী পারে না",
  method: [
    ["এটি একটি কাল্পনিক ভবন, আপনার ভবন নয়।", "ঢাকার প্রান্তের একটি ছয়তলা ভবনের প্রকাশিত গবেষণার ভিত্তিতে তৈরি। ঘর, কলামের মাপ ও দেয়ালের বিন্যাস সাধারণ অনুমান।"],
    ["কী ভাঙবে তা ঠিক করে একটি হিসাব।", "প্রকৌশলীদের ধাপে ধাপে কাঁপুনির হিসাবের মতোই এটি চলে: প্রতিটি কলাম ও ইটের দেয়াল একটি স্প্রিং, যা ফাটে, দুর্বল হয় ও শেষে ভেঙে যায়, আর প্রতিটি তলার ঝাঁকুনিতে তার নিজের দেয়ালও পড়তে পারে। প্রকৌশলীরা আসল মাপ, পরীক্ষা করা কংক্রিট ও রেকর্ড করা ভূমিকম্প ব্যবহার করেন। এখানে সাধারণ মান ও কাল্পনিক কাঁপুনি ব্যবহার করা হয়েছে। ২০২৫ সালের নভেম্বরের মাত্রায় খুব কম ভবন ধসেছিল, তাই হিসাবটিও সেভাবে মেলানো হয়েছে।"],
    ["ভেঙে পড়ার দৃশ্যটি শুধু বোঝানোর জন্য।", "একটি তলা ভাঙার পর আরও কয়টি চাপা পড়বে তা ঠিক করে শক্তির একটি সহজ হিসাব, আর বাকি অংশ পড়ার দৃশ্য দেখায় একটি ফিজিক্স ইঞ্জিন। কোনোটিই পূর্বাভাস নয়।"],
    ["ঘরের রং শুধু তুলনা, বেঁচে যাওয়ার সম্ভাবনা নয়।", "পরীক্ষার ফলের সঙ্গে কাচ, গ্যাস, তাক ও সিঁড়ি নিয়ে আমাদের নিজস্ব বিবেচনা মেশানো হয়েছে। কোনো ঘরই নিশ্চিতভাবে নিরাপদ নয়।"],
    ["কোনো স্ট্রাকচারাল প্রকৌশলী এখনো এটি যাচাই করেননি।", "আসল কোনো ভবন নিরাপদ কি না তা ঠিক করতে এটি ব্যবহার করবেন না। কলামে ফাটল, বেরিয়ে থাকা রড বা হেলে পড়া ভবন হলে এখনই প্রকৌশলী দেখান।"],
  ],
  ownLead: ["এটি আপনার ভবনের একটি আঁকা রূপ, জরিপ নয়।", "আপনার দেওয়া মাপ ব্যবহার করা হয়েছে। যা আপনি জানেন না, যেমন কলামের মাপ, রড বা কংক্রিটের শক্তি, তা অনুমান। জানালা ও দরজাও অনুমান। আসল ভবন এর চেয়ে অনেক দুর্বল বা মজবুত হতে পারে।"],
  madeBy: "বানিয়েছেন",
  sources: "তথ্যসূত্র",
  sourceNames: [
    "ঢাকার ছয়তলা ভবনের গবেষণা: আয়তন, ১৪টি কলাম, উচ্চতা ও রড",
    "ঢাকার কম শক্তির ইটের খোয়ার কংক্রিট, ১৬তম বিশ্ব ভূমিকম্প প্রকৌশল সম্মেলন",
    "ইটের দেয়ালসহ কংক্রিট কাঠামো কতটা হেললে কতটা ক্ষতি হয়, NZSEE Bulletin",
    "ক্যালিফোর্নিয়ার ভবনে মাটির তুলনায় ছাদের মাপা কাঁপুনি",
    "৪, ৬ ও ৮ তলা ভবনে কোন তলার ইটের দেয়াল আগে পড়ে, Bulletin of Earthquake Engineering",
    "তুরস্ক ২০২৩: ধসে পড়া বেশির ভাগ ভবনে একটি দুর্বল তলা ছিল, MDPI Buildings",
    "পড়ন্ত তলা পরের তলাকে চাপা দেবে কি না: শক্তির হিসাব",
    "ঢাকার গভীর মাটি কত ধীরে দোলে, IISEE",
    "২১ নভেম্বর ২০২৫-এর হতাহত, প্রথম আলো",
    "সেই ভূমিকম্পের স্থায়িত্ব ও সর্বোচ্চ তীব্রতা, উইকিপিডিয়া",
    "মহড়ায় সিঁড়িতে হাঁটার গতি, NIST",
    "বয়স্ক মানুষের সরে যাওয়ার গতি, NIST",
    "ভূমিকম্পের সময় নিরাপদ থাকা, CDC",
    "পরিবারের জন্য ভূমিকম্পের বার্তা, রেড ক্রস ও রেড ক্রিসেন্ট",
  ],
};

export const useLang = create<{ lang: Lang; setLang: (l: Lang) => void }>((set) => ({
  lang: "en",
  setLang: (lang) => {
    set({ lang });
    document.documentElement.lang = lang;
    try {
      localStorage.setItem("kapon-lang", lang);
    } catch {}
  },
}));

export function restoreLang() {
  try {
    if (localStorage.getItem("kapon-lang") === "bn") useLang.getState().setLang("bn");
  } catch {}
}

export const useText = (): Text => (useLang((s) => s.lang) === "bn" ? bangla : en);

/** "Bedroom 2", or just "Kitchen" when there is one. */
export const roomName = (t: Text, r: Pick<Room, "kind" | "number">, short = false) => `${(short ? t.short : t.kinds)[r.kind]}${r.number ? ` ${t.num(r.number)}` : ""}`;

export function roomNote(t: Text, plan: Plan, r: Room) {
  const outside = [r.z1 < 0.01, r.x1 < 0.01, r.z2 > plan.depth - 0.01, r.x2 > plan.width - 0.01].filter(Boolean).length;
  return t.note(r.kind, outside, plan.balconies.some((b) => r.z1 < 0.01 && b.x1 > r.x1 - 0.01 && b.x2 < r.x2 + 0.01));
}
