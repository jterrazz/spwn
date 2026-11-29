/**
 * The system the desktop app runs on, as the app needs it: its name, which the window says, and `drawn`, which
 * tells the shell the window has something to read, so it is shown.
 */
export type Shell = {
    readonly drawn: () => void;
    readonly system: 'linux' | 'macos';
};
