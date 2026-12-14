import { describe, expect, test } from 'vitest';

import { actOf } from '../acts.ts';
import type { Call } from '../model.ts';
import type { View } from '../viewed.ts';
import { call, engine, unservedFile } from './engine.ts';

const every = (): boolean => true;

// value: a source that carries an apply only by the digest its call holds.
const digested = (_: string, asked: Call): boolean => asked.inputs.seen !== undefined;

describe('applied', () => {
    test('an apply whose plan the engine read says that plan, step by step, and nothing of its own', () => {
        // Given - the engine's fleet, with the plan of development-linux read
        const planned: View = {
            ...engine,
            machinefiles: {
                'development-linux': {
                    ...unservedFile('development-linux'),
                    plan: { digest: '6f5f', steps: ['install bun 1.3', 'set the timezone to UTC'] },
                },
                'studio-web': { ...unservedFile('studio-web'), plan: { digest: '0a', steps: [] } },
            },
        };

        // When - its apply is formed, then the apply of a machine whose plan holds no step
        const act = actOf(
            call('machinefile.apply', { machines: ['development-linux'] }),
            planned,
            every,
        );
        const none = actOf(call('machinefile.apply', { machines: ['studio-web'] }), planned, every);

        // Then - the steps in the engine's words and order, and a plan with no step says so
        expect([act.title, act.verb, act.body]).toStrictEqual([
            'Apply its Machinefile to development-linux?',
            'Apply 2 steps',
            'Spwn runs these steps, and nothing else.',
        ]);
        expect(act.consequences).toStrictEqual([
            { text: 'install bun 1.3' },
            { text: 'set the timezone to UTC' },
        ]);
        expect([none.verb, none.body]).toStrictEqual([
            'Apply',
            'Its plan holds no step: nothing changes.',
        ]);
        expect(act.command).toStrictEqual({
            line: 'spwn machinefile apply --on development-linux',
        });
    });

    test('an apply carries the digest of the plan its confirmation drew, and none when it drew no plan', () => {
        // Given - a fleet whose plan of development-linux is read, and a source that carries an apply by its digest
        const planned: View = {
            ...engine,
            machinefiles: {
                'development-linux': {
                    ...unservedFile('development-linux'),
                    plan: { digest: '6f5f', steps: ['install bun 1.3'] },
                },
            },
        };
        const apply = call('machinefile.apply', { machines: ['development-linux'] });

        // When - it is said from that fleet, from one with no plan, with a digest a page wrote, and with a pick
        const shown = actOf(apply, planned, digested);
        const unread = actOf(apply, engine, digested);
        const forged = actOf(
            call('machinefile.apply', { machines: ['development-linux'], seen: ['old'] }),
            engine,
            digested,
        );
        const picked = actOf(
            call('machinefile.apply', { machines: ['development-linux'], only: ['node'] }),
            planned,
            digested,
        );

        // Then - the digest of the steps drawn rides the call that runs; every other form holds none and is closed
        expect(shown.consequences).toStrictEqual([{ text: 'install bun 1.3' }]);
        expect(shown.call.inputs).toStrictEqual({
            machines: ['development-linux'],
            seen: ['6f5f'],
        });
        expect(shown.command).toStrictEqual({
            line: 'spwn machinefile apply --on development-linux',
        });
        expect(
            [unread, forged, picked].map((closed) => [closed.call.inputs.seen, closed.command]),
        ).toStrictEqual([
            [undefined, { waits: 'not built yet' }],
            [undefined, { waits: 'not built yet' }],
            [undefined, { waits: 'not built yet' }],
        ]);
    });

    test('an apply to several machines draws the steps of each, and carries no digest until every plan is read', () => {
        // Given - a fleet with the plans of two machines read, and one with a single plan read
        const one = {
            'development-linux': {
                ...unservedFile('development-linux'),
                plan: { digest: '6f5f', steps: ['install bun 1.3', 'set the timezone to UTC'] },
            },
        };
        const both: View = {
            ...engine,
            machinefiles: {
                ...one,
                'studio-web': { ...unservedFile('studio-web'), plan: { digest: '0a', steps: [] } },
            },
        };
        const apply = call('machinefile.apply', { machines: ['development-linux', 'studio-web'] });

        // When - the apply is said from each
        const shown = actOf(apply, both, every);
        const partial = actOf(apply, { ...engine, machinefiles: one }, every);

        // Then - each step of each machine in the engine's words, a digest per machine in their order; none otherwise
        expect(shown.consequences).toStrictEqual([
            { text: 'development-linux: install bun 1.3' },
            { text: 'development-linux: set the timezone to UTC' },
            { text: 'studio-web: its plan holds no step', tone: 'ok' },
        ]);
        expect(shown.call.inputs.seen).toStrictEqual(['6f5f', '0a']);
        expect(partial.call.inputs.seen).toBeUndefined();
    });

    test('a Machinefile of the Library applied prints one line per machine that follows it', () => {
        // Given - the engine's fleet, where two machines follow webdev
        // When - its apply is formed on a source that carries every call, then on one that carries no such form
        const act = actOf(call('machinefile.apply', { machinefile: 'webdev' }), engine, every);
        const closed = actOf(
            call('machinefile.apply', { machinefile: 'webdev' }),
            engine,
            (_, asked) => asked.inputs.machines !== undefined,
        );

        // Then - a line per follower; the source is asked of the call as the page formed it
        expect(act.command).toStrictEqual({
            line: 'spwn machinefile apply webdev --on development-linux && spwn machinefile apply webdev --on studio-web',
        });
        expect(closed.command).toStrictEqual({ waits: 'not built yet' });
    });

    test('a setting removed at a machine names the machine, and at a device the device', () => {
        // Given - the engine's fleet
        // When - backups are removed for a machine, for its device, and for every machine
        const titles = ['development-linux', 'mac-mini', 'all'].map(
            (level) =>
                actOf(call('settings.unset', { for: level, name: 'backups' }), engine, every).title,
        );

        // Then - each level by its own name
        expect(titles).toStrictEqual([
            'Remove backups for development-linux?',
            'Remove backups for Mac mini?',
            'Remove backups for All machines?',
        ]);
    });

    test("a call that meets a need is said in its act's own words, and its line fixes the need by its id", () => {
        // Given - the engine's fleet, and the calls two needs read on this Mac carry
        // When - each is formed
        const restart = actOf(
            call('machines.restart', { name: 'development-linux', need: '3f2a9c1e' }),
            engine,
            every,
        );
        const free = actOf(
            call('storage.free', { device: 'development-linux', need: '77aa01bc' }),
            engine,
            every,
        );

        // Then - the act's words, the need's line; a free of caches says caches, never an image or a disk
        expect([restart.title, restart.command]).toStrictEqual([
            'Restart development-linux?',
            { line: 'spwn needs fix 3f2a9c1e' },
        ]);
        expect([free.title, free.verb, free.danger, free.command]).toStrictEqual([
            'Free space on development-linux?',
            'Free space',
            false,
            { line: 'spwn needs fix 77aa01bc' },
        ]);
        expect(free.body).toContain('caches');
    });
});
