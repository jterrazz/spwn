import { background, newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';

import { stamp } from '../../../__tests__/activity/clock.ts';
import { fake } from '../../../__tests__/activity/fake.adapter.ts';
import { samples } from '../../../contract/activity.ts';
import { activity } from '../../../extension.ts';
import { Causes } from '../../../internal/application/cause.ts';
import { brief, read } from '../../../internal/application/work.ts';
import { every, page } from '../../../internal/infrastructure/page/activity.ts';

// value: a sample of a Linux machine that busy, a minute after the one before it.
function sampled(minute: number, busy: number): string {
    return JSON.stringify({
        at: stamp(minute * 60),
        system: 'linux',
        cores: 4,
        busy,
        memory: { used: 1, total: 2 },
        disk: { used: 3, total: 4 },
        written: minute * 60_000_000,
        received: minute * 60_000_000,
    });
}

// value: a machine whose three samples kept say it was overloaded.
async function worked(name: string): Promise<Machine> {
    const machine = newMachine(name, activity());
    for (const [minute, busy] of [97, 99, 98].entries()) {
        await machine.remember(background(), samples, sampled(minute, busy));
    }
    return machine;
}

// value: that machine, stopped since.
async function stopped(name: string): Promise<Machine> {
    const machine = await worked(name);
    return machine.halted();
}

describe('stopped', () => {
    test('a machine that is stopped is said so, with no figure of now and no verdict, and keeps its dated samples; one that runs answers its figures', async () => {
        // Given - the same samples kept of a machine that runs and of one that stopped since
        const runs = await worked('web');
        const still = await stopped('dev');

        // When - each is read
        const on = await read(background(), runs, { span: null });
        const off = await read(background(), still, { span: null });
        const line = await brief(background(), still);

        // Then - only what its samples date is said of the one that stopped
        const { samples: dated, rates } = on;
        expect([on.now, on.written, on.overloaded, on.stopped]).toStrictEqual([
            98,
            1,
            true,
            undefined,
        ]);
        expect(off).toStrictEqual({
            machine: 'dev',
            span: '6m',
            stopped: true,
            system: 'linux',
            cores: 4,
            peak: 99,
            mean: 98,
            samples: dated,
            rates,
            limit: 90,
        });
        expect([dated.length, rates.length, line]).toStrictEqual([3, 2, 'stopped']);
    });

    test('its page and its row say it is stopped, never running, and the figures of every machine are those of one that runs', async () => {
        // Given - what was answered of a machine that is stopped, listed before one that runs
        const off = await read(background(), await stopped('dev'), { span: null });
        const on = await read(background(), await worked('web'), { span: null });
        const rows = [off, on].map((answer) => ({ answer, target: answer.machine }));

        // When - its page and the page of every machine are drawn
        const drawn = page(JSON.stringify(off));
        const all = every(JSON.stringify({ rows, scope: 'all' }));

        // Then - its four tiles and its state say so, and the tiles of all are not its own
        const said = JSON.stringify(drawn);
        expect(drawn.says).toBe('dev · stopped · last 6 min');
        expect(said.split('"words":"Stopped"')).toHaveLength(5);
        expect(said).toContain('{"kind":"badge","text":"Stopped","tone":"plain"}');
        expect(said).not.toContain('Running');
        expect(all.says).toBe('All machines · the figures of web · last 6 min');
    });

    test('nothing is said to overload a machine that is stopped, and it is not read', async () => {
        // Given - a machine overloaded in its last samples, stopped since, and a meter that counts its readings
        let asked = 0;
        const causes = new Causes(
            fake(new Map(), async () => {
                asked += 1;
                return await Promise.resolve({ over: 3, programs: [], unnamed: 0, used: 100 });
            }),
        );

        // When - the cause is asked
        const cause = await causes.read(background(), await stopped('dev'));

        // Then - it says it is stopped, with no figure
        expect([cause, asked]).toStrictEqual([
            { cause: 'not-known', machine: 'dev', why: 'it is stopped, so nothing runs on it' },
            0,
        ]);
    });
});
