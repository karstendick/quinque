# Quinque: implementation spec

Dec 26, 2026 · @Joshua

## Scope

Build Quinque, a single-page TypeScript and React app where one human plays a five-tile deduction game against one to three bots, with optional help while playing and a review afterwards. A companion mode gives the same help during a physical game, from moves the user enters. It all runs in the browser.

**In v1**

- Solo games with 1–3 bots at three difficulty levels
- A notepad, and four assist levels from none to full coaching
- A table companion for physical games against people, plus a post-game review that scores each question the user asked
- Save and resume, and replay of any deal from its seed
- Puzzles: one position from a simulated game, with one question to answer

**Not in v1**

- Online or pass-and-play multiplayer, accounts, a backend, analytics
- Native app packaging

Use original art, tile style and rules text. Do not use the name, logo, character faces or rulebook wording of any published game anywhere in the app or repository name.

## Game rules

Each player has five hidden numbers that everyone else can see. The first to name their own five wins.

### Tiles

There are 60 unique tiles, numbered 1–60. Color and dots follow from the number:

```ts
const color = (n: number) => (n - 1) % 5;                     // 0 green, 1 pink, 2 blue, 3 red, 4 orange
const dots   = (n: number) => (Math.floor((n - 1) / 5) % 3) + 1; // 1, 2 or 3
```

So each color has 12 tiles, and dots run 1, 2, 3 in blocks of five numbers.

### Setup

1. Shuffle each color into its own face-down pile.
2. Deal each player one tile of each color. Sort each hand ascending into slots 0–4.
3. Turn one tile of each color face up. These five form the pool.
4. The first player is the one chosen on the Setup screen, or random from the seed if “Random” was chosen.

A player sees the color of each of their own slots but not its number. They see everything on other players’ stands.

### A turn

1. **Reveal.** Choose a color with tiles left. Its top tile goes face up into the pool, which now has six tiles.
2. **Ask.** Choose any pool tile and use it for one question about your own hand:
   - **Sort it** (categorize) The answer is the notch, 0–5, equal to how many of your numbers are lower than the tile.
   - **Same dots?** (compare) Choose one of your slots. The answer is yes if that hidden tile has the same number of dots, otherwise no. Colors need not match.
3. The used tile moves from the pool to your stand beside its answer. It stays visible to everyone for the rest of the game.
4. **End of turn.** Play passes clockwise.

The app answers every question itself, always truthfully.

### Guessing

Any player still in the game may declare at any moment, including during someone else’s turn. The important case is between a reveal and the question that follows: a tile revealed on another player’s turn can rule out a last alternative, and the player it helps may declare before the question is asked.

- Each player may declare once per game, naming all five numbers in ascending order.
- All five right wins immediately. Anything wrong eliminates that player. Show everyone the five numbers named and that the guess was wrong, but not which numbers were wrong.
- Eliminated players take no more turns. Their stand stays visible.
- If only one player has not been eliminated, that player wins.

### Rulings where the physical rules are silent or need adapting

| Situation | Ruling |
| --- | --- |
| Several bots are ready to declare at once | Go clockwise, starting with the player whose turn it is. |
| The human and a bot could both declare | The first declaration received wins if it is right. The engine takes them in the order they arrive; the UI sets how long bots wait (see Pacing). |
| A player guesses wrong during their own turn | Their turn ends at once. A tile they revealed but did not use stays in the pool, which may then hold more than six. |
| A declaration names a number the declarer can see, or has the wrong colors or order | Reject it and explain why. It does not use up their guess. |
| The last tile is revealed and nobody has declared | Every player now knows their hand by elimination, so a bot declares at the next opportunity. No endgame rule is needed. If the engine is ever driven past this point without bots, only declarations are legal once no tile can be revealed. |
| The human is eliminated | Show them their real hand immediately. Offer “Finish without me” (bots play on quickly) and “Go to review”. |

## Architecture

A pure TypeScript engine holds all rules and reasoning. React only renders a player’s view and dispatches actions.

**Stack:** Vite, React, TypeScript in strict mode, Vitest, a property-testing library such as fast-check. Use `useReducer` for state; add no state library. Use `pure-rand` for random numbers (its `mersenne` generator and `uniformInt`), pinned to an exact version because an upgrade could change what a seed deals.

```text
src/engine/
  tiles.ts          color, dots
  rng.ts            seeded generator and shuffle
  game.ts           newGame, legalActions, apply
  view.ts           viewFor(state, player)
  candidates.ts     hands consistent with a view
  questions.ts      scoring questions and reveals
  bots.ts           chooseAction(view, level, rng)
  coach.ts          deductions, explanations, hints
  deductions.ts     smallest clue sets, missed deductions
  table.ts          physical-game log to PlayerView
  choices.ts        score one position's choices, for trying a turn again
  puzzles.ts        rate and explain a puzzle
  reviewScoring.ts  score a finished game from one player's views
  reviewSolo.ts     replay a solo game for scoring
  reviewTable.ts    replay a physical game for scoring
src/ui/             React components, storage, bot pacing
```

### Core types

```ts
type Tile = number;                       // 1..60
type Color = 0 | 1 | 2 | 3 | 4;
type Slot = 0 | 1 | 2 | 3 | 4;
type Notch = 0 | 1 | 2 | 3 | 4 | 5;
type PlayerId = 0 | 1 | 2 | 3;
type Hand = readonly [Tile, Tile, Tile, Tile, Tile]; // ascending

type Question =
  | { kind: 'categorize'; tile: Tile }
  | { kind: 'compare'; tile: Tile; slot: Slot };

type Clue =
  | { kind: 'categorize'; tile: Tile; notch: Notch }
  | { kind: 'compare'; tile: Tile; slot: Slot; same: boolean }
  | { kind: 'unknown'; tile: Tile };        // companion only: an opponent's unrecorded question

type Action =
  | { type: 'reveal'; player: PlayerId; color: Color }
  | { type: 'ask'; player: PlayerId; question: Question }
  | { type: 'declare'; player: PlayerId; numbers: Hand }; // legal on any player's turn

type Phase = 'reveal' | 'ask' | 'over';

interface PlayerView {
  me: PlayerId;
  phase: Phase;
  toAct: PlayerId | null;
  myColors: readonly Color[];             // by slot, no numbers
  others: readonly { id: PlayerId; hand: Hand }[];
  clues: Readonly<Record<number, readonly Clue[]>>; // by player, all public
  pool: readonly Tile[];
  supplyCounts: readonly number[];          // by color
  eliminated: readonly PlayerId[];
  wrongGuesses: readonly { player: PlayerId; numbers: Hand }[];
  myHand: Hand | null;                      // null until I am eliminated or the game is over
  winner: PlayerId | null;
}
```

### Rules the code must keep

1. `apply(state, action)` is pure and rejects illegal actions with a typed error.
2. All rules randomness happens in `newGame(seed, config)`. After the shuffle, a game is fully determined by its seed, config and action list. A seed is a whole number from 0 to 2³² − 1.
3. `PlayerView` never contains the order of the supply or the seed, and has the player’s own numbers only once they are eliminated or the game is over. The seed would reveal every tile.
4. Bots, coach and UI accept only a `PlayerView`. Enforce this with an ESLint import restriction so they cannot import `GameState`. The exceptions are the store that owns the state and `reviewSolo.ts`.
5. `src/engine` imports nothing from React, the DOM or `src/ui`.
6. A bot’s random choices use its own generator. Never derive it from the deal’s generator.

The true state is still in browser memory, so a determined player can inspect it. That is acceptable for solo play.

### Saving

Store `{ version, seed, config, actions, notes, maxAssist }` in `localStorage` after every action, and rebuild by replaying. `maxAssist` is the highest assist level used so far in the game, which the review reports. Wrap storage access in try/catch. Discard a save with an unknown version or a replay that fails, and tell the player.

## Inference

Bots, coach and review all share one method: list every hand the player could still have, then measure how well each question splits that list. The list is short enough to enumerate directly, averaging about 1,000 hands after setup with two players, 630 with three and 380 with four.

### Candidate hands

A hand is a candidate for a player if all of these hold:

- Slot colors match `myColors`, and numbers ascend.
- It uses no number visible to that player: other stands, the pool, and every tile used in a clue.
- It gives the recorded answer to every clue on that player’s own stand.
- It uses no number that another player named in a wrong guess. The guesser could not see that number, so it is not on this player’s stand.

Treat every candidate as equally likely. Other players’ choices can hint at a little more, but v1 uses nothing beyond the rules above.

### Scoring a question

Answers are deterministic, so the expected information from a question is the entropy of its answer. With N candidates, of which nₐ give answer a:

```text
bits(question) = − Σₐ (nₐ / N) · log2(nₐ / N)
```

Categorize has six answers, so at most 2.58 bits. Compare has two, so at most 1.

### Scoring a reveal

Pick the color with the lowest expected uncertainty after the best follow-up question. For each color c with tiles in supply:

```text
for each tile t of color c that the player cannot see:
    C_t    = candidates that do not contain t
    m_t    = size of C_t
    left_t = log2(m_t) − max bits(q) over questions q using pool + t, scored on C_t
score(c) = Σ m_t · left_t / Σ m_t          // lower is better; skip tiles with m_t = 0
```

Weighting by m_t is exact: it is proportional to the chance that t is the tile drawn, given that t might instead be in the player’s own hand.

### Performance

Scoring a reveal should take under 100 ms on a mid-range phone at two players. Count answers in a single pass over the candidates instead of building sub-lists. If it still misses the target, move bot and coach calls to a Web Worker; the engine is pure, so nothing else changes.

## Bots

Levels differ only in how well the bot chooses reveals and questions. Every bot deduces perfectly.

| Level | Reveal | Question |
| --- | --- | --- |
| Easy | Random color | Random among questions with more than 0 bits |
| Medium | Random color | Most bits |
| Hard | Best reveal score | Most bits |

- Check every bot after each reveal, each answer and each wrong guess, not just the bot whose turn it is. The numbers named in a wrong guess can leave a bot with one candidate. A bot declares only when exactly one candidate remains. In simulation, declaring on a 50/50 lowered the win rate against equally strong players.
- So a bot never guesses wrong. When the human does, bots use the numbers named, as described under Candidate hands.
- A bot’s turn is two separate steps, reveal then question, so that anyone can declare in between.
- Break ties with the bot’s own generator.
- Do not add deeper search. A two-turn lookahead saved less than 0.1 turns per game in simulation.

## Assist mode and review

Assist is a setting with four levels, each adding to the one before. The player can change it at any point in a game.

| Level | What it adds |
| --- | --- |
| Off | A blank notepad. The player crosses out everything by hand. |
| Bookkeeping | Crosses out every number the player can see. Adds a “Check my notes” button. |
| Deductions | Crosses out every number that appears in no candidate, and shows which numbers fit each slot and how many hands remain. |
| Coach | Suggests the best reveal and question, and rates any question before it is asked. |

Assist works only from the player’s `PlayerView`. It must never use the true hand, and nothing on screen may hint that it knows it.

### Notes

- Keep the player’s own marks separate from automatic ones and style them differently. Lowering the assist level removes automatic marks and keeps the player’s.
- **Check my notes** flags any number the player crossed out that is still possible. It does not reveal new eliminations. Offer it at Bookkeeping and above.

### Explaining a deduction

At Deductions and above, tapping an automatically crossed number says why it is out. Use the first reason that applies:

1. It is visible: “On Bot 2’s stand” or “In the pool”. In the companion, it may instead have been named in a trusted wrong guess.
2. One clue rules it out alone, given the slot order and visible numbers. Name that clue and highlight it.
3. Otherwise: “No remaining hand fits all your clues with this number.”

### Coach

- **Before a reveal:** mark the best color. Show the others on request, with each one’s expected loss compared with the best.
- **Before a question:** list the top three with their bits and a plain reason, such as “splits your 761 hands 9 / 45 / 126 / 336 / 171 / 74”.
- **When a question is selected but not yet asked:** show its bits, its answer split and its rank.
- **As soon as one hand remains, on anyone’s turn:** say “Only one hand fits” and offer to fill in the answer boxes.
- Coach suggestions stay collapsed behind a “Hint” button by default, with a setting to always show them.

### Before declaring

At Deductions and above, if more than one candidate remains, the confirmation dialog gives the number of hands that still fit. If the entered hand is not a candidate, say so. At lower levels, show a plain confirmation only.

### Post-game review

Available after every game at every assist level. Replay the saved actions and show, for each human turn:

- The color revealed and the best color at that moment
- The question asked, its expected bits, and the best available question with its bits
- Candidates remaining before and after

Also show:

- The first moment only one hand fitted, compared with when the player declared
- A line chart of candidates remaining per round on a log scale, one line per player
- Bits given up against best play: reveal loss (the chosen color's score minus the best color's), question loss (the best question's bits minus the chosen one's), and their sum
- The highest assist level used

Judge choices on expected bits, never on how lucky the answer was. Show the actual reduction separately, labeled as luck.

### Trying a turn again

After a solo game, the player can go back to any reveal or question of theirs from the review and choose again.

- Until then, each turn hides its best color and best question, and doesn't say whether the player's own choice was the best. One tap shows both. Trying a choice again shows the best for that choice. Once shown, they stay shown until a new game starts or the app is reloaded.
- Show the position exactly as it was, from the `PlayerView` of that moment, so it never contains the player's own numbers. Cross out numbers as at Deductions, whatever the assist level. The player's notes from that turn are not saved, so the notepad starts blank, and marks made there are not kept.
- Choosing works as it does in a game. Then compare the first choice, the new one and the best, in bits. For a question, also show the answer it would have had and the hands left, with luck labeled as in the review.
- The player can try again as often as they like. It is always a single choice, with no playing on, and the finished game and its review do not change.

The companion's review has no retry, so it shows every best choice at once.

## Puzzles

A puzzle is one position from a game and one question about it. There is one kind so far, **Name your hand**: exactly one hand fits the player's clues, and they work out its five numbers. “Best question” comes later and can use the same screens.

### Making a puzzle

- Play a simulated game in which Easy bots take every seat and nobody declares. Stop as soon as one hand fits the clues of the player in seat 0. That player's `PlayerView` is the puzzle, with nobody to act.
- The seed decides the number of players, the deal and every move, so a seed always gives the same puzzle and every seed gives one. A link holds only the kind and the seed. Changing how the bots, the deal or the generator work would change the puzzles behind links that people have shared, so a test pins a few.
- To get a puzzle of a certain level, try one seed after another. This happens on the device. Pause every 10 ms so that the screen stays responsive.

### Difficulty

Apply every clue to each tile by itself. Then make passes: in each, cross out every number with nothing lower left in the tile before it, or nothing higher left in the tile after it. Count the passes until nothing changes.

| Level | Passes | Share of positions |
| --- | --- | --- |
| Easy | 0 or 1 | 65% |
| Medium | 2 | 24% |
| Hard | 3 or more | 11% |

The size of the smallest clue set is not used: four out of five hard puzzles have no number that takes more than one clue.

### Playing one

- The usual board, notepad and stand. Nobody takes turns and there is no clock. The pool and supply only show what is there.
- Help is as at Bookkeeping, whatever the assist setting: numbers in sight are crossed out, and the player can check their notes. Checking says only how many crossed-out numbers are still possible, because each of them is one of the answers. Never show the count of hands or which numbers fit before the player is done.
- **Answer** lets the player write their five numbers, then Confirm. An impossible hand is explained, as when declaring. A wrong hand is only called wrong, and the player can try as often as they like.
- The menu offers the answer, the rules, the link and the way out.
- Once the player is right or has asked for the answer, explain it: for each tile, what rules out every other number of its color, naming a smallest set of clues. Back at the board, numbers are crossed out as at Deductions, and tapping one says why.
- Nothing about a puzzle is saved, so it never touches a saved game. Leaving one drops the notes made there.

## Table companion

The companion gives the same help during a physical game against people. The user enters what happens at the table, and the app reasons from the user’s seat. It has no bots, deals no tiles and never learns the user’s numbers during play.

### How it fits the engine

Keep an append-only log of observed events and turn it into a `PlayerView`. Candidates, scoring, coach and notepad then work unchanged. Put this in `src/engine/table.ts`; it must not use `GameState`.

```ts
interface TableSetup {
  players: readonly string[];               // names, clockwise
  me: PlayerId;
  first: PlayerId;
  myColors: readonly Color[];               // slots 0..4, lowest to highest
  hands: Readonly<Record<number, Hand>>;    // everyone except me
  pool: readonly Tile[];                    // the five starting tiles
}

type TableEvent =
  | { type: 'reveal'; player: PlayerId; tile: Tile }
  | { type: 'myClue'; clue: Clue }
  | { type: 'theirQuestion'; player: PlayerId; tile: Tile; question: Question | null }
  | { type: 'declare'; player: PlayerId; correct: boolean;
      numbers: Hand | null; trusted: boolean };

function tableView(setup: TableSetup, events: readonly TableEvent[]): PlayerView;
```

Compute `supplyCounts` for each color as 12, minus one per player, minus that color’s tiles seen in the pool or used in clues.

### Setting up

1. Player names, seats and who goes first. Nobody is preselected, because the table has already decided.
2. Each opponent’s five numbers, tapped on a 60-number grid. The app sorts them.
3. The user’s own tile colors, from lowest slot to highest.
4. The five pool tiles.

Reject a hand or starting pool that does not have exactly one tile of each color, and any number entered twice.

### Entering a turn

Entry must keep up with a live game. An opponent’s turn needs two taps, each recorded at once. Update deductions as soon as the revealed tile is tapped, because the user may be able to declare before the opponent asks.

| Turn | Required | Optional |
| --- | --- | --- |
| Opponent’s | Tile revealed, then tile used | The question: sort the tile, or same dots as which slot |
| User’s own | Tile revealed, tile used, question, answer | None |

- An opponent’s question says nothing about the user’s hand, so skipping it never weakens the user’s own deductions. The tile still counts as visible.
- When an opponent’s question is entered, show its correct answer, since the app knows that opponent’s tiles. This helps when the user is the neighbor who has to answer.
- Any player can be recorded as declaring at any time, right or wrong. Entering the numbers they named is optional.
- Follow turn order automatically and skip eliminated players, with a way to correct whose turn it is. The correction is an override in the entry screen, not an event: the next reveal records the player who actually made it.
- On the number grid, disable tiles already seen.
- After an opponent’s wrong guess with numbers entered, ask “Rule these out for your hand?” and explain that this is safe only if they did not overlook one of your tiles. Only trusted guesses go into `wrongGuesses`. The answer can be changed later in the history.

### Fixing mistakes

- Offer undo, plus a history where any past entry can be edited or removed. Rebuild from the log after each change.
- If an edit makes a later entry impossible, stop there, highlight that entry and ask the user to correct it.
- If no candidate hand remains, something was entered or answered wrongly. Say so, stop giving advice, and list each of the user’s clues and trusted wrong guesses whose removal alone would make a hand possible again. If there are none, suggest checking the slot colors and opponents’ numbers.

### Help offered

All assist levels apply, including Coach for the user’s own reveal and question. The user can also see how close each opponent might be:

- Count the hands an opponent could still have, using only tiles the app knows they can see and the answers to their recorded questions. Leave wrong guesses out of this count. Build a partial view for that opponent and reuse the same candidate function.
- The app does not know the user’s tiles, which opponents can see, and may be missing skipped questions. The true count can therefore be lower but never higher, so label it “at most 12 hands left”.
- At 1, say “Emma can work out her hand now”. Show the user’s own count beside it, and leave the decision to guess to the user.

### Review

Review the user’s turns exactly as in a solo game. After the game, the user may enter their own numbers to get exact opponent counts for each turn whose questions were recorded.

### Practical needs

- Autosave after every event, in a slot separate from solo games.
- Work offline after the first load, and keep the screen awake during a game where the browser allows it.
- Default to Bookkeeping, as in solo games.

## Interface

Design for a phone held in landscape first, then scale the same layout up for tablets and desktops. Landscape suits the number board, which is 12 columns by 5 rows. Everything needed for a turn must fit without scrolling on the two smallest screens we support, with browser bars showing: 594 × 368 px, a closed iPhone Duo and the narrowest, and 726 × 340 px, an iPhone 17e and the shortest. A start screen offers “Play against bots”, “Puzzles” and “Help me at the table”. The other screens are Setup, Game and Review; the companion reuses their stand, pool and notepad components with its own setup and entry controls.

### Setup

Number of bots, a level for each bot, assist level, and who goes first (any player or Random). Every new game gets a random seed; nobody has to see or type one. Who goes first is preset to Random before every game, including rematches; an earlier choice is not remembered. Show “Resume” when a saved game exists.

**Sharing a deal:** the game menu and the review offer “Copy link to this deal”. The link holds the seed and the number of bots, since the same seed deals differently to a different number of players. Opening it shows Setup with both already set, and leaves who goes first to the player. It does not replace a saved game until the player starts. The same link serves testing and development.

### Game layout

Mirror sitting at the table: opponents at the far side, shared tiles in the middle, your own things nearest you. The number board is the main element and takes about half the screen height or more.

```text
+--------------------------------------------------------------+
| Opponent 1   . [  ] . [  ] . [  ] . [  ] . [  ] .             |
| Opponent 2   . [  ] . [  ] . [  ] . [  ] . [  ] .             |
| Opponent 3   . [  ] . [  ] . [  ] . [  ] . [  ] .             |
+--------------------------------------------------------------+
| Pool  [] [] [] [] [] []        Supply  [9] [9] [8] [9] [9]    |
+--------------------------------------------------------------+
| Your stand   . [   ] . [   ] . [   ] . [   ] . [   ] .        |
+---------------------------------------------------+----------+
|  1   6  11  16  21  26  31  36  41  46  51  56    | Status   |
|  2   7  12  17  22  27  32  37  42  47  52  57    |          |
|  3   8  13  18  23  28  33  38  43  48  53  58    | Hint     |
|  4   9  14  19  24  29  34  39  44  49  54  59    |          |
|  5  10  15  20  25  30  35  40  45  50  55  60    | Declare  |
+---------------------------------------------------+----------+
```

From top to bottom:

1. **Opponents:** clockwise from the player on your left, each with a name, a marker for whose turn it is, and a rack like yours that shows their five numbers and their clues.
   - Where the screen has height to spare, such as an iPhone Duo or a desktop, each rack is a row across the screen and shows every clue. Tiles shrink when three or more share a place.
   - On shorter screens, such as other iPhones, the racks sit side by side. When a place is full, show its newest two tiles and count the rest, such as “+2”.
   - Tap a rack to read its clues in words, including questions that were not recorded.
2. **Pool and supply:** one row, with the face-up tiles on the left and the five supply piles, showing color and tiles left, on the right.
3. **Your stand:** one continuous rack holding your five tiles, lowest to highest, with six notches cut into its top edge between and around them. Each slot shows its tile’s color and doubles as the answer box where you write your number.
   - Categorized tiles sit in their notch, the newest in front. Up to three numbers show, and a badge counts the rest. Tap a notch to see just its tiles, or from there all your clues.
   - Compared tiles stand in front of the tile they were compared with: upright if the dots match, and on their side if they do not. Nothing is tilted, and there is no “=” or “≠”. The tutorial explains this, and screen readers hear each answer in words. Two show, and a badge counts the rest.
   - Tapping one of your tiles writes a number or picks it for a question, even with used tiles in front of it.
4. **Number board:** all 60 numbers, 12 columns by 5 rows, one color per row.

A narrow column beside the board holds one line saying what to do now, plus Hint and Declare. Declare is always available, on every player’s turn.

With three opponents at 726 × 340 px, allow about 43 px for opponents, 45 px for pool and supply, 54 px for your stand and 183 px for the board. At 594 × 368 px, the same rows are about 71, 39, 46 and 199 px. On taller screens, give the board most of the extra height.

Keep controls clear of the camera notch and rounded corners.

The table companion uses the same number board to enter tiles.

**Held upright:** Setup and Review work in either orientation. A game can also be played upright on a screen more than 600 px wide, such as a tablet or an open folding phone, with the same layout. On anything narrower, show a prompt to turn the phone, and keep the game exactly as it was. Request landscape where the browser supports it, but do not rely on it.

### Asking a question

1. Tap a pool tile to select it. The column beside the board asks how to use it.
2. Choose one:
   - **Sort it** finds its place among your five tiles.
   - **Same dots?** compares it with one of your tiles. Your five tiles light up; tap the one to compare. Tapping one of them right after the pool tile is a shortcut for this choice.
3. Confirm with Ask in the same column, where Coach shows the question’s rating.

Notches only show answers; tapping one never asks a question. After the answer, the tile moves to its notch, which stays highlighted until the next move.

Until they confirm, the player can switch between the two choices, pick another pool tile, or cancel by tapping the same pool tile again or pressing Escape.

Use “Sort it” and “Same dots?” as the wording everywhere the player sees them, including hints, the log and the review. “Categorize” and “compare” are names for the code and this document. The companion works the same way on the user’s own turn, with “Enter answer” in place of Ask.

Tapping only; do not require dragging.

### Pacing

- After every reveal and every answer, the game gives the human a chance to declare before anything else happens, including before a ready bot declares.
- After the human's own reveal there is no separate “Continue”. Confirming the question closes the window: any ready bot declares first, before the question is answered. In Live, ready bots declare when the pause ends or when the human confirms, whichever comes first.
- **Relaxed (default):** wait for the human to tap “Continue” or “Declare”. Then any ready bot declares; otherwise play moves on.
- **Live:** play continues by itself, with a fixed pause after every reveal and answer (default 5 seconds, adjustable). Ready bots declare when the pause ends, so the human can beat them to it. Opening the declare form stops the clock.
- Never show that a bot is ready, or let timing reveal it. The pause is the same length whether or not one is.
- Keep a log of every action that can be opened at any time.

### Accessibility

- Never rely on color alone: give each color a letter or pattern, and show dots on every visible tile.
- Tap targets are at least 44 px, except number board cells, which may go down to 36 px tall on the smallest phones. Opponents’ racks can be shorter too, because they already show their clues and tapping one only puts them in words.
- Everything works by keyboard, and answers are announced to screen readers.
- Respect the device’s reduced-motion setting.
- **Appearance:** Same as device (default), Light or Dark. The choice is on the start screen and in the menu during solo games and the table companion. It is remembered with the other settings, applies at once and before the first paint, and covers the browser’s own controls and bar. “Same as device” follows the device while the app is open.

## Tests and acceptance

The engine is done when the worked example, the properties and the benchmarks below all pass.

### Worked example

Three players. The player’s slot colors, in ascending order, are blue, orange, pink, red, green. The others hold 17, 23, 29, 35, 46 and 14, 31, 43, 45, 57. The pool is 19, 21, 28, 37, 50. There are no clues yet.

| Check | Expected |
| --- | --- |
| Candidates | 845 |
| Reveal scores: green, pink, blue, red, orange | 7.5186, 7.4984, 7.5037, 7.4897, 7.4965 (red is best) |
| Candidates after orange 30 is revealed | 761 |
| Best question then | Categorize with 37, 2.0782 bits |
| Its split across notches 0–5 | 9, 45, 126, 336, 171, 74 |
| Categorize with 30 | 1.7983 bits |
| Compare 37 with slot 2 | 0.8571 bits (214 yes, 547 no) |

Two rule checks on the hand 17, 23, 29, 35, 46: categorizing 37 gives notch 4, and comparing 37 with 23 gives yes.

### Properties, on random seeds and random legal play

- A player’s true hand is always among their candidates.
- All 60 tiles are always accounted for exactly once.
- Swapping a player’s hidden tile with a supply tile that yields the same public information leaves their `PlayerView` deeply equal.
- Replaying seed, config and actions gives an identical state.
- Every legal action succeeds and every illegal one is rejected without changing state.
- Every game with bots declaring ends with exactly one winner.
- Expected candidates after a question, computed from the split, match a brute-force calculation.
- Any player still in the game can declare in every phase before the game ends, on every player’s turn. In particular, after another player’s reveal and before that player’s question, a correct declaration wins at once.
- A wrong declaration on someone else’s turn leaves that turn where it was, unless it ends the game.
- Once the last supply tile is revealed, every remaining player has exactly one candidate.
- Every puzzle has exactly one hand that fits, and its view never contains that hand.
- A rejected declaration changes nothing. After an accepted wrong one, every other player’s true hand is still among their candidates.

### Table companion

- Play random simulated games and feed one player’s observations to `tableView`. After every event, the result deeply equals that player’s `viewFor`, leaving out `myHand`, which the companion cannot know.
- Replacing every opponent question with `null` leaves the user’s candidates unchanged.
- An opponent’s “at most” count is never below their true count, with or without recorded questions.
- Removing an event and adding it back gives the same view.
- Changing one of the user’s clues so that no hand fits triggers the warning, and the changed clue is among those listed.

### Benchmarks

Run as a separate script, not in the normal test run. Nobody declares. Record the round in which seat 0, who moves first, is down to one candidate by the end of a turn. Include other players’ turns in the same round. Average over 20,000 seeds; each result should be within 0.05.

| Seat 0 | Other seats | 2 players | 3 players | 4 players |
| --- | --- | --- | --- | --- |
| Easy | Easy | 8.37 | 7.03 | 5.72 |
| Medium | Medium | 6.69 | 5.77 | 4.87 |
| Hard | Medium | 6.24 | 5.35 | 4.50 |

Stop each game after 13 rounds, or when the supply runs out. At Easy with two players, about 0.4% are still unsolved then; leave those out of the average.

With declaring on and the starting seat rotated, one Hard bot should win about 60%, 43% and 34% of games against Medium bots at 2, 3 and 4 players (± 2 points).

These figures come from a separate C simulation of the same rules. If one is off, suspect the new code first, but check the harness matches this description.

## Build order

One pull request per step, stacked, each reviewable alone and passing its tests before the next starts.

1. **Rules engine:** tiles, generator, setup, actions, views, property tests. No UI.
2. **Inference:** candidates and scoring, with the worked example.
3. **Bots:** three levels and the benchmark script.
4. **Playable game:** Setup and Game screens, manual notepad, declaring at any time, save and resume. Assist is Off only.
5. **Assist:** Bookkeeping, Deductions with explanations, then Coach. Split into two pull requests if large.
6. **Table companion: event log, setup, turn entry, corrections, opponent counts.**
7. **Review and polish:** review screen for both modes as its own pull request, then accessibility pass, tablet and desktop scaling, animation, first-game tutorial.

Build the whole stack without stopping. The step 4 pull request is the point to check out for a playtest on a phone.

## Decisions

Settled choices should not be reopened during implementation. For open ones, use the default.

| Decision | Choice | State |
| --- | --- | --- |
| App name | Quinque | Settled |
| Human and bot both ready to declare | Human gets first chance; Relaxed pacing by default, Live as an option | Settled |
| Unused tile after a wrong guess mid-turn | Stays in the pool | Settled |
| What a wrong guess reveals | The numbers named, and only that the guess was wrong | Settled |
| Opponents’ wrong guesses in the companion | Ask each time whether to trust them | Settled |
| Who goes first | Chosen before every game, preset to Random. The companion has no preset, because the table has already decided | Settled |
| Build order | Solo game before the table companion | Settled |
| Easy bots that miss deductions | Not in v1; decide after a playtest | Open |
| Assist level for a first game | Bookkeeping | Open |
| Hosting | Static build only; no host chosen | Open |
