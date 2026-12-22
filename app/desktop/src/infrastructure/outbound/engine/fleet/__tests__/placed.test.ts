import { describe, expect, test } from 'vitest';

import { windowed } from '../../__tests__/windowed.ts';
import { FLEET, heard, line } from './bench.ts';
import { told } from './told.ts';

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
            'm1 is a server',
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
    ] as const)('%s is read again once its act is done', async (read, part, call) => {
        // Given - the page follows the read, answered once
        const { engine, fleet } = windowed();
        heard(fleet.devices);
        engine.of('machines.watch')[0]?.tell(line({ each: FLEET }));
        const stop = fleet[part](part === 'awake' ? 'this-mac' : 'm1')(() => undefined);
        engine.of(read)[0]?.tell(line({ answer: {} }));

        // When - the act is done
        const ran = fleet.run(
            call,
            part === 'awake' ? { kind: 'yes' } : { kind: 'typed', name: 'm1' },
        );
        engine.of(call.name)[0]?.tell(line({ answer: {} }));
        await ran;

        // Then - the page's own read is asked a second time
        expect(engine.of(read)).toHaveLength(2);
        stop();
    });
});
