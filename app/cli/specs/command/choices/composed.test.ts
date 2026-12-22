import { unkept } from '@spwn/core/engine/engine/contract/use';
import { createSystem, realKernel } from '@spwn/core/engine/system';
import { from } from '@spwn/core/kernel/failure/mode';
import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';

import { choicesOf } from '../../../infrastructure/outbound/uses/composed.ts';
import { cleared, folder } from '../__setup__/files.ts';

afterEach(cleared);

const kernel = realKernel((code) => {
    throw new Error(`the process was asked to end with ${String(code)}`);
});

// value: the choices of a home as the command line composes them, over what stands where their folder goes.
function over(placed: (use: string) => void, told: Partial<typeof kernel.boot> = {}) {
    const home = folder();
    const state = join(home, '.local', 'state', 'spwn-next');
    mkdirSync(state, { mode: 0o700, recursive: true });
    placed(join(state, 'use'));
    return choicesOf({
        home,
        kernel: { boot: { ...kernel.boot, ...told }, named: kernel.named },
        state,
        system: createSystem(kernel),
    });
}

// value: a look the system refuses, and a session it does not say.
const denied = async () => await kernel.boot.lstat('/dev/null/use');
const unsaid = async () => await Promise.reject(new Error('EPERM'));

// value: what a read answered, or the code it was refused with.
async function answered(read: () => Promise<unknown>): Promise<unknown> {
    try {
        return await read();
    } catch (error) {
        return from(error).mode.code;
    }
}

// invariant: only a home whose folder of choices is not there never chose; anything else there is a choice to read, or
// one that cannot be.
describe('composed', () => {
    test('a folder of choices that is not there is the only one that never chose', async () => {
        // Given - homes whose folder is there, is not, is a file, is a link, and one the system does not look at
        const homes = [
            over((use) => {
                mkdirSync(use);
            }),
            over(() => undefined),
            over((use) => {
                writeFileSync(use, '');
            }),
            over((use) => {
                symlinkSync('/tmp', use);
            }),
            over(() => undefined, { lstat: denied }),
        ];

        // When - each is asked whether a terminal ever chose
        const told = [];
        for (const { uses } of homes) {
            told.push(await answered(uses.chosen));
        }

        // Then - one never did, and nothing else reads so
        expect(told).toStrictEqual([true, false, unkept.code, unkept.code, true]);
    });

    test('a terminal whose session cannot be read is refused, never one that chose nothing', async () => {
        // Given - a system that does not say the session
        const system = createSystem(kernel);
        const { terminal } = choicesOf({
            home: folder(),
            kernel,
            state: folder(),
            system: {
                ...system,
                sessions: { ...system.sessions, booted: system.sessions.booted, here: unsaid },
            },
        });

        // When - the terminal is named
        const told = await answered(terminal);

        // Then - it is refused
        expect(told).toBe(unkept.code);
    });
});
