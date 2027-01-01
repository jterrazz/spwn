// invariant: each `Spwn` that stands as a word of a sentence becomes the name of the app the window is drawn in.
export function named(text: string, app: string): string {
    return text.replaceAll(/\bSpwn\b/gv, app);
}

/**
 * What the Guide checks of the Mac the desktop runs on, as its process reads it: whether its chip is Apple silicon,
 * which every machine needs, how many bytes are free on the disk of its home, where the machines are kept, and the
 * name macOS says of it, which the name step proposes; none where macOS says none.
 */
export type Mac = {
    readonly chip: 'apple' | 'other';
    readonly free: number;
    readonly name?: string;
};

/** A permission macOS gives a read of, which the Guide and Settings say: Open at login, Notifications and Touch ID. */
export type Permission = 'login' | 'notifications' | 'touch-id';

/**
 * What macOS said of a permission: granted, denied, never asked, not on this Mac at all (Touch ID where it has no
 * sensor), or nothing it could be read from.
 */
export type Granting = 'denied' | 'granted' | 'not-asked' | 'unavailable' | 'unread';

/** Each permission as the process read it of macOS, for the bundle id of the app: a grant to an earlier build counts. */
export type Granted = Readonly<Record<Permission, Granting>>;

// value: Local Network, of which macOS gives no read, as the last ask of the app found it: its datagram left,
// value: `allowed`; macOS held the first ask of this launch to its end, whose prompt may still be up, `not-yet`; it
// value: held a later one, or the datagram failed another way, `refused-or-unreachable`; no ask yet, `untried`; or an
// value: answer nothing can be read from, `unread`.
export type Reached = 'allowed' | 'not-yet' | 'refused-or-unreachable' | 'unread' | 'untried';

/** The permissions the Guide and Settings say: each read of macOS, and Local Network as the last try found it. */
export type Permissions = Granted & { readonly 'local-network': Reached };

/** What an earlier launch last found of Local Network, and when, where it was dated. */
export type Known = { readonly at?: number; readonly found: Reached };

// value: Local Network as the process asks it: `reach` sends one datagram from the app to the group of mDNS, which
// value: has macOS show its prompt the first time, waits for the owner's answer for a bounded time, and answers what it
// value: found, one ask in flight at a time; `last` is what the last ask of this launch found, `untried` before any;
// value: `open` opens System Settings on Privacy & Security, whose list of Local Network has no address of its own;
// value: `known` is what an earlier launch last found, none once this one was answered.
export type Network = {
    readonly known?: () => Known | undefined;
    readonly last: () => Reached;
    readonly open: () => void;
    readonly reach: () => Promise<Reached>;
};

/**
 * What a press of the switch Open at login became: switched, with the state macOS then holds of the app's login item,
 * or refused in macOS's words.
 */
export type Switched =
    | { readonly login: Granting; readonly state: 'switched' }
    | { readonly state: 'refused'; readonly why: string };

// value: what the owner chose of the app itself: its icon in the menu bar, and each kind of notice, a long action that
// value: ended and a need that appeared.
export const CHOICES = ['menu-bar', 'act-ended', 'need'] as const;
export type Choice = (typeof CHOICES)[number];
export type Chosen = Readonly<Record<Choice, boolean>>;

// value: the choices as the process keeps them: read, and one set, each answering what is then kept; none when nothing
// value: could be read.
export type Choices = {
    readonly choose: (choice: Choice, on: boolean) => Promise<Chosen | undefined>;
    readonly read: () => Promise<Chosen | undefined>;
};

// value: what a notice of macOS speaks of: an act that ended, or a need, on a `machine` where it names one.
export const NOTICED = ['act-ended', 'need'] as const;
export type Noticed = { readonly kind: (typeof NOTICED)[number]; readonly machine?: string };

/**
 * What a press of Open folder became: a folder opened, under the `name` the engine gave it; nothing chosen, `cancelled`;
 * or refused, in words.
 */
export type FolderOpened =
    | { readonly name: string; readonly state: 'opened' }
    | { readonly state: 'cancelled' }
    | { readonly state: 'refused'; readonly why: string };

/** What a terminal opened on a machine became: done, or refused in the words of the process that refused it. */
export type Opened =
    | { readonly state: 'done' }
    | { readonly state: 'refused'; readonly why: string };

/**
 * One command run on a machine, as the process of the desktop ran it through the bundle's command line: its `exit`,
 * none when it was ended or ended by a signal, what it wrote, `output`, and what it `said` of itself, whether either
 * was `cut` at the most the process keeps, and whether it was `ended` for outlasting its time; or refused before it ran.
 */
export type Ran =
    | {
          readonly cut: boolean;
          readonly ended: boolean;
          readonly exit?: number;
          readonly output: string;
          readonly said: string;
          readonly state: 'ran';
      }
    | { readonly state: 'refused'; readonly why: string };

/**
 * Why the engine the app started is not running: what it `said`, the refusal of its start in its own words, and
 * `fresh` when the process read, by the refusal's code, that a fresh memory repairs it.
 */
export type Refusal = { readonly fresh?: true; readonly said: string };

/**
 * What the owner's yes to start with a fresh memory became: the memory set `aside`, under the name it took beside
 * itself, and the engine started again; or refused, in the words of the process, and nothing moved.
 */
export type Freshened =
    | { readonly aside: string; readonly state: 'aside' }
    | { readonly state: 'refused'; readonly why: string };

/**
 * Where the window keeps the last list of machines it drew, one text, for the next opening: only for the `build` that
 * wrote it, written when a machine of it changes; and `closing` hears the page go, when it is dated a last time.
 */
export type Picture = {
    readonly build: string;
    readonly closing: (then: () => void) => () => void;
    readonly keep: (text: string) => void;
    readonly kept: () => string | undefined;
};

/**
 * The system the desktop app runs on, as the app needs it: its name, which the window says; `drawn`, which tells
 * the shell the window has something to read, so it is shown; and what the app keeps of its own between two
 * launches, one text `keep` writes and `kept` reads back, held by the app itself and never by the engine; what
 * Find is opened on at the start, `sought`, when the launch asks for it; `allow`, which has the system ask the
 * owner whether the app may post notifications, called only when the owner presses Allow for them; and the `mac`
 * the process read at the launch, none when it read nothing; and `permissions`, which reads macOS again each time it
 * is called, none where nothing can be read; `network`, which tries Local Network; `focused`, which hears each
 * time the window comes back to the front, until it is stopped; `refused`, what the engine the app started said
 * last before it ended on its own, the refusal of its start, none while it runs or where nothing is
 * read; and `fresh`, which sets the memory the engine refused as one of another shape aside, never deleted, and
 * starts the engine again, called only on the owner's yes, and there only where a process holds an engine. A machine
 * is reached through the bundle's own command line: `terminal` opens Terminal on it, `machines ssh`, and `exec` runs
 * one command there by its words, `machines exec`; `signIn` opens Terminal on the sign-in of a service there, by the
 * machine and the key of the service alone, and never says that anyone signed in; `page` opens the page a sign-in
 * waits at in the browser, and no other; none of them is there where no process can reach a machine.
 * `openFolder` shows the system's own folder panel and has the engine open the folder the owner chooses there: the
 * window never hands a path; it is there only where a process has such a panel.
 * `editFile` opens a file of the Library in the text editor of the system, by its name alone: the process asks the engine
 * where it is, and the window never hands a path; it is there only where a process can open one.
 * `login` registers the app to open at login, or unregisters it, only when the owner presses
 * its switch; it is there only where a process holds a login item. `quitting` hears each Quit Spwn that waits because
 * operations run, with their labels, and `quit` is the owner's yes to quit anyway, which cancels them; both are there
 * only where a process holds the engine. `noticed` hears each notice of the app the owner clicked, the one that opened
 * the window among them, and `notify` has macOS ask for the notifications, then has the engine told his answer; both are
 * there only where a process posts them. `choices` are what the owner chose of the app itself,
 * there only where a process keeps them. `app` is the name of the app the window says, Tauri's
 * product name as its process gives it, so each channel's window names itself; every shell names one, and no part of
 * the window says a name of its own in its place.
 */
export type Shell = {
    readonly app: string;
    // value: there only where the app says which build it is.
    readonly picture?: Picture;
    readonly quit?: () => void;
    readonly quitting?: (heard: (running: readonly string[]) => void) => () => void;
    readonly allow: () => void;
    readonly choices?: Choices;
    readonly drawn: () => void;
    readonly editFile?: (file: string) => Promise<Opened>;
    readonly exec?: (machine: string, command: readonly string[]) => Promise<Ran>;
    readonly focused?: (heard: () => void) => () => void;
    readonly fresh?: () => Promise<Freshened>;
    readonly keep: (text: string) => void;
    readonly kept: () => string | undefined;
    readonly login?: (on: boolean) => Promise<Switched>;
    readonly mac?: Mac;
    readonly network?: Network;
    readonly noticed?: (heard: (about: Noticed) => void) => () => void;
    readonly notify?: () => void;
    // value: opens the list of System Settings where the owner turns the notifications on once macOS refused.
    readonly notifyPane?: () => void;
    readonly openFolder?: () => Promise<FolderOpened>;
    readonly page?: (address: string) => Promise<Opened>;
    readonly permissions?: () => Promise<Granted | undefined>;
    readonly refused?: () => Promise<Refusal | undefined>;
    readonly signIn?: (machine: string, service: string) => Promise<Opened>;
    readonly sought?: string;
    readonly system: 'linux' | 'macos';
    readonly terminal?: (machine: string) => Promise<Opened>;
    readonly version?: string;
};
