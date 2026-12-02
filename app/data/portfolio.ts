// All of the site's content lives in this one file.
// To update your portfolio, edit the values below — you shouldn't need to
// touch the components. Anything in [square brackets] is a placeholder.

// A real screenshot of the project, saved in public/projects/
export type Screenshot = {
  src: string;
  alt: string;
  width: number;
  height: number;
};

export type Project = {
  title: string;
  summary: string; // one sentence: what it is
  role?: string; // my place on the team, when it isn't only mine
  features: string[]; // what the product does, as short bullets
  contributions?: string[]; // what I did myself, kept apart from the team's work
  technologies: string[];
  githubUrl: string;
  liveUrl?: string; // optional: leave it out if there is no live demo
  screenshots?: Screenshot[]; // optional; the first one is shown largest
  cover?: number; // optional: which screenshot leads (its place in the list, from 0)
};

export type Experience = {
  role: string;
  organization: string;
  location?: string; // optional
  startDate: string;
  endDate?: string; // optional, e.g. "Present"; leave out for a single date
  kind?: "work" | "education"; // optional; work unless it says education
  highlights: string[];
};

export type SkillGroup = {
  category: string;
  skills: string[];
};

// `scene` names the illustration an interest will get in its painted
// location (not drawn yet).
export type Interest = {
  name: string;
  description: string;
  scene: "basketball" | "badminton" | "chess" | "poker" | "fragrance";
  // Photos go in public/interests/<scene>/ and show up by themselves.
  // Optional: a caption for a photo, by its file name
  captions?: Record<string, string>;
};

export const profile = {
  name: "Richard Lan",
  headline: "cs@uwaterloo",
  emails: [
    { label: "Email", address: "hi@richardlan.com" },
    { label: "School email", address: "r6lan@uwaterloo.ca" },
  ],
  githubUrl: "https://github.com/richardlancs",
  linkedinUrl: "https://www.linkedin.com/in/richard-lan-0312072a8",
  // The PDF in public/resume/; replace the file to update it
  resumeUrl: "/resume/richard-lan-resume.pdf",
};

// Background song, played only when a visitor presses the music button.
// Put the audio file in public/audio/ with the name used in `src`.
// "Chill lofi inspired" by omfgdude, CC0 (public domain):
// https://opengameart.org/content/chill-lofi-inspired
export const backgroundMusic = {
  title: "Chill lofi inspired",
  artist: "omfgdude",
  src: "/audio/chill-lofi.mp3",
};

// The notebook in the pavilion: one entry to a page, each a heading and a
// few short points. The last page (where to find me) is built from
// `profile` in app/about/page.tsx.
export type AboutPage = {
  heading: string;
  points: string[];
  // A section the last point links on to, named by its registry title
  seeAlso?: "interests";
};

export const about: AboutPage[] = [
  {
    heading: "Who I am",
    points: [
      "Computer Science student at the University of Waterloo.",
      "Interested in software development, artificial intelligence, and building practical projects.",
    ],
  },
  {
    heading: "Building and learning",
    points: [
      "MarketLab, a stock market simulator.",
      "Scrollganizer, a Chrome extension for searching saved TikToks, with a team of 3.",
      "Next: digging into AI and machine learning.",
      "Looking for a software engineering internship or co‑op.",
    ],
  },
  {
    heading: "Away from the keyboard",
    points: ["Basketball, badminton, chess, poker and fragrance."],
    seeAlso: "interests",
  },
];

// The line beside the GitHub link on the notebook's last page
export const githubNote = "where I document what I'm learning and share what I build";

// The pencilled notes in the paper's margin, beside three stops
// (components/city2d/Decor.tsx): decoration, a few words each
export const marginNotes = {
  home: "hello!",
  projects: "my work",
  contact: "say hi!",
};

export const projects: Project[] = [
  {
    title: "MarketLab",
    summary: "A stock market simulator: a web app that runs on simulated prices, not real market data.",
    role: "Lead developer.",
    features: [
      "Market dashboard and a screener covering about 95 US stocks.",
      "Paper trading, with portfolio risk analytics.",
      "Strategy backtester with walk-forward testing.",
      "Price alerts with push notifications, monthly trading competitions, and short lessons with quizzes.",
      "Heavier analytics run in a separate Python service.",
    ],
    technologies: [
      "TypeScript",
      "Next.js",
      "React",
      "Tailwind CSS",
      "Python (FastAPI, pandas, NumPy)",
      "SQLite (Turso, Drizzle)",
      "Better Auth",
      "Vitest",
      "Playwright",
      "Vercel",
    ],
    githubUrl: "https://github.com/richardlancs/marketlab",
    liveUrl: "https://marketlab.richardlan.com",
    // Captured from the live demo
    screenshots: [
      {
        src: "/projects/marketlab/dashboard.png",
        alt: "MarketLab dashboard with market index cards and an Apple stock chart",
        width: 1440,
        height: 900,
      },
      {
        src: "/projects/marketlab/backtest.png",
        alt: "MarketLab backtester comparing a moving-average crossover strategy with buy and hold on AAPL",
        width: 1440,
        height: 900,
      },
      {
        src: "/projects/marketlab/screener.png",
        alt: "MarketLab stock screener with preset filters and a table of stocks",
        width: 1440,
        height: 900,
      },
    ],
  },
  {
    title: "Empyrean",
    summary: "Camera glasses that tell a blind or low-vision wearer what they're pointing at, down to the brand when the label is readable.",
    role: "Led a team of 4 at HackUMass XIV (November 2026). I owned Grok naming and the data layer.",
    features: [
      "A webcam on a pair of glasses watches the wearer's hands: YOLO tracks objects, MediaPipe finds the fingers.",
      "Point at something and a Bluetooth speaker says its name; Grok vision reads the label for the brand.",
      "Hazard warnings always interrupt whatever is being said.",
      "Every touch is saved, so the wearer can ask where they last touched their keys.",
      "A web dashboard shows the camera feed, what's in view, and recent touches and warnings.",
    ],
    contributions: [
      "Built the naming service: a rate-limited worker that sends crops to Grok vision, largest first, off the camera loop.",
      "Built the history store on Tiger Data (Postgres): writes never block, and an outage costs one warning, not a stall.",
      "Proposed the shared message contracts all 4 modules use, with tests that check them against the spec.",
      "Switched announcements from touching to pointing: a ray cast along the finger from MediaPipe's hand landmarks.",
      "Added offline Piper voices in 5 languages: English, Mandarin, Spanish, French and Hindi.",
      "Rebuilt the dashboard as a layered app, and built the landing and How It Works pages around three.js models of the kit.",
    ],
    technologies: [
      "Python",
      "FastAPI",
      "OpenCV",
      "YOLO11",
      "MediaPipe",
      "Grok vision API",
      "Tiger Data (PostgreSQL)",
      "Piper TTS",
      "JavaScript",
      "three.js",
      "pytest",
    ],
    githubUrl: "https://github.com/richardlancs/Empyrean",
    // Captured from a local run with the scripted fake camera
    screenshots: [
      {
        src: "/projects/empyrean/landing.jpg",
        alt: "The Empyrean landing page: the name over a 3D model of black glasses with a small camera on the bridge, and an Open Empyrean button",
        width: 1440,
        height: 900,
      },
      {
        src: "/projects/empyrean/dashboard.jpg",
        alt: "The Empyrean dashboard during a scripted test: a vehicle warning, a question box, the detector, language and voice pickers, and the camera feed with Heinz ketchup labelled",
        width: 1440,
        height: 900,
      },
      {
        src: "/projects/empyrean/how-it-works.jpg",
        alt: "The How It Works page: a 3D model of the kit, with the glasses' camera looking at a ketchup bottle and a backpack holding the laptop and speaker",
        width: 1440,
        height: 900,
      },
    ],
  },
  {
    title: "Scrollganizer",
    summary: "A Chrome side-panel extension that makes saved TikTok videos and photo posts searchable.",
    role: "Lead developer on a team of 3.",
    features: [
      "Builds a library of saved videos and photo posts, right in the browser.",
      "Search by caption, creator, hashtag, or collection instead of scrolling through Favorites.",
      "The library stays on the user's device, and can be exported or imported as JSON.",
    ],
    technologies: [
      "TypeScript",
      "Preact",
      "SQLite (WebAssembly)",
      "WXT",
      "Chrome Extensions (Manifest V3)",
      "Vitest",
      "Playwright",
    ],
    githubUrl: "https://github.com/richardlancs/Scrollganize",
    // From the project repository's docs/screenshots (sample data)
    screenshots: [
      {
        src: "/projects/scrollganizer/panel-results-light.png",
        alt: "Scrollganizer side panel searching saved videos for the category “travel”, with 18 results",
        width: 420,
        height: 900,
      },
      {
        src: "/projects/scrollganizer/panel-grid-light.png",
        alt: "Scrollganizer result cards with the matching words highlighted",
        width: 420,
        height: 900,
      },
      {
        src: "/projects/scrollganizer/panel-results-dark.png",
        alt: "Scrollganizer side panel in the dark theme",
        width: 420,
        height: 900,
      },
    ],
  },
  {
    title: "Codebase Puzzles",
    summary: "A LeetCode-style site where every puzzle is set inside a real open-source repository.",
    role: "Lead developer, building it with one other developer.",
    features: [
      "100 puzzles across 15 TypeScript and Python repositories, including FastAPI, Flask, Zod and Hono, each pinned to a commit.",
      "Read the code in a browser IDE and answer by clicking on symbols, files or lines.",
      "The server grades every answer by exact ID.",
      "A Python pipeline indexes each repository with SCIP, building the code index the puzzles and the grader rely on.",
    ],
    contributions: [
      "Added browsing by difficulty and topic.",
      "Wrote 15 of the puzzles, and the difficulty rules.",
      "Fixed grading, rate-limiting and macOS setup issues.",
    ],
    technologies: [
      "TypeScript",
      "Next.js",
      "React",
      "Monaco Editor",
      "PostgreSQL",
      "Python (SCIP code indexing)",
      "Zod",
      "Vitest",
      "Playwright",
    ],
    githubUrl: "https://github.com/anshiwang8/codespaceleetcode",
    // Captured from a local run; the site isn't deployed yet
    screenshots: [
      {
        src: "/projects/codebase-puzzles/puzzle.png",
        alt: "A Codebase Puzzles trace puzzle in Hono: the prompt, a file tree and outline, the code viewer, and the answer tray with Hono.request added",
        width: 1440,
        height: 900,
      },
      {
        src: "/projects/codebase-puzzles/list.png",
        alt: "The Codebase Puzzles list: 100 puzzles split by difficulty, with filters for type, topic and repo",
        width: 1440,
        height: 900,
      },
    ],
  },
  {
    title: "GaragePoker",
    summary: "A free real-time poker web app for private home games: share a link and friends join, with no accounts.",
    role: "Lead developer.",
    features: [
      "8 variants, from Hold'em and Omaha to Short Deck, with bomb pots, double board and run it twice.",
      "A pure TypeScript engine, tested on every 5-card hand and 100,000 random ones.",
      "One Cloudflare Durable Object per table runs the game and sends each player only the cards they may see.",
      "A provably fair shuffle, and a ledger that works out who owes whom at the end.",
    ],
    contributions: [
      "Designed and built Tic-Tac-Toe Hold'em: a 3×3 board, played with both hole cards and one row, column or diagonal.",
      "Made the board's shape a per-variant setting, so dealing, replays and rabbit hunt all handle the grid.",
      "Fixed a bug that left the table blank on phones for viewers without a seat.",
      "Not yet released: a product audit and 6 stages of fixes from it, among them reliability, chat and hand history.",
    ],
    technologies: [
      "TypeScript",
      "Next.js",
      "React",
      "Tailwind CSS",
      "Cloudflare Workers (Durable Objects)",
      "WebSockets",
      "Zod",
      "Vitest",
      "fast-check",
    ],
    githubUrl: "https://github.com/anshiwang8/garagepoker",
    liveUrl: "https://garagepoker-flax.vercel.app",
    // From a local build that includes the unreleased improvements
    screenshots: [
      {
        src: "/projects/garagepoker/tictactoe.jpg",
        alt: "A Tic-Tac-Toe Hold'em showdown on a phone: the 3×3 board, with the winning line's cards outlined",
        width: 390,
        height: 844,
      },
      {
        src: "/projects/garagepoker/create-table.jpg",
        alt: "Creating a private GaragePoker table: quick starts, the eight games, blinds and seats",
        width: 1440,
        height: 900,
      },
      {
        src: "/projects/garagepoker/table.jpg",
        alt: "A GaragePoker table on the flop, with the chat sidebar open beside it",
        width: 1440,
        height: 900,
      },
    ],
  },
  {
    title: "Clearspeak",
    summary: "An AI pronunciation coach for English learners whose first language is Asian, in progress and not deployed yet.",
    features: [
      "The learner speaks, and it hears exactly which sounds, stresses and rhythms differ from target English.",
      "A learning engine decides what to practise next.",
      "Built for learners of Mandarin, Cantonese, Japanese, Korean, Vietnamese, Thai, Tagalog, Hindi and others.",
      "A web app that works offline, with iOS and Android shells; a Rust core scores on the phone exactly as the server does.",
      "Free speech is transcribed with Whisper.",
    ],
    technologies: ["Rust (Axum, Tokio, SQLx)", "PostgreSQL", "TypeScript", "React", "Vite", "Whisper", "Vitest", "Playwright"],
    githubUrl: "https://github.com/richardlancs/languageapp",
    liveUrl: "https://clearspeak.richardlan.com",
  },
];

export const experience: Experience[] = [
  {
    role: "Machine Learning Intern",
    organization: "FlyRank AI",
    location: "Remote",
    startDate: "Oct 2026",
    endDate: "Present",
    highlights: [
      "Working through FlyRank AI's self-paced Machine Learning track: technical assignments and practical AI/ML coursework.",
      "Building skills in machine learning workflows, reproducible Python analysis, and model evaluation.",
      "Working toward a reviewed capstone project.",
    ],
  },
  {
    role: "Autonomous Programming Lead",
    organization: "Drive Gears #20261, FIRST Tech Challenge",
    startDate: "2024",
    highlights: [
      "Developed the robot's autonomous programs in Java with Android Studio, so it could run its routines without driver input.",
      "Structured the control logic as a sequence of actions, tuning movement order and timing to coordinate the robot.",
      "Tested on the physical robot and debugged iteratively, adjusting the code to match how it actually behaved.",
    ],
  },
  {
    role: "Honours Computer Science (Co-op)",
    organization: "University of Waterloo",
    location: "Waterloo, ON",
    startDate: "2026",
    endDate: "Present",
    kind: "education",
    highlights: [
      "Expected graduation: 2031.",
      "Awards: John Platter Scholarship; University of Waterloo Merit Scholarship.",
      "Focus: data structures and algorithms, object-oriented programming, and full-stack development.",
    ],
  },
];

export const interests: Interest[] = [
  {
    name: "Basketball",
    scene: "basketball",
    description:
      "One of the ways I stay active, and an easy way to get my competitive side out.",
  },
  {
    name: "Badminton",
    scene: "badminton",
    description:
      "My other court sport. Rallies are fast, so it comes down to footwork and reading where the shuttle is going next.",
  },
  {
    name: "Chess",
    scene: "chess",
    description:
      "A slower kind of competition: planning a few moves ahead and working out what the other player is after.",
  },
  {
    name: "Poker",
    scene: "poker",
    description:
      "Poker has taught me to think in probabilities and to make calm decisions with incomplete information.",
  },
  {
    name: "Fragrance",
    scene: "fragrance",
    description: "I like to collect fragrances.",
    // Richard's own bottles, restaged in natural scenes with ChatGPT
    captions: {
      "01-imagination.jpg": "Louis Vuitton Imagination",
      "02-bleu-de-chanel.jpg": "Bleu de Chanel",
      "03-ysl-y.jpg": "YSL Y",
      "04-stronger-with-you-intensely.jpg": "Stronger With You Intensely",
      "05-the-dreamer.jpg": "Versace The Dreamer",
    },
  },
];

export const skillGroups: SkillGroup[] = [
  {
    category: "Languages",
    skills: ["Python", "Java", "C", "C++", "HTML / CSS / JavaScript"],
  },
  {
    category: "Tools",
    skills: ["Git", "GitHub", "VS Code", "Docker", "CI/CD"],
  },
  {
    category: "Current focus",
    skills: [
      "Data structures & algorithms",
      "Object-oriented programming",
      "Full-stack development",
      "AI / machine learning",
    ],
  },
];
