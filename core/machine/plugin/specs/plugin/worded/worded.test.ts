import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { bench, installing, recordOf, simulates } from '../__setup__/bench.ts';
import type { Bench } from '../__setup__/bench.ts';

const context = background();

// value: dev with tool installed on the owner's word, and apt's simulation of its removal naming it alone.
async function installed(): Promise<Bench> {
    const benched = bench();
    simulates(benched.dev, 'tool');
    await benched.dev.command(...installing('tool'));
    return benched;
}

const removing = ['plugins', 'remove', '--on', 'dev', 'tool'];

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
    return typeof value === 'object' && value !== null;
}

// value: what a line the engine wrote says: the code of its failure, or the machine its answer is on.
function told(said: string): { readonly code: unknown; readonly machine: unknown } {
    const read: unknown = JSON.parse(said);
    const line = isRecord(read) ? read : {};
    const failure = isRecord(line.failure) ? line.failure : {};
    const answer = isRecord(line.answer) ? line.answer : {};
    return { code: failure.code, machine: answer.machine };
}

describe('worded', () => {
    afterEach(settled);

    test('a removal runs only on the plugin named again; a yes, no word or another name runs nothing', async () => {
        // Given - tool installed on dev
        const { dev, root, shelf } = await installed();

        // When - it is removed with a yes, with no word, with another name typed, then with its own
        const yes = await dev.command(...removing, '--yes');
        const bare = await dev.command(...removing);
        const other = await dev.command(...removing, '--confirm', 'tool-data');
        const [asked, kept] = [root.asked.length, await recordOf(shelf, context, 'tool')];
        const named = await dev.command(...removing, '--confirm', 'tool');

        // Then - the first three are refused before root, the record kept; the name typed again removes it
        expect([
            yes[0],
            yes[2].startsWith('command.bad-usage'),
            bare[2].startsWith('confirmation.name-needed'),
            other[2],
            asked,
            kept?.plugin,
        ]).toStrictEqual([2, true, true, 'confirmation.mismatch: tool-data', 1, 'tool']);
        expect([named, await recordOf(shelf, context, 'tool')]).toStrictEqual([
            [0, named[1], ''],
            undefined,
        ]);
    });

    test('the row of a plugin removes it as the named target of the call, the machine apart, on its name typed', async () => {
        // Given - tool installed on dev
        const { dev, root, shelf } = await installed();
        const line = { call: 'plugins.remove', input: { machine: 'dev' }, target: 'tool' };

        // When - the window asks its removal with a yes, then with another name, then with its own
        const yes = await dev.served({ ...line, confirmed: true });
        const other = await dev.served({ ...line, typed: 'git' });
        const asked = root.asked.length;
        const named = await dev.served({ ...line, typed: 'tool' });
        const record = await recordOf(shelf, context, 'tool');

        // Then - never refused as named twice; refused until its name is typed, then removed
        expect([yes, other].map((said) => told(said).code)).toStrictEqual([
            'confirmation.name-needed',
            'confirmation.mismatch',
        ]);
        expect([asked, named.includes('two-targets'), told(named).machine, record]).toStrictEqual([
            1,
            false,
            'dev',
            undefined,
        ]);
    });

    test('the row of a plugin updates it by its name in the input, never as a second target', async () => {
        // Given - tool installed on dev
        const { dev } = await installed();

        // When - the window asks its update as the row declares it
        const said = await dev.served({
            call: 'plugins.update',
            confirmed: true,
            input: { machine: 'dev', plugin: 'tool' },
        });

        // Then - it is answered on dev, never refused as named twice
        expect([said.includes('two-targets'), told(said).machine]).toStrictEqual([false, 'dev']);
    });
});
