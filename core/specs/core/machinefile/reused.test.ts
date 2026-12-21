import { settled } from '@spwn/test/double';
import { join } from 'node:path';

import { lay } from '../__setup__/laid.ts';
import { fleet, released } from '../__setup__/machines.ts';

describe('reused', () => {
    afterEach(settled);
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
            const call = async (...words: string[]) => {
                const [exit, answer, error] = await on.run(...words);
                if (exit !== 0) {
                    throw new Error(error);
                }
                return answer;
            };
            const nights = async () => {
                const rows = await on.rows();
                return rows
                    .filter((one) => one.store === 'machinefile.nights')
                    .map((one) => new TextDecoder().decode(one.document));
            };
            await call('machinefile', 'follow', '--on', 'dev', 'old.yaml', '--nightly', '03:00');
            await call('engine', 'beat', 'dev');
            const old = await nights();
            now = new Date('2026-12-02T04:00');
            await call('machines', 'delete', 'dev', '--confirm', 'dev');
            await call('machines', 'create', 'dev', '--image', 'base');
            const none = await nights();
            const answer = await call(
                'machinefile',
                'follow',
                '--on',
                'dev',
                'new.yaml',
                ...(scheduled ? ['--nightly', '05:00'] : []),
            );
            await call('engine', 'beat', 'dev');
            const first = await nights();
            now = new Date('2026-12-02T05:01');
            await call('engine', 'beat', 'dev');
            const second = await nights();

            // Then - only the replacement's schedule can advance its history
            expect(old.join('')).toContain('03:00');
            expect(none).toStrictEqual([]);
            expect(answer).not.toContain('old.yaml');
            expect(answer.includes('nightly')).toBe(scheduled);
            if (scheduled) {
                expect(first.join('')).toContain('2026-12-01T05:00');
                expect(second.join('')).toContain('2026-12-02T05:00');
            } else {
                expect([first, second]).toStrictEqual([[], []]);
            }
        },
    );
});
