// Every child-facing string of the player shell in one place, so the owner and playtesters can check them together
// (D7.3 [ASSUMPTION]). Sync-chip lines are D7.1 verbatim; lines marked [PROPOSAL] are new wording for the owner to check.
// The learning panel's lines live with the shared panel (web/shared/src/learning/copy.ts) and are repeated here as
// COPY.learning, so this file still shows every word the player app says.
import { PANEL_COPY } from "@scd/shared/learning";
import { placeOf, type Place } from "../games/rocket-countdown/flight";

/** Rocket Countdown (MG5): where the rocket flew, by its fuel (games/rocket-countdown/flight.ts). */
const ROCKET_PLACES: Record<Place, string> = {
  pad: "just off the launch pad",
  clouds: "above the clouds",
  space: "into space",
  moon: "to the Moon",
  mars: "to Mars",
  jupiter: "to Jupiter",
  stars: "to the stars",
};

/** Word Lab's questions by deck mode, one and many [PROPOSAL, MG7]. */
const WORD_LAB_THINGS: Readonly<Record<string, readonly [string, string]>> = {
  spell: ["Word", "words"],
  punctuate: ["Sentence", "sentences"],
  fix: ["Question", "questions"],
};

export const COPY = {
  title: "Space Colony Defence",
  landing: {
    tagline: "Defend the moon colony from silly aliens!", // D3 J1 step 1
    imNew: "I'm new",
    signIn: "Sign in",
    grownUp: "Ask a grown-up to help you make your account.", // D3 J1 step 1
  },
  callback: {
    working: "Getting your astronaut…", // [PROPOSAL]
    failed: "That didn't work. Please try signing in again.", // [PROPOSAL]
  },
  setup: {
    heading: "Let's set up your astronaut!", // D3 J1 step 3
    nameLabel: "Your name",
    nameHint: "This is the name you'll see in the game.", // D4 P3
    nameInvalid: "Use letters, numbers, spaces or hyphens (up to 20).", // [PROPOSAL]
    pictureLabel: "Pick your picture",
    schoolYearLabel: "Your school year", // YG1
    schoolYearHint: "Your questions come from this year's lessons. Hard mode uses the year above.", // YG1
    schoolYearInvalid: "Please choose your school year.", // YG1
    done: "Done",
    saving: "Saving…",
    failed: "We couldn't save that. Please try again.", // [PROPOSAL]
  },
  // UX5 (UD6): the top bar on every screen but play.
  topBar: {
    label: "Main",
    home: "Home",
    progress: "My progress",
    settings: "Settings",
  },
  home: {
    greeting: (name: string) => `Hi, ${name}!`, // D4 P4
    continueHeading: "Continue",
    continueButton: "Continue",
    wave: (n: number) => `Wave ${n}`,
    starting: "Starting…", // [PROPOSAL]
    noWaveSet: "There is no game you can start yet.", // [PROPOSAL]
    preview: "Test level", // Gate M, LD7 [PROPOSAL]: a preview only tester accounts see
    play: "Play", // Gate M, LD23 [PROPOSAL]: a map's 50-wave adventure
    playMap: (map: string) => `Play ${map}`,
    challengesOn: (map: string) => `Challenges on ${map}`,
    planetsHeading: "Maps", // ADR-0043: maps instead of planets
    // UX6 (scope-ui-navigation §5.2): Home's sections, big adventure first, then challenges and mini games as tiles.
    adventureHeading: "The big adventure",
    challengesHeading: "Challenges",
    comingLater: "Coming later",
    ageOutOfRange: "Choose your school year to play.", // D7.3 AGE_OUT_OF_RANGE; YG1: no school year set
    bankNotReady: "Questions for this year are still being made. Please come back soon.", // D7.3 BANK_NOT_READY
    // YG1 (owner 2026-11-28): the school year, and Easy or Hard for each new game.
    schoolYear: (year: string) => `School year: ${year}`,
    schoolYearUnset: "Which school year are you in?",
    changeYear: "Change",
    chooseYearHeading: "Your school year",
    saveYear: "Save",
    cancel: "Back",
    yearFailed: "We couldn't save that. Please try again.",
    howHard: "How hard?",
    easy: "Easy",
    hard: "Hard",
    easyLine: (year: string) => `${year} questions`,
    hardLine: (year: string) => `${year} questions — a bit harder!`,
    hardTag: "Hard",
    activeElsewhere: (device: string) => `You're playing on ${device} right now.`, // D4 P4
    signOut: "Sign out",
    practice: "Practice battle (development only)",
    savedGames: "Saved games", // D4 P5
    myProgress: "My progress", // D4 P12
    settings: "Settings", // D4 P13
  },
  // WR1 (ADR-0064): Wii Remote mode, in Settings, and the remote's buttons on the battlefield's Keys card. The button
  // map is the starting one, to be settled with the owner (WD7).
  wii: {
    heading: "Wii Remote",
    switch: "Wii Remote mode",
    hint: "Play with a Wii Remote and Nunchuk on the television. Text and buttons get bigger too. Only on this computer.",
    // WR2: where the sensor bar is, so pointing at the middle of the screen puts the cursor there.
    barQuestion: "Where is the sensor bar?",
    barBelow: "Below the screen",
    barAbove: "Above the screen",
    unsupported: "The Wii Remote works in Google Chrome or Microsoft Edge on a computer.",
    connect: "Connect a Wii Remote",
    connectFailed: "That didn't connect. Check the remote is synced, then try again.",
    status: {
      waiting:
        "No remote yet. Put the DolphinBar in mode 4, press its SYNC button, then the red button inside the remote's battery cover. The first time, press Connect a Wii Remote and choose it.",
      connecting: "Connecting…",
      connected: "Wii Remote connected.",
      connectedNunchuk: "Wii Remote and Nunchuk connected.",
      asleep: "The remote is asleep. Press a button on it. If it doesn't wake, sync it to the DolphinBar again.",
      batteryLow: "Its batteries are nearly empty.",
    },
    // WR3: the sign on every screen.
    sign: {
      asleep: "The Wii Remote is asleep. Press a button on it to wake it.",
      gone: "The Wii Remote isn't connected. Press 1 and 2 on it together, or sync it to the DolphinBar again.",
      battery: "The Wii Remote's batteries are nearly empty. Put new ones in soon.",
    },
    keysHeading: "Wii Remote",
    keys: [
      ["Point", "Move the highlight to what you point at"],
      ["Stick or + pad", "Move the highlight, between pads too"],
      ["Hold Z, stick up or down", "Scroll the page"],
      ["A", "Press, place, or choose"],
      ["B", "Back, cancel, or put down"],
      ["Z", "Choose the next astronaut you can buy"],
      ["C", "Ready: start the wave"],
      ["1", "Upgrade the chosen astronaut"],
      ["2", "Send the chosen astronaut home"],
      ["+", "Speed 1x or 2x"],
      ["−", "Pause or resume"],
      ["Home", "This list"],
    ] as readonly (readonly [string, string])[],
  },
  settings: {
    // Phase 66 (D10.10 [PROPOSAL]): the combat sounds' volume and mute, kept on this computer.
    // UX7: the child's own things first.
    aboutMe: "About me",
    aboutMeHint: "Change your school year on Home.",
    soundHeading: "Sound",
    soundVolume: "Sound effects volume",
    soundOn: "Sound effects on",
    soundTry: "Try it",
    soundHint: "Only on this computer. The spoken words in activities are not changed.",
    // D4 P13 Settings and resets [PROPOSAL] copy: written for the grown-up
    heading: "Settings",
    back: "Home",
    // Gate M, LD7 [PROPOSAL]: the account's ID, which the grown-up who makes levels adds to the testers
    testerHeading: "Testing new levels",
    testerHint: "To play new levels before anyone else, give this tester code to the grown-up who makes them.",
    testerCode: "Tester code",
    resetsHeading: "Start again",
    // UX5 (UD7): the resets and the tester code are behind a 3-second press-and-hold.
    grownUps: "For grown-ups",
    grownUpsHint: "Press and hold for 3 seconds.",
    grownUpsHolding: "Keep holding…",
    grownUpsHide: "Hide the grown-ups' settings",
    changes: "What changes",
    stays: "What stays",
    typeWord: (word: string) => `Type ${word} to confirm`,
    cancel: "Keep everything",
    wait: "Wait until everything is saved to the cloud.",
    offline: "You need the internet for this.",
    done: "Done.",
    failed: "That didn't finish. Please try again.",
    offlineDevice: "A device that was offline may still add its saved progress when it reconnects.",
    pendingLost: "Some progress on this laptop hasn't saved yet and will be lost.",
    resets: [
      {
        type: "CAMPAIGN_PROGRESS",
        button: "Clear planets and badges",
        word: "badges",
        changes: "This clears your best waves and badges.",
        stays: "Your saved games stay, and you can earn badges again.",
      },
      {
        type: "LEARNING_HISTORY",
        button: "Clear learning stars",
        word: "stars",
        changes: "This clears your Maths, Phonics and Spelling stars.",
        stays: "Everything else stays.",
      },
      {
        type: "WHOLE_PROFILE",
        button: "Start my profile again",
        word: "delete",
        changes: "This deletes all your games, badges, stars, name and picture. You can't undo this.",
        stays: "Your username and password stay.",
      },
    ] as const,
  },
  runSetup: {
    // D4 P7 run setup (Phase 53); challenge names come from the wave set, "about" lines are C13's [PROPOSAL]
    heading: (planet: string) => `New game: ${planet}`,
    campaignLength: (n: number) => `${n} waves · 5 bosses`,
    waves: (n: number) => `${n} waves`,
    challenges: "Quick challenges",
    start: "Start",
    about: {
      campaign: "The whole adventure: new astronauts, bosses and meteor challenges along the way.",
      "blob-parade": "Five gentle waves with only Nova: a first taste, or a quick go.",
      "wobble-rematch": "The team is ready. Two warm-up waves, a meteor challenge, then King Wobble.",
      "bubble-trouble": "A ready-made team with Juno and Pip. Six waves of swarms and Bubble Guards.",
    } as Record<string, string>,
  },
  progress: {
    // D4 P12 My progress [PROPOSAL] copy: counts only, no percentages, grades, ages, streaks or comparisons
    heading: "My progress",
    subjects: { maths: "Maths", phonics: "Phonics", spelling: "Spelling", grammar: "Grammar" } as Record<string, string>,
    done: (n: number) => `Activities done: ${n}`,
    stars: (n: number) => `Stars: ${n}`,
    practising: (n: number) => `Still practising: ${n}`,
    nothingYet: "Nothing here yet. Play a game to start!",
    notStarted: "Not started yet.", // UX7: a subject card before its first question
    showTopics: "Show topics",
    hideTopics: "Hide topics",
    planetsHeading: "Maps", // ADR-0043: maps instead of planets
    best: (planet: string, n: number) => `${planet}: best ${n} ${n === 1 ? "wave" : "waves"} cleared`,
    badgesHeading: "Badges",
    planetHero: (planet: string) => `${planet} Hero`, // Gate M, LD9 [PROPOSAL]: another planet's campaign badge
    planetHeroRule: (planet: string) => `Clear all 50 waves on ${planet}`,
    earned: "Earned",
    notYet: "Not yet",
    back: "Home",
    failed: "We couldn't load your progress. Please check the internet and try again.",
    // MG3 [PROPOSAL]: a card per game played, and how the games feed the subject cards.
    gamesHeading: "Games",
    gamePlays: (n: number) => `Played ${n} ${n === 1 ? "time" : "times"}`,
    gamesFeedTopics: "Every question you answer in a game counts on the subject cards above too.",
  },
  games: {
    // D4 P5 Saved games [PROPOSAL] copy
    heading: "Saved games",
    offHome: "An older map", // a game on a map taken off Home (R71, 2026-12-06): it can still be finished
    playing: "Playing",
    finished: "Finished",
    noneOpen: "No games on the go.",
    noneFinished: "No finished games yet.",
    wave: (n: number) => `Wave ${n}`,
    endlessWave: (n: number) => `Wave ${n} · endless`,
    completed: "Completed!",
    cleared: (n: number) => `Cleared ${n} ${n === 1 ? "wave" : "waves"}`,
    gaveUp: (n: number) => `Gave up after wave ${n}`,
    today: "Today",
    yesterday: "Yesterday",
    cannotOpen: "This game can't be opened right now.", // D7
    more: "Show more",
    back: "Home",
    failed: "We couldn't load your games. Please check the internet and try again.",
  },
  // Stage MG, MG3 [PROPOSAL]: the games beside the maps (Home's row, the game screens). Names as in the portal.
  playGames: {
    heading: "Mini games", // UX6: was "Games"
    otherDecks: "More", // UX6: a deck whose topic names no subject we know
    names: {
      flashcards: "Mission Flashcards",
      "alien-match": "Alien Match",
      "rocket-countdown": "Rocket Countdown",
      "word-lab": "Word Lab",
      "colony-run": "Colony Run",
    } as Record<string, string>,
    blurbs: {
      flashcards: "Answer the cards. The ones you miss come back.",
      "alien-match": "Find the pairs.",
      "rocket-countdown": "Fuel the rocket before it launches.",
      "word-lab": "Build and fix words.",
      "colony-run": "Run and jump across the Moon.",
    } as Record<string, string>,
    // A play's best: questions right; Alien Match's is the pairs found (every made pair is a right answer); Rocket
    // Countdown's is how high the rocket flew (the right answers are its fuel); Word Lab's the words right.
    best: (n: number, gameId?: string) =>
      gameId === "alien-match"
        ? `Best: ${n} ${n === 1 ? "pair" : "pairs"}`
        : gameId === "rocket-countdown"
          ? `Best: ${ROCKET_PLACES[placeOf(n)]}`
          : gameId === "word-lab"
            ? `Best: ${n} ${n === 1 ? "word" : "words"}`
            : gameId === "colony-run"
              ? `Best: ${n} ${n === 1 ? "star" : "stars"}`
              : `Best: ${n} right`,
    notPlayed: "Not played yet",
    play: "Play",
    playGame: (game: string) => `Play ${game}`,
    chooseDeck: (game: string) => `${game}: choose a deck`,
    back: "Back",
    loading: "Getting your cards…",
    comingLater: "This game is coming soon.",
    noDeck: "This deck isn't here any more. Please choose another.",
    failed: "We couldn't start this game. Please check the internet and try again.",
    tryAgain: "Try again",
    home: "Home",
  },
  flashcards: {
    cardOf: (n: number, total: number) => `Card ${n} of ${total}`,
    missed: "Not quite. This card will come back later in the deck.",
    nextCard: "Next card",
    saving: "Saving…",
    finished: "Deck finished!",
    right: (n: number) => `You got ${n} ${n === 1 ? "card" : "cards"} right.`,
    boxesHeading: "Your card boxes",
    // D5: where the cards of this deck went, box by box, with when each box comes back.
    box: (box: number) => `Box ${box}`,
    boxWhen: (days: number) => (days === 0 ? "Practise these next time" : days === 1 ? "Back tomorrow" : `Back in ${days} days`),
    cards: (n: number) => `${n} ${n === 1 ? "card" : "cards"}`,
    playAgain: "Play again",
    saveFailed: "We couldn't save the end of the deck. Please check the internet and try again.",
    homeAnyway: "Home without saving",
  },
  alienMatch: {
    intro: "Turn over two cards. Find each question and its answer.",
    tries: (n: number) => `Tries: ${n}`,
    found: (n: number, total: number) => `${n} of ${total} pairs found`,
    grid: "Cards",
    faceDown: (n: number) => `Card ${n}, face down`,
    question: (n: number, text: string) => `Card ${n}, question: ${text}`,
    answer: (n: number, text: string) => `Card ${n}, answer: ${text}`,
    matched: (n: number, text: string) => `Card ${n}, pair found: ${text}`,
    turnAnother: "Now find its pair.",
    pair: (n: number, total: number) => `A pair! ${n} of ${total} found.`,
    notAPair: "Not a pair. Turn over another card to try again.",
    hear: "Hear the question",
    saveAndExit: "Save and exit",
    saving: "Saving…",
    finished: "All pairs found!",
    summary: (pairs: number, tries: number) => `You found ${pairs} pairs in ${tries} ${tries === 1 ? "try" : "tries"}.`,
    playAgain: "Play again",
    saveFailed: "We couldn't save the end of the game. Please check the internet and try again.",
    homeAnyway: "Home without saving",
  },
  rocket: {
    intro: "Answer as many questions as you can before the countdown ends. Every right answer adds fuel. The more fuel, the higher your rocket flies!",
    start: "Start the countdown",
    timeLeft: (clock: string) => `Time left: ${clock}`,
    secondsLeft: (n: number) => `${n} seconds left!`,
    fuel: (n: number) => `Fuel: ${n}`,
    gauge: (n: number) => `Fuel gauge: ${n}`,
    addedFuel: (n: number) => `Right! Fuel: ${n}.`,
    liftOff: "Lift-off!",
    flew: (fuel: number) => `Your rocket flew ${ROCKET_PLACES[placeOf(fuel)]}!`,
    right: (n: number) => `You got ${n} ${n === 1 ? "answer" : "answers"} right.`,
    rocket: "Your rocket",
    saving: "Saving…",
    playAgain: "Play again",
    saveFailed: "We couldn't save the end of the game. Please check the internet and try again.",
    homeAnyway: "Home without saving",
  },
  wordLab: {
    // What a deck's questions are called, by its mode (MG7): spell it asks words, punctuate it sentences, fix it questions.
    wordOf: (n: number, total: number, mode = "spell") => `${WORD_LAB_THINGS[mode]?.[0] ?? "Question"} ${n} of ${total}`,
    hear: "Hear the word",
    field: "Letter aliens",
    alien: (letters: string) => `Letter alien: ${letters}`,
    keys: "Catch the letters in order: tap an alien, or press its letter. Backspace lets the last one go.",
    letGo: "Let the last letter go",
    // Said after each catch: the word so far, letter by letter, and how many letters are left to catch.
    soFar: (letters: readonly string[], more: number) =>
      `${letters.length === 0 ? "No letters yet" : letters.join(", ")}. ${more === 0 ? "Checking your word." : `${more} more.`}`,
    tryAgain: (triesLeft: number) => `Not quite. The letters float free: try again. ${triesLeft} ${triesLeft === 1 ? "try" : "tries"} left.`,
    spelled: (word: string) => `You spelled ${word}!`,
    theWordWas: (word: string) => `The word was ${word}.`,
    nextWord: "Next word",
    saveAndExit: "Save and exit",
    saving: "Saving…",
    finished: "Word Lab finished!",
    right: (n: number, mode = "spell") => {
      const [one, many] = WORD_LAB_THINGS[mode] ?? ["Question", "questions"];
      return `You got ${n} ${n === 1 ? one.toLowerCase() : many} right.`;
    },
    playAgain: "Play again",
    saveFailed: "We couldn't save the end of the game. Please check the internet and try again.",
    homeAnyway: "Home without saving",
  },
  // Colony Run (PG2, scope-platform-game.md §3) [PROPOSAL until the PG2 gate]: a star for every right answer.
  colonyRun: {
    chooseAstronaut: "Choose your astronaut",
    astronauts: { nova: "Nova", pip: "Pip", juno: "Juno", orion: "Orion", mira: "Mira", sol: "Sol" } as Record<string, string>,
    chooseLevel: "Choose a level",
    // PG6, PG7: the three worlds (the owner's choice, PD30).
    chooseWorld: "Choose a world",
    worlds: { moon: "World 1: the Moon", ice: "World 2: the ice moon", mars: "World 3: Mars" } as Record<string, string>,
    levelName: (n: number, title: string) => `Level ${n}: ${title}`,
    // PG3: the boss's arena, after the levels.
    bossLevelName: (title: string) => `The boss: ${title}`,
    start: "Start",
    keys: "← → to run, Space to jump (hold it to jump higher, press it again in the air to jump again), Shift to sprint, X to spin, ↓ in the air to zoom down, Esc to pause. A remote on its own is held sideways: the + pad runs, 2 jumps, 1 sprints, shake it to spin, and the pad's down zooms down. With a Nunchuk: the stick runs, A jumps, C sprints, Z zooms down, and a shake spins. Point the remote at a star crystal and press B (or click it) to pull it in. Bump a supply pod from below for a power-up, then tap sprint to fire it.",
    stage: (level: string) => `${level}. Run with the arrow keys and jump with Space. Shift sprints, X spins and ↓ in the air zooms down. Walk into a gate to answer its question.`,
    stars: (n: number) => `${n} ${n === 1 ? "star" : "stars"}`,
    gatesLeft: (n: number) => (n === 0 ? "Every gate open: find the airlock!" : `${n} ${n === 1 ? "gate" : "gates"} to open`),
    pause: "Pause",
    paused: "Paused",
    carryOn: "Carry on",
    saveAndExit: "Save and exit",
    gate: "Open the gate",
    // PG3: the boss.
    shieldQuestion: "Shield crystal: answer to weaken the shield",
    shieldLeft: (n: number) => (n === 0 ? "The shield is down: jump on the boss!" : `${n} ${n === 1 ? "question" : "questions"} to weaken the shield`),
    jumpsLeft: (n: number) => `${n} ${n === 1 ? "jump" : "jumps"} to win`,
    bossBeatenHud: "The boss is beaten: run to the airlock!",
    // Each boss's own words (PG6: Clank; PG7: the Great Glorp, his armour first, then his bubble).
    bosses: {
      bubbla: {
        weaker: (n: number) =>
          n === 0 ? "Pop! Queen Bubbla's bubble is gone. Jump on her three times!" : `Her bubble is thinner! ${n} more ${n === 1 ? "question" : "questions"} to pop it.`,
        shield: "Boing! Her bubble is too strong. Touch a shield crystal to answer a question.",
        hit: (n: number) => `Got her! ${n} more ${n === 1 ? "jump" : "jumps"}.`,
        beaten: "You beat Queen Bubbla! The airlock is open: run to it!",
        warn: "",
      },
      clank: {
        weaker: (n: number) =>
          n === 0 ? "Clatter! Clank's armour is off. Jump on him three times!" : `Crack! His armour is breaking. ${n} more ${n === 1 ? "question" : "questions"} to knock it off.`,
        shield: "Clonk! His armour is too strong. Touch a shield crystal to answer a question.",
        hit: (n: number) => `Got him! ${n} more ${n === 1 ? "jump" : "jumps"}.`,
        beaten: "You beat Clank! The airlock is open: run to it!",
        warn: "Clank is shaking: he's going to charge! Jump out of the way.",
      },
      glorp: {
        weaker: (n: number) =>
          n === 0
            ? "Pop! The Great Glorp's bubble is gone. Jump on him three times!"
            : n === 2
              ? "His armour is off, but now he's in a bubble! 2 more questions to pop it."
              : "His bubble is thinner! 1 more question to pop it.",
        shield: "Boing! He's too well guarded. Touch a shield crystal to answer a question.",
        hit: (n: number) => `Got him! ${n} more ${n === 1 ? "jump" : "jumps"}.`,
        beaten: "You beat the Great Glorp! The airlock is open: run to it!",
        warn: "The Great Glorp is shaking: he's going to charge! Jump out of the way.",
      },
    },
    crystal: "Star crystal: a bonus question",
    gateOpens: "The gate opens!",
    starEarned: "A star!",
    beacon: "Beacon lit.",
    hearts: (n: number) => `${n} ${n === 1 ? "heart" : "hearts"}`,
    ouch: (n: number) => `Ouch! ${n} ${n === 1 ? "heart" : "hearts"} left.`,
    outOfHearts: "Out of hearts: back to the beacon with three again.",
    combo: (healed: boolean, n: number) => (healed ? `Combo! A heart back: ${n} ${n === 1 ? "heart" : "hearts"}.` : "Combo!"),
    bubble: (n: number) => `Oxygen! A heart back: ${n} ${n === 1 ? "heart" : "hearts"}.`,
    backAtBeacon: "Floated back to the beacon.",
    saving: "Saving…",
    finished: "You reached the airlock!",
    earned: (n: number) => `You earned ${n} ${n === 1 ? "star" : "stars"}.`,
    nextLevel: "Next level",
    playAgain: "Play again",
    saveFailed: "We couldn't save the end of the game. Please check the internet and try again.",
    homeAnyway: "Home without saving",
    loading: "Getting the world ready…",
    // PG4: two players (scope §3.3) [PROPOSAL]
    choosePlayers: "How many astronauts?",
    players: (n: number) => (n === 1 ? "1 player" : "2 players"),
    player: (n: number) => `Player ${n}`,
    chooseAstronautFor: (n: number) => `Player ${n}'s astronaut`,
    guestYear: "Player 2's school year",
    guestNote: "Player 2 plays as a guest: their answers are not saved.",
    schoolYears: ["Reception", "Year 1", "Year 2", "Year 3", "Year 4", "Year 5"] as readonly string[],
    keys2: "Player 2 on the keyboard: A D to run, W to jump, Q to sprint, E to spin, S in the air to zoom down. With a second remote, player 2 plays just as player 1 does.",
    whose: (name: string) => `${name}'s question`,
    p2Joins: "Player 2 joins",
    p2Leaves: "Player 2 leaves",
    joined: (name: string) => `${name} joined.`,
    left: (name: string) => `${name} left. Player 1 carries on.`,
    carried: (name: string) => `${name} floated up to catch up.`,
    guestEarned: (name: string, n: number) => `${name} got ${n} ${n === 1 ? "answer" : "answers"} right.`,
    hud: (name: string, stars: string, hearts: string, power = "") => `${name}: ${stars}, ${hearts}${power === "" ? "" : `, ${power}`}`,
    // PG4A: power-ups.
    powers: {
      plasma: "Plasma blaster",
      frost: "Frost blaster",
      bubble: "Bubble blaster",
      orbit: "Orbit disc",
      comet: "Comet lobber",
      tractor: "Tractor beam",
      // PG4B: the moving power-ups.
      rocket: "Rocket pack",
      boots: "Moon boots",
      dash: "Comet dash",
      shrink: "Shrink ray",
      mega: "Mega suit",
      gravity: "Gravity boots",
      // PG4C: the protections.
      star: "Star shield",
      helmet: "Bubble helmet",
      buddy: "Satellite buddy",
    } as Record<string, string>,
    // PG4B: what each moving power-up does, said when it is taken.
    powerUpMover: {
      rocket: "Rocket pack! Shake the remote (or press X) to blast up. Hold jump to float down.",
      boots: "Moon boots! Jump higher, and land to make a shockwave.",
      dash: "Comet dash! Tap sprint to dash through aliens and rocks.",
      shrink: "Shrink ray! You are tiny now: find a tunnel to a secret room.",
      mega: "Mega suit! You are huge for a little while: walk right through aliens and rocks.",
      gravity: "Gravity boots! Tap sprint to run on the ceiling, and again to come down.",
      star: "Star shield! Nothing can hurt you for a little while: run into the aliens!",
      helmet: "Bubble helmet! It takes the next bump for you.",
      buddy: "Satellite buddy! It zaps aliens near you for a while.",
    } as Record<string, string>,
    // PG4C: a protection gone.
    guardGone: {
      star: "The star shield wore off.",
      helmet: "Pop! The bubble helmet took the bump. Your hearts are safe.",
      buddy: "The satellite buddy flew home.",
    } as Record<string, string>,
    megaOver: "The mega suit wore off.",
    secret: "A secret room!",
    powerUp: (power: string) => `${power}! Tap sprint to fire.`,
    powerUpTractor: "Tractor beam! Tap sprint to lift an alien, and again to throw it. With the remote, point at an alien and press B.",
    powerLost: (power: string) => `The ${power.toLowerCase()} is gone. Your hearts are safe.`,
    powerDrop: "A power-up drops!",
    holding: (power: string) => `Holding the ${power.toLowerCase()}`,
    // PG4C: the bar's words with a protection too.
    holdingBoth: (power: string, guard: string) => `Holding the ${power.toLowerCase()} and the ${guard.toLowerCase()}`,
  },
  signOut: {
    // J9 / E.7.4 [CONFIRMED] warning; online-only variant per F §7 (no local database yet, Phase 57) [PROPOSAL]
    pendingWarning: "Some progress hasn't been saved yet. If you sign out now, your last change may need doing again.",
    stay: "Stay signed in",
    anyway: "Sign out anyway",
    offline: "Connect to the internet to sign out", // J9
  },
  run: {
    loading: "Getting your game ready…", // [PROPOSAL]
    failed: "We couldn't open this game. Please check the internet and try again.", // [PROPOSAL]
    notFound: "We couldn't find that game.", // [PROPOSAL]
    waveRestart: (wave: number) => `Wave ${wave} will start again from the beginning.`, // D7.3, spine S3.2
    elsewhere: (device: string, minutes: number) =>
      `You're already playing on ${device}. Finish there first, or try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`, // D7.3
    takeover: (device: string) => `This game may have unsaved progress on ${device}. Play here instead?`, // D7.3
    takeoverGrownUp: "Progress there that hasn't reached the cloud won't be added.", // D7.3
    playHere: "Play here",
    notNow: "Not now",
    stale: "This game was continued somewhere else.", // D7.3 DIVERGED after STALE_SESSION (options come in Phase 60)
    limit: "You have 5 games on the go. Finish or give up one first.", // D7.3 RUN_LIMIT_REACHED
    planetLocked: "This planet isn't open yet.", // D7.3 CONTENT_UNAVAILABLE PLANET_LOCKED
    previewClosed: "This test level has finished. Please choose another game.", // Gate M, LD7 [PROPOSAL]
    upgrade: "Reload to update the game", // D7.1 UPGRADE_REQUIRED
    ended: "This game has finished.", // [PROPOSAL] RUN_TERMINAL: the final screen, not an error (D7.3)
    complete: "Challenge complete!",
    defeat: "The aliens got through this time.",
    wavesCleared: (n: number) => `Waves cleared: ${n}`,
    saveAndExit: "Save and exit",
    // D4 P6 [PROPOSAL] copy: Give up = ABANDON; Finish = FINISH_RUN once the campaign is complete (spine S3.2).
    giveUp: "Give up…",
    giveUpQuestion: "Give up this game? You keep your badges and your learning stars. You can't come back to this game.",
    giveUpConfirm: "Give up",
    finish: "Finish…",
    finishQuestion: "Finish this game? Your Colony Hero badge stays.",
    finishConfirm: "Finish",
    keepIt: "Keep it",
    saving: "Saving…",
    home: "Home",
    learning: "Learning time", // [PROPOSAL] heading of the panel when the activity cannot be shown
    voidedContinue: "Continue",
  },
  // C12 badges (Phase 52): names [PROPOSAL]; rules in words for the not-yet shelf (D4 P12).
  badges: [
    { id: "first-steps", name: "First Steps", rule: "Clear wave 1 of the campaign" },
    { id: "boss-1", name: "Wobble Stopper", rule: "Clear wave 10" },
    { id: "boss-2", name: "Clank Cracker", rule: "Clear wave 20" },
    { id: "boss-3", name: "Bubble Popper", rule: "Clear wave 30" },
    { id: "boss-4", name: "Mothership Mover", rule: "Clear wave 40" },
    { id: "campaign-luna-1", name: "Colony Hero", rule: "Clear all 50 waves" },
    { id: "endless-60", name: "Star Voyager", rule: "Reach wave 60 in endless" },
    { id: "safe-and-sound", name: "Safe and Sound", rule: "Beat a boss without losing health" },
    { id: "full-crew", name: "Full Crew", rule: "Have all six astronauts out at once" },
    { id: "top-team", name: "Top Team", rule: "Upgrade an astronaut to level 3" },
    { id: "challenge-blob-parade", name: "Parade Marshal", rule: "Finish Blob Parade" },
    { id: "challenge-wobble-rematch", name: "Boss Buddy", rule: "Finish Wobble Rematch" },
    { id: "challenge-bubble-trouble", name: "Bubble Wrangler", rule: "Finish Bubble Trouble" },
  ] as const,
  complete: {
    // D4 P10 Campaign complete [PROPOSAL] copy; the endless notes are C24.6 / D-6
    heading: "You saved the colony!",
    waves: (n: number) => `Waves cleared: ${n}`,
    keepGoing: "Keep going",
    finish: "Finish this game",
    starting: "Getting ready…",
    needsInternet: "You need the internet to keep going.",
    cannot: "Endless isn't ready yet. You can finish this game and keep your badge.",
    allDone: "You have done every activity we have for now.",
  },
  meteor: {
    // D4 P9 meteor offer [CONFIRMED] wording for heading and No thanks reply; P8 full-power line [PROPOSAL]
    heading: "Meteor challenge!",
    pitch: "Win a power for the boss.",
    full: (name: string, cap: number) => `${name} is full (${cap} of ${cap}). Have a go anyway?`,
    haveAGo: "Have a go",
    noThanks: "No thanks",
    declined: "That's fine — you can still beat the boss!",
    ok: "OK",
  },
  newAlien: {
    // Phase 66 (owner ask, 2026-11-17): the card when an alien type first comes in a run [PROPOSAL] wording, for ages
    // 5 to 7: one short line per trait (C6.1), the plain ones by speed. Approved like other child-facing copy.
    heading: "New alien!",
    boss: "A boss is coming!",
    continue: "Got it!",
    fast: "It is very quick.",
    slow: "It is slow but tough.",
    plain: "It walks to the colony.",
    armour: "Its hard shell stops small zaps. Big zaps work best.",
    bubbles: "It hides inside bubbles. Pop them all!",
    flying: "It flies over the path.",
    cluster: "Lots of them come together.",
    healer: "It makes its friends better. Zap it first!",
    children: "Pop it and little ones come out.",
    bossLine: "It is big and strong. It changes when it gets hurt.",
  },
  learning: PANEL_COPY,
  offline: "You need the internet for this.", // D7.3
  loading: "Loading…",
  startFailed: "We couldn't start the game. Please check the internet and try again.", // [PROPOSAL]
  tryAgain: "Try again",
  signInAgain: {
    heading: "Sign in again to keep playing", // [PROPOSAL]
    button: "Sign in",
  },
  otherPlayer: {
    // P15 blocking screen (spine S7.2 "a different player is signed in") [PROPOSAL] wording
    heading: "A different player signed in on this computer.",
    signedOut: "You signed out in another tab.",
    reloading: "Starting again…",
    reload: "Start again",
  },
  sync: {
    SYNCED: { line: "Saved to the cloud", icon: "icon-sync-saved" },
    PENDING: { line: "Saving…", icon: "icon-sync-saving" },
    RETRYING: { line: "Couldn't save — trying again", icon: "icon-sync-retrying" },
    RETRYING_PROTOCOL: {
      line: "Saving paused while the game updates",
      grownUp: "Nothing is lost. Saving starts again by itself after the update.",
      icon: "icon-sync-retrying",
    },
    AUTH_REQUIRED: {
      line: "Sign in again to finish saving",
      // Online-only mode: unsaved steps live only in memory and the sign-in redirect loses them (F §7, D7.1).
      grownUp: "Your last change may need doing again.",
      button: "Sign in",
      icon: "icon-sync-signin",
    },
    DIVERGED_STALE: { line: "This game was continued somewhere else", icon: "icon-sync-warning" },
    DIVERGED_REJECTED: { line: "We couldn't save some progress", icon: "icon-sync-warning" },
    UPGRADE_REQUIRED: { line: "Reload to update the game", grownUp: "Your game is kept. The last move may need doing again.", button: "Reload", icon: "icon-sync-reload" },
  },
  months: [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ],
  avatars: {
    "avatar-01": "astronaut with a rocket",
    "avatar-02": "astronaut with a star",
    "avatar-03": "astronaut with a moon",
    "avatar-04": "astronaut with a comet",
    "avatar-05": "astronaut with a ringed planet",
    "avatar-06": "robot astronaut",
    "avatar-07": "friendly alien astronaut",
    "avatar-08": "astronaut with a telescope",
    "avatar-09": "astronaut with a satellite",
    "avatar-10": "astronaut with a sun",
    "avatar-11": "astronaut with a meteor",
    "avatar-12": "astro-cat",
  } as Record<string, string>,
} as const;
