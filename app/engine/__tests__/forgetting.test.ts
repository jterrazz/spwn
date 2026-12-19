import { forgetRoot } from '@spwn/core/engine/engine';
import { realKernel } from '@spwn/core/engine/system';
import { background } from '@spwn/core/kernel/confirmation/context';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

import { Process } from '../engine.ts';
import { forgetting } from '../forgetting.ts';
import { unplaced } from '../modes.ts';
import { cleared, real, short } from './__setup__/ground.ts';

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

afterEach(() => {
    cleared();
});

describe('forgetting', () => {
    test('the start runs no sudo where no face names the program that asks the owner, and gives the rights back once when it is handed how', async () => {
        // Given - what the engine hands its start where no face asks, and a way to give the rights back that counts its runs
        const runs: (typeof kernel)[] = [];
        const counted = async (given: typeof kernel): Promise<void> => {
            runs.push(given);
            await Promise.resolve();
        };

        // When - the start gives the rights back with each
        const today = await forgetting(forgetRoot(''), kernel);
        const handed = await forgetting(counted, kernel);

        // Then - nothing runs where no face asks; once with a way handed
        expect([today, handed, runs.length]).toStrictEqual([false, true, 1]);
    });

    test('testTheEngineGivesBackTheRightsOnceWhenItStarts', async () => {
        // Given - an engine with no place, handed a way to give the rights back, then one that cannot give them back
        const home = short();
        let forgot = 0;
        const kept = unplaced.of('the rights were kept');
        const placeless = await new Process({
            calls: [],
            forget: async () => {
                forgot += 1;
                await Promise.resolve();
            },
            home,
            state: '',
        }).run(background());
        const refused = await new Process({
            calls: [],
            forget: async () => {
                await Promise.reject(kept);
            },
            home,
            state: join(home, '.local', 'state', 'spwn-next'),
            system: real,
        }).run(background());

        // Then - it forgot once before it was refused its place, and a right kept refuses it before it makes anything
        expect([forgot, placeless?.mode.code, refused, readdirSync(home)]).toStrictEqual([
            1,
            unplaced.code,
            kept,
            [],
        ]);
    });
});
