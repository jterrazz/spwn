import { settled } from '@spwn/test/double';

import { macOnly } from '../../../engine/engine/contract/scoped.ts';
import { undeclared } from '../../../kernel/call/call.ts';
import type { Handler } from '../../../kernel/call/call.ts';
import { planning } from '../../../kernel/call/planning.ts';
import { given } from '../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import { debian } from '../__setup__/library.ts';
import { released } from '../__setup__/machines.ts';
import { asking, dev } from './__setup__/asking.ts';
import { applied, scoped, uses } from './__setup__/scoped.ts';

// value: dev, which may use the machines, beside a Mac whose start asks root first.
async function beside(running: boolean) {
    const rooted: string[] = [];
    const on = await scoped(
        uses,
        [
            { name: 'dev', running: false },
            { by: dev.creation, image: 'macos', name: 'mac', running },
        ],
        { guests: debian(rooted) },
    );
    await applied(on);
    return { ...asking(on), on, rooted };
}

// value: whether the record of the Mac says it is wanted running.
async function wanted(on: Awaited<ReturnType<typeof scoped>>): Promise<boolean> {
    const rows = await on.rows();
    const words = rows
        .map(({ document }) => new TextDecoder().decode(document))
        .filter((one) => one.includes('"mac"'));
    return words.some((one) => one.includes('"running"'));
}

// value: the repair that sends a machine to what it may never call.
const unreachable = /\bdoctor\b/u;

afterEach(settled);

describe('locked', () => {
    afterEach(released);

    test('a machine that asks to restart a Mac it cannot start again is refused before it is stopped', async () => {
        // Given - the Mac runs
        const { calls, on, rooted } = await beside(true);
        const ran = on.asked.length;

        // When - dev asks for the restart, then for its plan
        const refused = await calls('machines.restart', { machine: 'mac' }, given(background()));
        const planned = await calls('machines.restart', { machine: 'mac' }, planning(background()));

        // Then - both say to ask the owner, and it still runs
        expect([refused, planned].filter((one) => !one.includes('engine.mac-only'))).toStrictEqual(
            [],
        );
        expect([refused, planned].filter((one) => unreachable.test(one))).toStrictEqual([]);
        expect(on.asked.slice(ran).filter(([verb]) => verb === 'stop')).toStrictEqual([]);
        const [, listed] = await on.run('machines', 'list');
        expect(listed).toContain('"id":"mac","name":"mac","state":"running"');
        expect([rooted, await wanted(on)]).toStrictEqual([[], false]);
    });

    test('what is the owner alone to do is said so when a call meets it on its way', async () => {
        // Given - dev may use, and a call that meets it inside, as a make that needs an image to be fetched
        const { named, through } = await beside(false);
        const start = named('machines.start');
        const met: Handler = {
            invoke: async () =>
                await Promise.reject(undeclared.because('start', macOnly.of('images update'))),
            meta: () => start.meta(),
        };

        // When - dev asks it
        const refused = await through(met, { name: 'mac' });

        // Then - it says to ask the owner, and not that the call failed
        expect(refused).toContain('engine.mac-only');
    });

    test('a machine that asks to start one is refused before anything runs', async () => {
        // Given - the Mac is stopped
        const { calls, on, rooted } = await beside(false);

        // When - dev asks for the start
        const refused = await calls('machines.start', { name: 'mac' });

        // Then - it says to ask the owner, and it stays stopped
        expect(refused).toContain('engine.mac-only');
        expect(refused).not.toMatch(unreachable);
        expect(rooted).toStrictEqual([]);
        const [, listed] = await on.run('machines', 'list');
        expect(listed).toContain('"id":"mac","name":"mac","state":"stopped"');
        await expect(wanted(on)).resolves.toBe(false);
    });
});
