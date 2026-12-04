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

/**
 * The system the desktop app runs on, as the app needs it: its name, which the window says; `drawn`, which tells
 * the shell the window has something to read, so it is shown; and what the app keeps of its own between two
 * launches, one text `keep` writes and `kept` reads back, held by the app itself and never by the engine; what
 * Find is opened on at the start, `sought`, when the launch asks for it; `allow`, which has the system ask the
 * owner whether the app may post notifications, called only when the owner presses Allow for them; and the `mac`
 * the process read at the launch, none when it read nothing; and `permissions`, which reads macOS again each time it
 * is called, none where nothing can be read; and `refused`, what the engine the app started said last before it
 * ended on its own, the refusal of its start, none while it runs or where nothing is read.
 */
export type Shell = {
    readonly allow: () => void;
    readonly drawn: () => void;
    readonly keep: (text: string) => void;
    readonly kept: () => string | undefined;
    readonly mac?: Mac;
    readonly permissions?: () => Promise<Permissions | undefined>;
    readonly refused?: () => Promise<string | undefined>;
    readonly sought?: string;
    readonly system: 'linux' | 'macos';
};
