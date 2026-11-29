import type { Outcome, PageRead, Quantity, Tone } from '@spwn/extension';

/**
 * What the engine says of itself, as the desktop needs it: one state of a closed list, each with the facts the
 * engine gave and no sentence. `absent` carries where nobody answered, when the app knows it; `judging` is an
 * engine that answers and has not said yet whether the app can read it; `incompatible` carries which side is the
 * older and `reads`, the revision of the engine's state this build reads; `demo` is no engine at all, a world
 * written for a demonstration, which the window says so nothing of it is taken for a real Mac.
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
    | { readonly state: 'demo' }
    | { readonly state: 'judging' }
    | { readonly state: 'running'; readonly version: string }
    | { readonly state: 'stopped' };

/**
 * What the owner answered before a call was made: nothing was asked; `yes`; or the `name` typed, which the engine
 * holds against the name of what the call is made on.
 */
export type Confirmed =
    | { readonly kind: 'name'; readonly name: string }
    | { readonly kind: 'none' }
    | { readonly kind: 'yes' };

/**
 * One call of the program, as its command line names it, `machines.create`: what it is made on as `target`, its
 * `arguments`, each by the name of its option, and what the owner `confirmed` first.
 */
export type Call = {
    readonly arguments: Readonly<Record<string, string>>;
    readonly call: string;
    readonly confirmed: Confirmed;
    readonly target: string | undefined;
};

/**
 * The engine the desktop asks: it is followed, and says its line again each time it changes; its navigation is
 * followed the same way, said once at first and again each time a machine comes or goes; a page is read by the
 * name its entry opens and under what is `asked` of it, answered once at first, before `read` returns, and again
 * each time what it holds changes. Reading asks the engine for nothing it would do: no page is a gesture. A call a
 * document declares is made by `act`, which answers later what it became, and never throws.
 */
export type Engine = {
    readonly act: (call: Call) => Promise<Outcome>;
    readonly follow: (heard: (line: EngineLine) => void) => () => void;
    readonly navigate: (heard: (navigation: Navigation) => void) => () => void;
    readonly read: (page: string, asked: Asked, heard: (read: PageRead) => void) => () => void;
};

/**
 * What an extension of the program contributes to the desktop, as the list of the program gives it: its `name`,
 * whether it is an `outline`, the `space` it adds to, the `title` its entry is read by, and the names of the
 * `checks`, the `glances` and the `histories` it declares, which an engine answers. Its page is named
 * `<space>/<name>`.
 */
export type Contribution = {
    readonly checks: readonly string[];
    readonly glances: readonly string[];
    readonly histories: readonly string[];
    readonly name: string;
    readonly outline: boolean;
    readonly space: Space;
    readonly title: string;
};
