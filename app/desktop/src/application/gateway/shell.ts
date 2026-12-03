/**
 * What the Guide checks of the Mac the desktop runs on, as its process reads it: whether its chip is Apple silicon,
 * which every machine needs, and how many bytes are free on the disk of its home, where the machines are kept.
 */
export type Mac = {
    readonly chip: 'apple' | 'other';
    readonly free: number;
};

/**
 * The system the desktop app runs on, as the app needs it: its name, which the window says; `drawn`, which tells
 * the shell the window has something to read, so it is shown; and what the app keeps of its own between two
 * launches, one text `keep` writes and `kept` reads back, held by the app itself and never by the engine; what
 * Find is opened on at the start, `sought`, when the launch asks for it; `allow`, which has the system ask the
 * owner whether the app may post notifications, called only when the owner presses Allow for them; and the `mac`
 * the process read at the launch, none when it read nothing.
 */
export type Shell = {
    readonly allow: () => void;
    readonly drawn: () => void;
    readonly keep: (text: string) => void;
    readonly kept: () => string | undefined;
    readonly mac?: Mac;
    readonly sought?: string;
    readonly system: 'linux' | 'macos';
};
