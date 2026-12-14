import { describe, expect, test } from 'vitest';

import { actOf } from '../acts.ts';
import type { View } from '../viewed.ts';
import { call, engine, unservedFile } from './engine.ts';

const every = (): boolean => true;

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
