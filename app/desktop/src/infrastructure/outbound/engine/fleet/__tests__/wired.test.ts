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

    test('keep sends a yes but even an exactly typed rebuild never reaches the engine', async () => {
        // Given - two local machines and their ids
        const { engine, fleet } = told();
        void fleet.run({ name: 'machines.keep', inputs: { machine: 'm2' } }, { kind: 'yes' });
        const refused = fleet.run(
            { name: 'machines.rebuild', inputs: { machine: 'm1' } },
            { kind: 'typed', name: 'm1' },
        );
        await Promise.resolve();
        // Then - the target appears only in the approval
        expect(
            [...engine.of('machines.keep'), ...engine.of('machines.rebuild')].map(
                ({ call, input, word }) => [call, input, word],
            ),
        ).toStrictEqual([['machines.keep', {}, { confirmed: true, target: 'm2' }]]);
        expect(fleet.built('machines.rebuild')).toBe(false);
        await expect(refused).resolves.toStrictEqual({
            kind: 'refused',
            said: 'rebuild is not available yet: it needs identity-bound hypervisor ports',
        });
    });

    test('a stale rebuild with a need cannot be rewritten into needs.fix', async () => {
        // Given - a previously valid target with the generic need shortcut
        const { engine, fleet } = told();
        const before = engine.asked.length;
        const call = { name: 'machines.rebuild', inputs: { machine: 'm1', need: 'rebuild-m1' } };
        const answer = await fleet.run(call, { kind: 'typed', name: 'm1' });
        // Then - neither a direct call nor an indirect fix is sent
        expect(fleet.built(call.name, call)).toBe(false);
        expect(answer).toStrictEqual({
            kind: 'refused',
            said: 'rebuild is not available yet: it needs identity-bound hypervisor ports',
        });
        expect(engine.asked.slice(before)).toStrictEqual([]);
    });

    test('a rebuild in the wrong form is never asked', async () => {
        // Given - an engine and the obsolete name input
        const { engine, fleet } = told();
        const before = engine.asked.length;
        const ran = await fleet.run(
            { inputs: { name: 'dev' }, name: 'machines.rebuild' },
            { kind: 'typed', name: 'dev' },
        );

        // Then - nothing asked
        expect(ran).toStrictEqual({
            kind: 'refused',
            said: 'rebuild is not available yet: it needs identity-bound hypervisor ports',
        });
        expect(engine.asked.slice(before)).toStrictEqual([]);
        expect(fleet.built('machines.rebuild')).toBe(false);
        expect(
            fleet.built('machines.rebuild', { inputs: { name: 'dev' }, name: 'machines.rebuild' }),
        ).toBe(false);
    });
});
