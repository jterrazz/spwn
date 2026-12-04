import { describe, expect, test } from 'vitest';

import { nextEngine } from '../engine.ts';
import type { Heard, Timer, Transport } from '../watched.ts';

// value: an engine whose every call is held until a proof tells it what to say, on a clock that never moves.
function held(): { readonly tells: ((heard: Heard) => void)[]; readonly transport: Transport } {
    const tells: ((heard: Heard) => void)[] = [];
    return {
        tells,
        transport: (_call, _input, tell) => {
            tells.push(tell);
            return () => undefined;
        },
    };
}

const still: Timer = { after: () => () => undefined };

function refusal(code: string, subject: string, when: string): Heard {
    return { kind: 'line', line: JSON.stringify({ failure: { code, subject, when } }) };
}

describe('refused', () => {
    test('a Mac paired from the window is refused in the window words, with no flag of the command line and no backticks', async () => {
        // Given - three pairings the engine refuses: a key that is no key, a name it does not take, and a key it holds
        const on = held();
        const engine = nextEngine(on.transport, still);
        const pairs = ['qa-mac', 'Mini Two', 'mini'].map(
            async (name) =>
                await engine.act({
                    arguments: { key: 'ssh-ed25519 AAAA', name },
                    call: 'devices.pair',
                    confirmed: { kind: 'name', name },
                }),
        );

        // When - the engine refuses each in its command line's sentence
        on.tells[0]?.(
            refusal(
                'device.bad-key',
                'qa-mac',
                'what --key holds is not a public key line Spwn pairs by, `ecdsa-sha2-nistp256` or `ssh-ed25519` then its base64',
            ),
        );
        on.tells[1]?.(
            refusal(
                'device.bad-name',
                'Mini Two',
                'a device is named with small letters, digits and dashes, a letter first, 63 at most',
            ),
        );
        on.tells[2]?.(
            refusal(
                'device.duplicate',
                'mini',
                'a device of that name or with that key is already paired, as `devices list` says',
            ),
        );

        // Then - each refusal says the flag as the value it holds, with no backtick, then what it is about
        const told = await Promise.all(pairs);
        expect(told).toStrictEqual([
            {
                state: 'refused',
                why: 'what the key holds is not a public key line Spwn pairs by, ecdsa-sha2-nistp256 or ssh-ed25519 then its base64: qa-mac',
            },
            {
                state: 'refused',
                why: 'a device is named with small letters, digits and dashes, a letter first, 63 at most: Mini Two',
            },
            {
                state: 'refused',
                why: 'a device of that name or with that key is already paired, as devices list says: mini',
            },
        ]);
        expect(told.some((each) => 'why' in each && /--|`/u.test(each.why))).toBe(false);
    });
});
