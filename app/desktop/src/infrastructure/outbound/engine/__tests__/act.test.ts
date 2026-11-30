import { describe, expect, test } from 'vitest';

import { nextEngine } from '../engine.ts';
import type { Heard, Timer, Transport, Word } from '../watched.ts';

// value: one call asked of the engine, with its word, held until a proof tells it what to say.
type Held = { call: string; tell: (heard: Heard) => void; word: undefined | Word };

// value: an engine whose every call is held until a proof tells it what to say, on a clock that never moves.
function bench(): { readonly asked: Held[]; readonly timer: Timer; readonly transport: Transport } {
    const asked: Held[] = [];
    return {
        asked,
        timer: { after: () => () => undefined },
        transport: (call, _input, tell, word) => {
            asked.push({ call, tell, word });
            return () => undefined;
        },
    };
}

function line(value: unknown): Heard {
    return { kind: 'line', line: JSON.stringify(value) };
}

describe('nextEngine act', () => {
    test('a name typed for a call made on nothing named is its argument and its word, and a sign-in says the link and the code it printed', async () => {
        // Given - a move whose plugin's name was typed in its sheet, and a sign-in on a machine
        const on = bench();
        const engine = nextEngine(on.transport, on.timer, () => undefined);
        const moved = engine.act({
            arguments: { machine: 'dev', plugin: 'npm' },
            call: 'storage.move',
            confirmed: { kind: 'name', name: 'npm' },
        });
        const signed = engine.act({
            arguments: { service: 'gh' },
            call: 'accounts.sign-in',
            confirmed: { kind: 'none' },
            target: 'dev',
        });

        // When - the engine answers both, the sign-in with what its provider printed
        const printed = 'Open https://github.com/login/device and paste 7F3A-91C2';
        on.asked[0]?.tell(line({ answer: { machine: 'dev', plugin: 'npm' } }));
        on.asked[1]?.tell(line({ answer: { code: printed, machine: 'dev', provider: 'gh' } }));

        // Then - the move carried the name typed as its word, for the engine to hold, and the sign-in says it whole
        expect(on.asked.map(({ call, word }) => ({ call, word }))).toStrictEqual([
            { call: 'storage.move', word: { typed: 'npm' } },
            { call: 'accounts.sign-in', word: { target: 'dev' } },
        ]);
        await expect(Promise.all([moved, signed])).resolves.toStrictEqual([
            { says: 'storage.move: done', state: 'done' },
            { says: `accounts.sign-in on dev: ${printed}`, state: 'done' },
        ]);
    });

    test('allow for the notifications reaches the ask of the process and never the engine; another permission is the engine asked', async () => {
        // Given - the engine of this tree, and the ask of the process counted
        const on = bench();
        let asks = 0;
        const engine = nextEngine(on.transport, on.timer, () => {
            asks += 1;
        });

        // When - Allow is pressed for the notifications, then Open System Settings for the local network
        const allowed = await engine.act({
            arguments: {},
            call: 'permissions.ask',
            confirmed: { kind: 'none' },
            target: 'Notifications',
        });
        void engine.act({
            arguments: {},
            call: 'permissions.ask',
            confirmed: { kind: 'none' },
            target: 'Local Network',
        });

        // Then - the process asked macOS once, and the engine was asked only for the other permission
        expect(asks).toBe(1);
        expect(allowed).toStrictEqual({
            says: 'macOS asks you now whether Spwn Next may post notifications',
            state: 'done',
        });
        expect(on.asked.map((each) => [each.call, each.word?.target])).toStrictEqual([
            ['permissions.ask', 'Local Network'],
        ]);
    });
});
