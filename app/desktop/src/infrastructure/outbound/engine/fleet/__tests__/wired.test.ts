import { describe, expect, test } from 'vitest';

import { told } from './told.ts';

describe('wired', () => {
    test('keep never sends typed text to a yes-only act', async () => {
        // Given - the approval supplies text for a keep
        const { engine, fleet } = told();
        void fleet.run(
            { name: 'machines.keep', inputs: { machine: 'm2' } },
            { kind: 'typed', name: 'm2' },
        );
        await Promise.resolve();
        // Then - only the yes is carried
        expect(engine.of('machines.keep').map(({ word }) => word)).toStrictEqual([
            { confirmed: true, target: 'm2' },
        ]);
    });

    test('keep sends a yes and rebuild sends the typed machine id once', async () => {
        // Given - two local machines and their ids
        const { engine, fleet } = told();
        void fleet.run({ name: 'machines.keep', inputs: { machine: 'm2' } }, { kind: 'yes' });
        void fleet.run(
            { name: 'machines.rebuild', inputs: { machine: 'm1' } },
            { kind: 'typed', name: 'm1' },
        );
        await Promise.resolve();
        // Then - the target appears only in the approval
        expect(
            [...engine.of('machines.keep'), ...engine.of('machines.rebuild')].map(
                ({ call, input, word }) => [call, input, word],
            ),
        ).toStrictEqual([
            ['machines.keep', {}, { confirmed: true, target: 'm2' }],
            ['machines.rebuild', {}, { target: 'm1', typed: 'm1' }],
        ]);
    });
});
