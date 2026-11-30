/**
 * The system the desktop app runs on, as the app needs it: its name, which the window says; `drawn`, which tells
 * the shell the window has something to read, so it is shown; and what the app keeps of its own between two
 * launches, one text `keep` writes and `kept` reads back, held by the app itself and never by the engine; and what
 * Find is opened on at the start, `sought`, when the launch asks for it.
 */
export type Shell = {
    readonly drawn: () => void;
    readonly keep: (text: string) => void;
    readonly kept: () => string | undefined;
    readonly sought?: string;
    readonly system: 'linux' | 'macos';
};
