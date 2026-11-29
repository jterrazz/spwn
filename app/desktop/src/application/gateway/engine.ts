/**
 * What the engine says of itself, as the desktop needs it: one state of a closed list, each with the facts the
 * engine gave and no sentence. `absent` carries where nobody answered, when the app knows it; `judging` is an
 * engine that answers and has not said yet whether the app can read it; `incompatible` carries which side is the
 * older and `reads`, the revision of the engine's state this build reads.
 */
export type EngineLine =
    | { readonly at: string | undefined; readonly state: 'absent' }
    | {
          readonly older: 'desktop' | 'engine';
          readonly reads: number;
          readonly state: 'incompatible';
      }
    | { readonly said: string; readonly state: 'unread' }
    | { readonly state: 'connecting' }
    | { readonly state: 'judging' }
    | { readonly state: 'running'; readonly version: string }
    | { readonly state: 'stopped' };

/** The engine the desktop asks: it is followed, and says its line again each time it changes. */
export type Engine = {
    readonly follow: (heard: (line: EngineLine) => void) => () => void;
};
