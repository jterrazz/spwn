import { describe, expect, test } from 'vitest';

import { windowed } from '../../__tests__/windowed.ts';
import { changed, FLEET, heard, line } from './bench.ts';
import { told } from './told.ts';

// value: this Mac by the id its engine gives it, shown as Mac mini, and an act on it the engine refused.
async function refusedHere(name: string, failure: object) {
    const { engine, fleet } = told();
    const [here] = FLEET.machines;
    await changed(engine, 'machines.list', {
        answer: { machines: [{ ...here, id: 'This Mac' }] },
    });
    const ran = fleet.run({ inputs: { account: 'gh', on: 'This Mac' }, name }, { kind: 'yes' });
    await Promise.resolve();
    engine.of(name)[0]?.tell(line({ failure }));
    return await ran;
}

describe('placed', () => {
    test.each([
        [
            { inputs: { device: 'this-mac', for: '4h' }, name: 'awake.keep' },
            { for: '4h' },
            { confirmed: true, target: 'This Mac' },
            'This Mac stays awake',
        ],
        [
            { inputs: { device: 'this-mac' }, name: 'awake.off' },
            {},
            { confirmed: true, target: 'This Mac' },
            'This Mac may sleep again',
        ],
        [
            { inputs: { machine: 'm1' }, name: 'servers.enable' },
            {},
            { target: 'm1', typed: 'm1' },
            'domekitchen-linux is a server',
        ],
    ] as const)(
        '%o is asked with its word, and says what changed',
        async (call, input, word, said) => {
            // Given - an engine whose fleet was told
            const { engine, fleet } = told();

            // When - the act is run with its word, and the engine answers
            const ran = fleet.run(
                call,
                'typed' in word ? { kind: 'typed', name: word.typed } : { kind: 'yes' },
            );
            const [asked] = engine.of(call.name);
            asked?.tell(line({ answer: {} }));

            // Then - its input and word, then its sentence
            expect([asked?.input, asked?.word]).toStrictEqual([input, word]);
            await expect(ran).resolves.toStrictEqual({ kind: 'done', said });
        },
    );

    test.each([
        { inputs: { device: 'macbook-pro', for: '4h' }, name: 'awake.keep' },
        { inputs: { device: 'm1', for: '4h' }, name: 'awake.keep' },
        { inputs: { device: 'this-mac' }, name: 'awake.keep' },
        { inputs: { device: 'this-mac', for: '23h' }, name: 'awake.keep' },
        { inputs: { device: 'm1' }, name: 'awake.off' },
        { inputs: { machine: 'far-machine' }, name: 'servers.enable' },
    ])('%o is not carried', (call) => {
        // Given - an engine whose fleet was told
        const { fleet } = told();

        // Then - no button is offered for it
        expect(fleet.built(call.name, call)).toBe(false);
    });

    test.each([
        ['awake.show', 'awake', { inputs: { device: 'this-mac' }, name: 'awake.off' }],
        ['servers.list', 'servers', { inputs: { machine: 'm1' }, name: 'servers.enable' }],
    ] as const)(
        '%s is told by the engine once its act is done, and asked no more',
        async (read, part, call) => {
            // Given - the page follows the read, answered once
            const { engine, fleet } = windowed();
            heard(fleet.devices);
            engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
            const reads: unknown[] = [];
            const stop = fleet[part](part === 'awake' ? 'this-mac' : 'm1')((one) => {
                reads.push(one);
            });
            engine.of(read)[0]?.tell(line({ answer: {} }));

            // When - the act is done
            const ran = fleet.run(
                call,
                part === 'awake' ? { kind: 'yes' } : { kind: 'typed', name: 'm1' },
            );
            engine.of(call.name)[0]?.tell(line({ answer: {} }));
            await ran;
            const before = reads.length;
            await changed(engine, read, { answer: {} });

            // Then - the page hears it on the watch, from the one question it asked
            expect([reads.length - before, engine.of(read).length]).toStrictEqual([1, 1]);
            stop();
        },
    );

    test.each([
        ['Mac mini', { shown: 'Mac mini', target: 'This Mac', typed: 'Mac mini' }],
        ['mac mini', { shown: 'Mac mini', target: 'This Mac', typed: 'mac mini' }],
        ['This Mac', { target: 'This Mac', typed: 'This Mac' }],
    ])(
        '%s typed for this Mac leaves as typed, with its id and the name shown',
        async (name, word) => {
            // Given - this Mac, shown as Mac mini
            const { engine, fleet } = told();
            const [here] = FLEET.machines;
            await changed(engine, 'machines.list', {
                answer: { machines: [{ ...here, id: 'This Mac' }] },
            });

            // When - its name is typed under the question
            void fleet.run(
                { inputs: { machine: 'This Mac' }, name: 'servers.enable' },
                { kind: 'typed', name },
            );
            await Promise.resolve();

            // Then - the act is made on the id, and the door holds one name against the other
            expect(engine.of('servers.enable').map((one) => one.word)).toStrictEqual([word]);
        },
    );

    test('a sign-in on this Mac is offered and asked on it', async () => {
        // Given - this Mac by the id its engine gives it
        const { engine, fleet } = told();
        const [here] = FLEET.machines;
        await changed(engine, 'machines.list', {
            answer: { machines: [{ ...here, id: 'This Mac' }] },
        });
        const call = { inputs: { account: 'gh', on: 'This Mac' }, name: 'accounts.sign-in' };

        // When - its question is answered
        void fleet.run(call, { kind: 'yes' });
        await Promise.resolve();

        // Then - the button is no dead one, and the engine is asked for this Mac
        expect(fleet.built(call.name, call)).toBe(true);
        expect(engine.of(call.name).map(({ input, word }) => [input, word])).toStrictEqual([
            [{ service: 'gh' }, { confirmed: true, target: 'This Mac' }],
        ]);
    });

    test('a machine renamed or deleted under an open question is said, and nothing is sent', async () => {
        // Given - an engine whose fleet does not hold the machine any more
        const { engine, fleet } = told();
        const before = engine.asked.length;

        // When - the owner answers the question asked before
        const ran = await fleet.run(
            { inputs: { name: 'old-name' }, name: 'machines.restart' },
            { kind: 'yes' },
        );

        // Then - why, and no call
        expect(ran).toStrictEqual({
            kind: 'refused',
            said: 'This Mac does not list old-name. It may have been renamed or deleted. Nothing was sent.',
        });
        expect(engine.asked.slice(before)).toStrictEqual([]);
    });

    test('a refusal on this Mac names it as its question does', async () => {
        // Given - the engine, which names this Mac by its id
        const ran = await refusedHere('accounts.sign-in', {
            code: 'accounts.machine-failed',
            repair: 'check that this Mac holds the program',
            subject: 'This Mac: it did not answer in its time',
            when: 'the program did not answer',
        });

        // Then - one Mac, one name
        expect(ran.said).toContain('Mac mini');
        expect(ran.said).not.toContain('This Mac');
    });

    test.each([
        ['engine.cancelled', 'Cancelled, and what it had begun was taken back'],
        ['engine.cancelled-queued', 'Cancelled before it began'],
        ['engine.cancelled-running', 'Cancelled'],
        ['accounts.cancelled', 'Sign-in cancelled'],
    ])('%s is the end the person asked for, and no failure', async (code, said) => {
        // Given - an act its person cancelled
        const ran = await refusedHere('accounts.sign-in', { code, when: 'it was cancelled' });

        // Then - it is said so
        expect(ran).toStrictEqual({ cancelled: true, kind: 'refused', said });
    });
});
