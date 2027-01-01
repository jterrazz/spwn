import { settled } from '@spwn/test/double';

import { released } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';
import { asking, dev, lab } from './__setup__/asking.ts';
import { applied, gives, looks, manages, scoped, uses } from './__setup__/scoped.ts';

const pair = [
    { name: 'dev', running: false },
    { by: dev.creation, name: 'lab', running: false },
];

const encoder = new TextEncoder();

// value: every way into lab, and a copy in each direction.
const ways: readonly (readonly [string, object])[] = [
    ['machines.exec', { machine: 'lab' }],
    ['machines.ssh', { machine: 'lab' }],
    ['machines.logs', { machine: 'lab' }],
    ['machines.cp', { destination: 'lab:/tmp/b', source: 'dev:/tmp/a' }],
    ['machines.cp', { destination: 'dev:/tmp/b', source: 'lab:/tmp/a' }],
];

// value: what dev is answered on each way into lab.
async function asked(on: Fleet): Promise<readonly string[]> {
    const { calls } = asking(on);
    const answers: string[] = [];
    for (const [name, input] of ways) {
        answers.push(await calls(name, input));
    }
    return answers;
}

const without = (answers: readonly string[], code: string): readonly string[] =>
    answers.filter((one) => !one.includes(code));

afterEach(settled);

describe('reaches', () => {
    afterEach(released);

    test('no machine reaches into one that has a higher scope, and it may still turn it on', async () => {
        // Given - dev may use, and lab may manage
        const on = await scoped(uses, pair);
        await applied(on);
        const gave = await gives(on, 'lab', manages);

        // When - dev asks each way in, then a start
        const answers = await asked(on);
        const started = await asking(on).calls('machines.start', { name: 'lab' });

        // Then - each way is refused with the reason and who to ask
        expect(gave).toBe(0);
        expect(without(answers, 'engine.higher-scope')).toStrictEqual([]);
        expect(answers[0]).toContain('it has more than the one that asks');
        expect(answers[0]).toContain('ask the owner');
        expect(started).toContain('"id":"lab"');
    });

    test('an equal or a lower scope lets it in, read at each call', async () => {
        // Given - dev and lab may use
        const on = await scoped(uses, pair);
        await applied(on);
        await gives(on, 'lab', uses);

        // When - dev asks, then once lab only looks, then once lab manages
        const equal = await asked(on);
        await gives(on, 'lab', looks);
        const lower = await asked(on);
        await gives(on, 'lab', manages);
        const higher = await asked(on);

        // Then - only the last is refused for the scope
        expect([...equal, ...lower].filter((one) => one.includes('higher-scope'))).toStrictEqual(
            [],
        );
        expect(equal[1]).toContain('machine.not-running');
        expect(without(higher, 'engine.higher-scope')).toStrictEqual([]);
    });

    test('a machine whose scopes nobody can read, or given to another disk, is reached by none', async () => {
        // Given - a damaged row of lab, and a row of lab for a disk it no longer has
        const rows = [
            '{"kind":"machine-scopes","scopes":42}',
            JSON.stringify({
                at: '2026-11-30T00:00:00Z',
                creation: lab.creation,
                disk: '1/2/3/4/5',
                file: 'machines/lab.yaml',
                kind: 'machine-scopes',
                plan: '0123456789abcdef',
                scopes: ['machines:manage'],
            }),
        ];

        // When - dev, which may manage, asks each way in
        const answers: string[] = [];
        for (const row of rows) {
            const document = encoder.encode(row);
            const planted = [{ document, key: lab.creation, store: 'machine.scopes' }];
            const on = await scoped(manages, pair, { planted });
            await applied(on);
            answers.push(...(await asked(on)));
        }

        // Then - each is refused
        expect(answers).toHaveLength(ways.length * 2);
        expect(without(answers, 'engine.higher-scope')).toStrictEqual([]);
    });

    test('a vault nobody can read counts every machine as holding a secret', async () => {
        // Given - dev may use, and the book of the vault is damaged
        const document = encoder.encode('{"kind":"vault-book","secrets":42}');
        const planted = [{ document, key: 'book', store: 'vault.book' }];
        const on = await scoped(uses, pair, { planted });
        await applied(on);

        // When - dev asks each way in
        const answers = await asked(on);

        // Then - each is refused
        expect(without(answers, 'engine.holds-secret')).toStrictEqual([]);
    });
});
