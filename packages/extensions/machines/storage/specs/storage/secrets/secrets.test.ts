import { newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import type { Extension } from '@spwn/core/extension';
import { settled } from '@spwn/test/double';

import {
    cleared,
    homed,
    laid,
    mac,
    npmHome,
    npmSettled,
    set,
} from '../../../__tests__/storage/homes.ts';
import { storage } from '../../../extension.ts';

const tokenLetters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

const modulus = 2_147_483_647;

// value: a generator of numbers below one, the same for the same seed, so a run draws its credentials again: the
// minimal standard generator of Park and Miller.
function seeded(seed: number): () => number {
    let state = (seed % (modulus - 1)) + 1;
    return () => {
        state = (state * 48_271) % modulus;
        return (state - 1) / (modulus - 1);
    };
}

function token(draw: () => number, length: number): string {
    return Array.from(
        { length },
        () => tokenLetters[Math.floor(draw() * tokenLetters.length)] ?? 'A',
    ).join('');
}

// value: one credential of each family the screen withholds, drawn anew; each issuer prefix is built by join, so no
// file holds a string a push protection reads as a token.
function credentials(draw: () => number): readonly string[] {
    return [
        ['g', 'hp_', token(draw, 36)].join(''),
        ['github', '_pat_', token(draw, 40)].join(''),
        ['sk-', 'ant-api03-', token(draw, 40)].join(''),
        ['AK', 'IA', token(draw, 16).toUpperCase()].join(''),
        ['eyJ', token(draw, 20), '.', token(draw, 30), '.', token(draw, 20)].join(''),
    ];
}

function thrice(seed: number): readonly string[] {
    const draw = seeded(seed);
    return [...credentials(draw), ...credentials(draw), ...credentials(draw)];
}

type Run = { readonly plain: string; readonly on: Machine; readonly args: readonly string[] };

// value: the runs whose output carries the credential they were handed, by their place in the list.
async function carried(runs: readonly Run[]): Promise<readonly number[]> {
    const found: number[] = [];
    for (const [at, run] of runs.entries()) {
        const [, answered, refused] = await run.on.command(...run.args);
        if (answered.includes(run.plain) || refused.includes(run.plain)) {
            found.push(at);
        }
    }
    return found;
}

function failing(e: Extension, files: Readonly<Record<string, string>>, plain: string): Machine {
    return newMachine(mac, e).homedFailing(laid(files), new Error(`the disk said ${plain}`));
}

const moving = ['storage', 'move', '--on', mac, 'npm', '--confirm', 'npm'];

const erasing = ['storage', 'erase', '--on', mac, 'npm', '--confirm', 'npm'];

// value: a move with a credential typed where the plugin is named, written in npm's settings as a place, and said by a
// disk that fails.
function moves(e: Extension, plain: string): readonly Run[] {
    const typed = ['storage', 'move', '--on', mac, plain];
    return [
        { args: [...typed, '--confirm', plain], on: homed(e, npmHome), plain },
        { args: typed, on: homed(e, npmHome), plain },
        { args: moving, on: homed(e, set(npmHome, plain)), plain },
        { args: moving, on: homed(e, set(npmHome, `/${plain}/npm`)), plain },
        { args: moving, on: homed(e, set(npmHome, ['$', '{', plain, '}/npm'].join(''))), plain },
        { args: moving, on: failing(e, npmSettled(npmHome), plain), plain },
    ];
}

// value: an erase with a credential typed where the plugin is named, and said by a disk that fails.
function erases(e: Extension, plain: string): readonly Run[] {
    const typed = ['storage', 'erase', '--on', mac, plain];
    return [
        { args: [...typed, '--confirm', plain], on: homed(e, npmHome), plain },
        { args: typed, on: homed(e, npmHome), plain },
        { args: erasing, on: failing(e, npmHome, plain), plain },
    ];
}

describe('secrets', () => {
    afterEach(settled);

    afterAll(cleared);

    test('testNoCredentialReachesTheOutputOfAMove: a credential typed as the plugin, written in the settings or said by the disk reaches no output', async () => {
        // Given - credentials of every family, three times, each typed, written in the settings and said by the disk
        const e = storage();
        const runs = thrice(20_261_201).flatMap((plain) => moves(e, plain));

        // When - each move is asked
        const found = await carried(runs);

        // Then - no output carries its credential
        expect(found).toStrictEqual([]);
    });

    test('testNoCredentialReachesTheOutputOfAnErase: a credential typed as the plugin or said by the disk reaches no output', async () => {
        // Given - credentials of every family, three times, each typed and said by the disk
        const e = storage();
        const runs = thrice(20_261_130).flatMap((plain) => erases(e, plain));

        // When - each erase is asked
        const found = await carried(runs);

        // Then - no output carries its credential
        expect(found).toStrictEqual([]);
    });
});
