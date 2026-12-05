import type {
    Asked,
    CallLine,
    Icon,
    ListedPage,
    Navigation,
    Outcome,
    PageRead,
} from '@spwn/core/extension/display';

/** The three spaces the window draws: the Machine space, and the two it shows as coming. */
export type Space = 'agent' | 'machine' | 'os';

/**
 * What the engine says of itself, as the desktop needs it: one state of a closed list, each with the facts the
 * engine gave. `absent` carries where nobody answered, when the app knows it, and `unplaced`, why the app started no
 * engine, when it says so; `judging` is an engine that answers
 * and has not said yet whether the app can read it; `incompatible` is the engine's verdict that the app cannot,
 * `said` in the engine's own sentence, which names the older side and what to update; `running` carries the version
 * the engine answered, absent from an engine that answers none; `demo` is no engine at all, pages
 * written for a demonstration, which the window says so nothing of it is taken for a real Mac.
 */
export type EngineLine =
    | { readonly at: string | undefined; readonly state: 'absent'; readonly unplaced?: string }
    | { readonly said: string; readonly state: 'incompatible' }
    | { readonly said: string; readonly state: 'unread' }
    | { readonly state: 'connecting' }
    | { readonly state: 'demo' }
    | { readonly state: 'judging' }
    | { readonly state: 'running'; readonly version?: string }
    | { readonly state: 'stopped' };

/**
 * What the owner answered before a call was made: nothing was asked; `yes`; or the `name` typed, which the engine
 * holds against the name of what the call is made on, or, for a call made on nothing named, which the call carries
 * as the value of the input it asked; beside it, what was typed `also` in the further fields its sheet asks, by input.
 */
export type Confirmed =
    | {
          readonly also?: Readonly<Record<string, string>>;
          readonly kind: 'name';
          readonly name: string;
      }
    | { readonly kind: 'none' }
    | { readonly kind: 'yes' };

/**
 * What a call became, as the window says it: the outcome of the extension API, or a refusal that names the `field`
 * of its sheet it is about, by the input that field fills.
 */
export type Acted =
    | Outcome
    | { readonly field: string; readonly state: 'refused'; readonly why: string };

/** One call of the program, as `@spwn/extension` declares it, with what the owner `confirmed` first. */
export type Call = CallLine & { readonly confirmed: Confirmed };

/**
 * One step of a plan, as the engine says it before the word is given: what it `does`, in the words the owner approves,
 * whether it runs as `root`, the files it `writes`, and, for a step that cannot say them, why it is `unknown`.
 */
export type Step = {
    readonly does: string;
    readonly root: boolean;
    readonly unknown?: string;
    readonly writes: readonly string[];
};

/**
 * What the engine answered of the plan a call would carry: its steps, in their order, and the `digest` that names
 * them, which the call hands back so the engine runs that plan or nothing; or why it was refused.
 */
export type Planned =
    | { readonly digest: string; readonly state: 'planned'; readonly steps: readonly Step[] }
    | { readonly state: 'refused'; readonly why: string };

/**
 * The engine the desktop asks: it is followed, and says its line again each time it changes; its navigation is
 * `navigation.read`, followed the same way, said once at first and again each time a machine comes or goes; the
 * pages it can read are `pages.list`, each with the line it reads where it is not open; a page is `pages.read`, by
 * the name its entry opens and under what is `asked` of it, answered once at first, before `read` returns, and
 * again each time what it holds changes. Reading asks the engine for nothing it would do: no page is a gesture. A
 * call a document declares is made by `act`, which answers later what it became, and never throws. The plan a call
 * would carry is read once by `plan`, a read with no word, before that call's word is asked; it never throws either.
 */
export type Engine = {
    readonly act: (call: Call) => Promise<Acted>;
    readonly follow: (heard: (line: EngineLine) => void) => () => void;
    readonly list: (heard: (pages: readonly ListedPage[]) => void) => () => void;
    readonly navigate: (heard: (navigation: Navigation<Space>) => void) => () => void;
    readonly plan: (call: CallLine) => Promise<Planned>;
    readonly read: (page: string, asked: Asked, heard: (read: PageRead) => void) => () => void;
};

/**
 * One thing a field of a sheet may be given, of those the engine listed: the `value` the call carries, and the `label`
 * it is read by.
 */
export type Choice = { readonly label: string; readonly value: string };

/**
 * What a field of a sheet is chosen from, by the call and the input it fills: `heard` is told the choices the engine
 * listed, or none when they could not be read; what it returns hangs the asking up. A field no engine lists for is
 * typed.
 */
export type Choices = (
    call: string,
    input: string,
    heard: (choices: readonly Choice[] | undefined) => void,
) => () => void;

/** An engine that also lists what a field of a sheet is chosen from; none lists nothing, and its fields are typed. */
export type Chooses = { readonly choices?: Choices };

/**
 * One image the engine knows, as `images.list` answers it: its `name`, the `system` its machines run, and its `state`
 * on this Mac, `here` at the digest this build pins, `older` at another, `absent`, or `fetching` while the engine
 * fetches it.
 */
export type Image = {
    readonly name: string;
    readonly state: 'absent' | 'fetching' | 'here' | 'older';
    readonly system: string;
};

/**
 * The stage of New machine made of an image this Mac does not hold: its `image` fetched first, then its `machine` made
 * of it; `step` says which of the two runs now.
 */
export type Staged = {
    readonly image: string;
    readonly machine: string;
    readonly step: 'fetch' | 'make';
};

/**
 * An engine that says the stage of a call made in stages: `heard` is told the one now at once, then each time it
 * changes, none once the call ended; what it returns hangs the following up.
 */
export type Stages = {
    readonly stages?: (heard: (stage: Staged | undefined) => void) => () => void;
};

/** The images asked of the engine once: `heard` is told them, or none when they could not be read. */
export type ImagesRead = (heard: (images: readonly Image[] | undefined) => void) => () => void;

/**
 * The hypervisor in use, as the engine reads its own copy: its `name`; its `trust`, `trusted` when the engine would run
 * the copy, `untrusted` when it would refuse it, `not-placed` when nothing stands at its place yet, `not-read` when the
 * engine could not read it; and the `version` its copy says, only for a copy the engine would run.
 */
export type Hypervisor = {
    readonly name: string;
    readonly trust: 'not-placed' | 'not-read' | 'trusted' | 'untrusted';
    readonly version?: string;
};

/**
 * The hypervisor asked of the engine once: `heard` is told the one the engine read, or none when it could not be read;
 * what it returns hangs the asking up, and nothing more is told.
 */
export type HypervisorRead = (heard: (shown: Hypervisor | undefined) => void) => () => void;

/** The code the engine refuses the machines with in an account whose owner made no marker of his own machines. */
export const UNMARKED = 'machine.unmarked';

/**
 * Whether this account holds the marker of the owner's own machines, as the engine said it listing them: `marked` when
 * it listed them, `unmarked` when it refused them `UNMARKED`, `why` in its own sentence.
 */
export type Marking =
    | { readonly state: 'marked' }
    | { readonly state: 'unmarked'; readonly why: string };

/**
 * The marker asked of the engine once: `heard` is told what its answer says, or none when it says neither; what it
 * returns hangs the asking up, and nothing more is told.
 */
export type MarkedRead = (heard: (marking: Marking | undefined) => void) => () => void;

/**
 * What an extension of the program contributes to the desktop, as the list of the program gives it: its `name`,
 * whether it is an `outline`, the `space` it adds to, the `title` its entry is read by, and the names of the
 * `checks` and the `histories` it declares, which an engine answers. Its page is named `<space>/<name>`, and
 * `listed` says the icon and the order its first page declares, absent when it declares none.
 */
export type Contribution = {
    readonly checks: readonly string[];
    readonly histories: readonly string[];
    readonly listed?: { readonly icon: Icon; readonly order: number };
    readonly name: string;
    readonly outline: boolean;
    readonly space: Space;
    readonly title: string;
};
