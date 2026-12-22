import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { endedWithin, homed, unmade } from '../__setup__/homes.ts';
import { dataOf, digestOf, doesOf, openedOver, outcome, said } from './__setup__/fleet.ts';
import { publicKey, realHome } from './__setup__/homed.ts';

const kept = '.ssh/authorized_keys';

// value: a file that sets a key and a time zone, previewed, a machine created with the preview over a home the case
// lays, and its plan held to it.
async function held(lay: (home: string) => void) {
    const { engine, place } = await openedOver('linux');
    try {
        const home = realHome(place);
        lay(home);
        const file = join(homed(), 'dev.yaml');
        const settings = { 'authorized-key': publicKey(1), timezone: 'utc' };
        writeFileSync(file, `image: base\nsettings: ${JSON.stringify(settings)}\n`);
        const seen = said(place, ['machinefile', 'preview', file, '--json']);
        const digest = digestOf(seen.stdout);
        const made = [
            ['machines', 'create', 'dev', '--from', file, '--preview', digest],
            ['machines', 'start', 'dev'],
        ].map((words) => said(place, words));
        const answer = said(place, ['machinefile', 'covered', digest, '--on', 'dev', '--json']);
        const planned = said(place, ['machinefile', 'plan', '--on', 'dev', '--json']);
        return {
            answer: ['covered', 'differences', 'absent'].map((one) => dataOf(answer.stdout, one)),
            outcomes: [seen, ...made, answer, planned].map(outcome),
            planned: doesOf(planned.stdout),
            seen: doesOf(seen.stdout),
            unknown: dataOf(seen.stdout, 'unknown'),
        };
    } finally {
        await engine.stdin.end();
        await endedWithin(engine);
    }
}

const fine: (readonly [number, string])[] = Array.from({ length: 5 }, () => [0, '']);

describe('unpromised', () => {
    afterAll(unmade);

    // invariant: a preview shows a setting kept in the home as set, and says that home may refuse it: it promises
    // nothing only the machine can say.
    test('a setting kept in the home is previewed as set and said to be for the machine to take, and a home that takes it is covered', async () => {
        // Given - a home whose owner has a key of his own
        const ran = await held((home) => {
            mkdirSync(join(home, '.ssh'), { mode: 0o700 });
            writeFileSync(join(home, kept), `${publicKey(9)}\n`, { mode: 0o600 });
        });

        // Then - the plan is the preview to the letter
        expect(ran.outcomes).toStrictEqual(fine);
        expect(ran.unknown).toContainEqual({
            key: '',
            says: `whether the home of the machine takes a setting kept in ${kept}: shown as set, it may be refused there, and the plan then says it cannot be`,
        });
        expect([ran.answer, ran.planned]).toStrictEqual([[true, [], []], ran.seen]);
    }, 90_000);

    // invariant: a setting the home refuses is a step the preview never showed, so it is a difference to name.
    test('a setting the home refuses is a difference, named with what it says it cannot set', async () => {
        // Given - a home whose file of keys is a link
        const ran = await held((home) => {
            mkdirSync(join(home, '.ssh'), { mode: 0o700 });
            symlinkSync('elsewhere', join(home, kept));
        });

        // Then - not covered, by the step that cannot set it; the one the preview showed is said as left out
        expect(ran.outcomes).toStrictEqual(fine);
        expect(ran.answer).toStrictEqual([
            false,
            [
                expect.stringMatching(
                    /^settings: cannot set authorized-key: .*is a link.*: the preview showed no such step$/u,
                ),
            ],
            [`settings: set authorized-key to ${publicKey(1)}`],
        ]);
        expect(ran.planned).toHaveLength(ran.seen.length);
    }, 90_000);
});
