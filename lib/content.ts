export const MAIL = "hello@kelvor.co.in";
export const LINKS = {
  linkedin: "https://www.linkedin.com/company/kelvor-tech/",
  x: "https://x.com/KelvorTech",
};

/** Links in the menu and the footer. */
export const NAV = [
  ["Work", "/#work"],
  ["Services", "/#services"],
  ["Process", "/#process"],
  ["Team", "/#team"],
  ["Start a project", "/#contact"],
] as const;

export type Shot = { src: string; w: number; h: number; alt: string; caption: string };
export type Project = {
  slug: string;
  name: string;
  line: string;
  text: string;
  scope: string;
  year: string;
  intro: string;
  points: [string, string][];
  /** The project’s colours on the home page and the all-projects page. */
  look: { ground: string; ink: string; accent: string };
  /** What to do in the working demo on the project page, if it has one (see components/demos). */
  demo?: string;
  shots: Shot[];
  video?: { src: string; poster: string; caption: string };
};

/**
 * To add a project, add one entry: the home page, project page and all-projects page follow.
 * The home page shows the first six in this order, so put the strongest first.
 * Written from what the product screens show. Add real results here when you have them.
 */
export const PROJECTS: Project[] = [
  {
    slug: "medio",
    name: "Medio",
    line: "Two people. One fair middle.",
    look: { ground: "#f2bd3b", ink: "#17110a", accent: "#17110a" },
    demo: "Drag either person and Medio finds the fairest place to meet. The city here is made up.",
    text: "Type in two addresses and Medio finds cafés, restaurants and parks between them, then shows each person how to get there.",
    scope: "Product design and development",
    year: "2026",
    intro: "Deciding where to meet usually means one person travels and the other one doesn’t. Medio takes both addresses, looks at the map between them and suggests places that suit you both.",
    points: [
      ["Places, not a pin", "Results come grouped as cafés, restaurants, parks and quick bites, so the middle is somewhere you’d want to go."],
      ["A route for each person", "Both journeys are shown step by step, walking and train included, with time and changes side by side."],
      ["One tap to agree", "Lock the place, then send it by WhatsApp, Telegram, email, link or QR code."],
    ],
    shots: [
      { src: "/work/medio-2.webp", w: 476, h: 936, alt: "Medio’s first screen with two Mumbai addresses filled in and a search running", caption: "Two addresses in, one search." },
      { src: "/work/medio-3.webp", w: 490, h: 935, alt: "Map of Mumbai with a route between two points and twelve suggested meeting places", caption: "Twelve places near the middle of Mumbai." },
      { src: "/work/medio-4.webp", w: 487, h: 932, alt: "Step-by-step journeys for User A and User B, by foot and local train", caption: "Each person’s journey, change by change." },
      { src: "/work/medio-5.webp", w: 497, h: 932, alt: "Confirmation that the location is locked, with ways to share it", caption: "Locked in and ready to send." },
    ],
  },
  {
    slug: "cafemitra",
    name: "CafeMitra",
    line: "One café. Both sides of the counter.",
    look: { ground: "#56301a", ink: "#fff1e0", accent: "#f0b675" },
    demo: "Order on the phone, then run the order from the counter.",
    text: "Guests order from the table on their phone. The order lands on the café’s own screen, next to its tables, stock, staff and sales.",
    scope: "Product design and full-stack development",
    year: "2026",
    intro: "CafeMitra is two products that share one kitchen. Guests get a menu, a cart and an order they can follow. The café gets a workspace that runs the whole day.",
    points: [
      ["For the guest", "Browse the menu, order from the table and watch the order move from pending to preparing to ready."],
      ["For the counter", "Every table’s open orders in one place, with bills to merge, print and close."],
      ["For the owner", "Sales, orders and best sellers for the week, alongside inventory, staff, feedback and payments."],
    ],
    shots: [
      { src: "/work/cafe-1.webp", w: 387, h: 836, alt: "CafeMitra’s guest menu for table 1, with breads and rice dishes to add", caption: "The menu, opened at table 1." },
      { src: "/work/cafe-2.webp", w: 405, h: 856, alt: "Cart with four items and a total of 420 rupees", caption: "Four items, one checkout." },
      { src: "/work/cafe-4.webp", w: 395, h: 846, alt: "Order tracking screen showing pending, preparing and ready steps", caption: "The guest can see where the order is." },
      { src: "/work/cafe-5.webp", w: 1600, h: 900, alt: "Café dashboard with daily sales, orders, weekly chart and a new order alert from table 1", caption: "The same order arriving at the counter." },
      { src: "/work/cafe-6.webp", w: 1600, h: 790, alt: "Point of sale screen listing open orders for table 1", caption: "Open tables, with bills to merge or close." },
      { src: "/work/cafe-7.webp", w: 1600, h: 784, alt: "Business analytics screen with sales, revenue and profit margin", caption: "What the day adds up to." },
    ],
  },
  {
    slug: "boost-ai",
    name: "Boost AI",
    line: "An answer goes out. Feedback comes back.",
    look: { ground: "#a9d8ae", ink: "#0f2b1b", accent: "#0f2b1b" },
    demo: "Answer a question and your answer gets thrown, so you can see what it means.",
    text: "An AI tutor for school and university students, with study plans, practice and progress in one place.",
    scope: "Product design, AI and web development",
    year: "2026",
    intro: "Boost AI gives every student a tutor that remembers how they are doing. It plans the week, sets the practice and uses each answer to decide what comes next.",
    points: [
      ["A plan for the week", "The study planner turns a syllabus and an exam date into daily goals."],
      ["Practice that talks back", "Students answer, the tutor explains, and the next question follows from the last."],
      ["School and university", "Homework and chapter revision for one, assignments and semester planning for the other."],
    ],
    shots: [
      { src: "/work/boost-1.webp", w: 1600, h: 789, alt: "Boost AI’s home page with the headline Your Personal AI Tutor", caption: "The front door for students." },
      { src: "/work/boost-2.webp", w: 1244, h: 700, alt: "Boost AI’s tutor chat explaining Newton’s third law", caption: "A question asked, and the follow-up." },
      { src: "/work/boost-3.webp", w: 1244, h: 700, alt: "Boost AI’s study planner with today’s tasks and times", caption: "Today’s study plan, two of four done." },
      { src: "/work/boost-4.webp", w: 1244, h: 700, alt: "Boost AI’s feature page with the tutor, the planner and school and university support", caption: "What students get, in three parts." },
    ],
    video: { src: "/work/boost.mp4", poster: "/work/boost-t1.webp", caption: "A walk through the Boost AI site." },
  },
];

/**
 * What each pocket of the hero board stands for, clockwise from the far left corner.
 * With a `slug` it leads to that project in the work section, without one to the contact form.
 */
export const POCKETS: { label: string; color: string; slug?: string }[] = [
  { label: "AI tools", color: "#a9d8ae", slug: "boost-ai" },
  { label: "Mobile products", color: "#f2bd3b", slug: "medio" },
  { label: "Your idea", color: "#ce1c44" },
  { label: "Web apps", color: "#c2693a", slug: "cafemitra" },
];

/** Name, what it means, and where on this site to see it. */
export const SERVICES: [string, string, string][] = [
  ["Product strategy and design", "Work out what to make, then make it clear and easy to use.", "Medio, CafeMitra, Boost AI"],
  ["Full-stack engineering", "The app, the database and everything between them.", "CafeMitra"],
  ["AI automation and integrations", "Give the repetitive work to software and connect the tools you already use.", "Boost AI"],
  ["MVP build and launch", "From first idea to a working product you can put in people’s hands.", "Medio"],
  ["Web and creative development", "Fast websites with movement and detail.", "the page you’re on"],
];

export const STEPS: [string, string, string][] = [
  ["Discover", "Read the board.", "Who it’s for, what they need and what’s in the way."],
  ["Define", "Pick the line.", "The one thing to build first, and what to leave out."],
  ["Design", "Set the angle.", "Screens and flows, settled before the code is."],
  ["Build", "Strike.", "Production code, from front end to back end."],
  ["Launch", "Pocket it.", "Ship it, watch it in use and keep refining."],
];

/** `crop` is the round part of the photo that shows: its centre, then its width, all as shares of the photo. */
export type Founder = { name: string; img: string; size: [number, number]; crop: [x: number, y: number, size: number]; github: string; linkedin: string };
export const FOUNDERS: Founder[] = [
  { name: "Ayush Jain", img: "/team/ayush.webp", size: [740, 925], crop: [0.5, 0.4, 1], github: "https://github.com/Ayushdotpy", linkedin: "https://www.linkedin.com/in/ayush-jain-36a9411b7/" },
  { name: "Achal Dubey", img: "/team/achal.webp", size: [600, 750], crop: [0.46, 0.31, 0.76], github: "https://github.com/achaldubey099-crypto", linkedin: "https://www.linkedin.com/in/achal-dubey-660352378/" },
  { name: "Chinmay Sabharwal", img: "/team/chinmay.webp", size: [480, 600], crop: [0.36, 0.29, 0.7], github: "https://github.com/Chinmaystar", linkedin: "https://www.linkedin.com/in/chinmay-sabharwal-b29980313/" },
  { name: "Samarth Gupta", img: "/team/samarth.webp", size: [630, 780], crop: [0.38, 0.32, 0.72], github: "https://github.com/doubtoclock", linkedin: "https://www.linkedin.com/in/samarth-gupta-vnit/" },
];
