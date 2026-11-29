/** The system the desktop app runs on, as the app needs it: its name, which the window says. */
export type Shell = {
    readonly system: 'linux' | 'macos';
};
