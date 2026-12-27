export type Tile = number; // 1..60
export type Color = 0 | 1 | 2 | 3 | 4;
export type Slot = 0 | 1 | 2 | 3 | 4;
export type Notch = 0 | 1 | 2 | 3 | 4 | 5;
export type PlayerId = 0 | 1 | 2 | 3;
export type PlayerCount = 2 | 3 | 4;
/** One entry per color or per slot. Looking one up by Color or Slot always finds it. */
export type Five<T> = readonly [T, T, T, T, T];
export type Hand = Five<Tile>; // ascending

export type Question =
  | { kind: 'categorize'; tile: Tile }
  | { kind: 'compare'; tile: Tile; slot: Slot };

export type Clue =
  | { kind: 'categorize'; tile: Tile; notch: Notch }
  | { kind: 'compare'; tile: Tile; slot: Slot; same: boolean }
  | { kind: 'unknown'; tile: Tile }; // companion only: an opponent's unrecorded question

export type RevealAction = { type: 'reveal'; player: PlayerId; color: Color };
export type AskAction = { type: 'ask'; player: PlayerId; question: Question };
export type DeclareAction = { type: 'declare'; player: PlayerId; numbers: Hand };
export type Action = RevealAction | AskAction | DeclareAction;

export type Phase = 'reveal' | 'ask' | 'over';

export interface PlayerView {
  readonly me: PlayerId;
  readonly phase: Phase;
  readonly toAct: PlayerId | null;
  readonly myColors: Five<Color>; // by slot, no numbers
  readonly others: readonly { readonly id: PlayerId; readonly hand: Hand }[];
  readonly clues: Readonly<Record<number, readonly Clue[]>>; // by player, all public
  readonly pool: readonly Tile[];
  readonly supplyCounts: Five<number>; // by color
  readonly eliminated: readonly PlayerId[];
  readonly wrongGuesses: readonly { readonly player: PlayerId; readonly numbers: Hand }[];
  readonly myHand: Hand | null; // null until I am eliminated or the game is over
  readonly winner: PlayerId | null;
}
