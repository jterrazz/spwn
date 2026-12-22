import { unkept, useFolder } from '@spwn/core/engine/engine/contract/use';
import type { createSystem, realKernel } from '@spwn/core/engine/system';
import { join } from 'node:path';

import type { Uses } from '../../../application/gateway/uses.ts';
import { gone, named } from '../terminal/session.ts';
import { Folder } from './uses.ts';
import type { Files } from './uses.ts';

// value: what the choices of the terminals are composed on: the home and the folder of this channel's state, empty
// with no home, the door on that home, the kernel that looks at a path, and the system that says the session.
type Given = {
    readonly files?: () => Promise<Files>;
    readonly home: string;
    readonly kernel: Pick<ReturnType<typeof realKernel>, 'boot' | 'named'>;
    readonly state: string;
    readonly system: ReturnType<typeof createSystem>;
};

// invariant: the door on the home is opened once, when a command first needs it, through the engine's when it stands.
export function doorOn({ home, state, system }: Omit<Given, 'files' | 'kernel'>): () => Promise<Files> {
    let held: Promise<Files> | undefined;
    const opened = async (): Promise<Files> => {
        const told = (await system.standing(state, home)) ?? (await system.opened(state, home));
        if ('refused' in told) {
            throw new Error(told.refused);
        }
        return await told.local.files(home);
    };
    return async () => await (held ??= opened());
}

// invariant: the terminal this process runs in is named once, when a command first needs its choice, by the session
// the system says; a session that cannot be read is a choice that cannot be, never This Mac.
function terminalOf({ system }: Given): () => Promise<string> {
    let read: Promise<string> | undefined;
    return async () => {
        read ??= named('', system.sessions);
        try {
            return await read;
        } catch (error) {
            throw unkept.because('', error);
        }
    };
}

// invariant: whether a terminal ever chose is looked at with nothing opened, so a command of a home where none did
// loads no door and makes nothing. The folder of the state is made only by a choice that is written, as the engine
// makes it, and a folder that refuses, or anything else in its place, refuses the command.
export function choicesOf(given: Given): {
    readonly terminal: () => Promise<string>;
    readonly uses: Uses;
} {
    const { files = doorOn(given), home, kernel, state, system } = given;
    return {
        terminal: terminalOf(given),
        uses: new Folder({
            chosen: async () => {
                const folder = join(state, useFolder);
                const looked = await kernel.boot.lstat(folder);
                if (!('value' in looked)) {
                    return kernel.named(looked.errno) !== 'ENOENT';
                }
                if (looked.value.kind !== 'folder') {
                    throw unkept.because(folder, new Error('it is no folder'));
                }
                return true;
            },
            gone: gone(system.sessions),
            home,
            open: files,
            state,
        }),
    };
}
