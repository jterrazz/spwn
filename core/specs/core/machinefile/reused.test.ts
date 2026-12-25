import { settled } from '@spwn/test/double';
import { join } from 'node:path';

import { ask } from '../__setup__/ask.ts';
import { lay } from '../__setup__/laid.ts';
import { fleet, released } from '../__setup__/machines.ts';

afterEach(settled);

describe('reused', () => {
    afterEach(released);

    test.each([false, true])(
        'two beats after recreating dev with a new schedule %s',
        async (scheduled) => {
            // Given - the old creation has seen its own 03:00
            let now = new Date('2026-12-01T04:00');
            const on = await fleet(
                [
                    { name: 'dev', running: false, whole: true },
                    { name: 'base', recorded: false, running: false, whole: true },
                ],
                {
                    guests: { registry: 'base', resizes: true },
                    world: { clock: { now: () => now } },
                },
            );
            lay(join(on.project, 'old.yaml'), '{}');
            lay(join(on.project, 'new.yaml'), '{}');
            const nights = async () => {
                const rows = await on.rows();
                return rows
                    .filter((one) => one.store === 'machinefile.nights')
                    .map((one) => new TextDecoder().decode(one.document));
            };
            await ask(on, 'machinefile', 'follow', '--on', 'dev', 'old.yaml', '--nightly', '03:00');
            await ask(on, 'engine', 'beat', 'dev');
            const old = await nights();
            now = new Date('2026-12-02T04:00');
            await ask(on, 'machines', 'delete', 'dev', '--confirm', 'dev');
            await ask(on, 'machines', 'create', 'dev', '--image', 'base');
            const none = await nights();
            const answer = await ask(
                on,
                'machinefile',
                'follow',
                '--on',
                'dev',
                'new.yaml',
                ...(scheduled ? ['--nightly', '05:00'] : []),
            );
            await ask(on, 'engine', 'beat', 'dev');
            const first = await nights();
            now = new Date('2026-12-02T05:01');
            await ask(on, 'engine', 'beat', 'dev');
            const second = await nights();

            // Then - only the replacement's schedule can advance its history
            expect(old.join('')).toContain('03:00');
            expect(none).toStrictEqual([]);
            expect(answer).not.toContain('old.yaml');
            expect(answer.includes('nightly')).toBe(scheduled);
            const times = [first, second].map((rows) =>
                rows.map((row) => /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/u.exec(row)?.[0]),
            );
            expect(times).toStrictEqual(
                scheduled ? [['2026-12-01T05:00'], ['2026-12-02T05:00']] : [[], []],
            );
        },
    );
});
