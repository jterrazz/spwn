import { declare } from '@spwn/core/kernel/configuration/configuration';
import type { Section } from '@spwn/core/kernel/configuration/configuration';

// value: the section of the configuration the command line reads, from the file of the project alone: the program
// `open` runs to start the desktop app (plan amendment 121 (c)).
export const cliSection = declare('cli', 'How the command line starts the desktop app.', {
    desktop: {
        default: '/usr/bin/open',
        help: "the program open runs, by its path from the root, to start the desktop app, handed the words of macOS's open",
        json: 'desktop',
        kind: 'text',
    },
});

// value: the sections the faces of the program declare, resolved beside the engine's own.
export const faces: readonly Section[] = [cliSection];
