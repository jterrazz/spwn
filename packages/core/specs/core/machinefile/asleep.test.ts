import { settled } from '@spwn/test/double';

import type { Extension } from '../../../extension/extension.ts';
import { runOnMachine } from '../../../extension/extension.ts';
import { defineKey } from '../../../extension/key.ts';
import { wire } from '../../../kernel/schema/schema.ts';
import { writes } from '../../../kernel/step/step.ts';
import { ask } from '../__setup__/ask.ts';
import type { Laid } from '../__setup__/laid.ts';
import { debian } from '../__setup__/library.ts';
import { fleet, released } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';

const file = '@studio/dev';
const booted = debian([]);
const base: Laid = { name: 'base', recorded: false, running: false, whole: true };

// value: a fleet whose dev follows a shared file at 03:00, and whose next night a person interrupts once, while the
// plan of that night is read.
async function asleep(dev: Laid, act: (on: Fleet) => Promise<void>) {
    let now = new Date('2026-12-01T12:00');
    let meant: (() => Promise<void>) | undefined;
    const poem: Extension = {
        keys: [
            defineKey({
                name: 'poem',
                plan: async (_context, _machine, wanted) => {
                    const once = meant;
                    meant = undefined;
                    await once?.();
                    return [writes(`say ${wanted}`, ['say', wanted])];
                },
                wanted: wire.text(),
            }),
        ],
        grants: [runOnMachine],
        name: 'poem',
        summary: 'Says a poem.',
    };
    const raw = new TextEncoder().encode('kind: machinefile\npoem: hello\n');
    const on = await fleet([dev, base], {
        besides: () => ({
            library: async () => await Promise.resolve([raw, true, 'a'.repeat(40)] as const),
        }),
        extensions: [poem],
        guests: {
            ...booted,
            answers: (name, command, input) =>
                command[0] === 'say'
                    ? { errors: '', exit: 0, output: '' }
                    : booted.answers?.(name, command, input),
            registry: 'base',
            resizes: true,
        },
        world: { clock: { now: () => now } },
    });
    await ask(on, 'machinefile', 'follow', '--on', 'dev', file, '--nightly', '03:00');
    await ask(on, 'engine', 'beat', 'dev');
    now = new Date('2026-12-02T03:00');
    meant = async () => {
        await act(on);
    };
    const before = on.asked.length;
    await on.run('engine', 'beat', 'dev');
    const verbs = on.asked.slice(before).map(([verb]) => verb);
    return { acted: meant === undefined, on, verbs };
}

afterEach(settled);

describe('asleep', () => {
    afterEach(released);

    test('a night nobody interrupts runs its plan on the machine', async () => {
        // Given - dev runs, and nobody touches it while the plan is read
        const { acted, on, verbs } = await asleep({ name: 'dev', running: true }, async () => {
            await Promise.resolve();
        });

        // Then - its step ran there
        expect(acted).toBe(true);
        expect(verbs).toContain('exec');
        expect(on.asked).toContainEqual(['exec', 'dev', 'say', 'hello']);
    });

    test('a machine deleted and made again during the night never receives its plan', async () => {
        // Given - a running replacement under the same name, which follows the same file at the same hour
        const { acted, on, verbs } = await asleep(
            { name: 'dev', running: false, whole: true },
            async (fleeted) => {
                await ask(fleeted, 'machines', 'delete', 'dev', '--confirm', 'dev');
                await ask(fleeted, 'machines', 'create', 'dev', '--image', 'base');
                await ask(
                    fleeted,
                    'machinefile',
                    'follow',
                    '--on',
                    'dev',
                    file,
                    '--nightly',
                    '03:00',
                );
                await ask(fleeted, 'machines', 'start', 'dev');
            },
        );

        // Then - it runs, no step of the old night reached it, and that night left no trace on it
        expect([acted, verbs.includes('run')]).toStrictEqual([true, true]);
        expect(on.asked).not.toContainEqual(['exec', 'dev', 'say', 'hello']);
        const rows = await on.rows();
        expect(rows.filter((row) => row.store === 'machinefile.nights')).toStrictEqual([]);
        const listed = await ask(on, 'machinefile', 'list', '--on', 'dev');
        expect(listed).not.toContain('"left"');
    });

    test('a machine stopped during the night stays stopped, and its listing says why the night ended', async () => {
        // Given - dev runs, and is stopped by hand while the plan is read
        const { acted, on, verbs } = await asleep(
            { name: 'dev', running: true },
            async (fleeted) => {
                await ask(fleeted, 'machines', 'stop', 'dev');
            },
        );

        // Then - the night did not start it again
        expect(acted).toBe(true);
        expect(verbs.filter((verb) => verb === 'run')).toStrictEqual([]);
        const listed = await ask(on, 'machinefile', 'list', '--on', 'dev');
        expect(listed).toContain('Spwn stopped before the end');
    });
});
