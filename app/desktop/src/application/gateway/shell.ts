/**
 * What the Guide checks of the Mac the desktop runs on, as its process reads it: whether its chip is Apple silicon,
 * which every machine needs, and how many bytes are free on the disk of its home, where the machines are kept.
 */
export type Mac = {
    readonly chip: 'apple' | 'other';
    readonly free: number;
};

/** A permission of macOS the Guide and Settings say: Local Network, Open at login, Notifications and Touch ID. */
export type Permission = 'local-network' | 'login' | 'notifications' | 'touch-id';

/** What macOS said of a permission: granted, denied, never asked, or nothing it could be read from. */
export type Granting = 'denied' | 'granted' | 'not-asked' | 'unread';

/** Each permission as the process read it of macOS, for the bundle id of the app: a grant to an earlier build counts. */
export type Permissions = Readonly<Record<Permission, Granting>>;

/** What reaching a machine from the window became: done, or refused in the words of the process that refused it. */
export type Reached =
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
 * The system the desktop app runs on, as the app needs it: its name, which the window says; `drawn`, which tells
 * the shell the window has something to read, so it is shown; and what the app keeps of its own between two
 * launches, one text `keep` writes and `kept` reads back, held by the app itself and never by the engine; what
 * Find is opened on at the start, `sought`, when the launch asks for it; `allow`, which has the system ask the
 * owner whether the app may post notifications, called only when the owner presses Allow for them; and the `mac`
 * the process read at the launch, none when it read nothing; and `permissions`, which reads macOS again each time it
 * is called, none where nothing can be read. A machine is reached through the bundle's own command line: `terminal`
 * opens Terminal on it, `machines ssh`, and `exec` runs one command there by its words, `machines exec`; neither is
 * there where no process can reach a machine (plan amendment 140 (c)).
 */
export type Shell = {
    readonly allow: () => void;
    readonly drawn: () => void;
    readonly exec?: (machine: string, command: readonly string[]) => Promise<Ran>;
    readonly terminal?: (machine: string) => Promise<Reached>;
    readonly keep: (text: string) => void;
    readonly kept: () => string | undefined;
    readonly mac?: Mac;
    readonly permissions?: () => Promise<Permissions | undefined>;
    readonly sought?: string;
    readonly system: 'linux' | 'macos';
};
