import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { bench, installing, recordOf, simulates } from '../../../__tests__/plugin/bench.ts';
import type { Bench } from '../../../__tests__/plugin/bench.ts';

const context = background();

// value: dev with tool installed on the owner's word, behind apt, and apt's simulation of its removal naming it alone.
async function installed(): Promise<Bench> {
    const benched = bench();
    simulates(benched.dev, 'tool');
    await benched.dev.command(...installing('tool'));
    await benched.shelf.aged(context);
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

    test('an update of one plugin runs only on its name typed again; a yes, no word, the machine or another name runs nothing', async () => {
        // Given - tool installed on dev
        const { dev, root } = await installed();
        const update = ['plugins', 'update', '--on', 'dev', 'tool'];
        const before = root.asked.length;

        // When - it is updated with a yes, with no word, with the machine's name, with another, then with its own
        const yes = await dev.command(...update, '--yes');
        const bare = await dev.command(...update);
        const machine = await dev.command(...update, '--confirm', 'dev');
        const other = await dev.command(...update, '--confirm', 'git');
        const asked = root.asked.length;
        const named = await dev.command(...update, '--confirm', 'tool');

        // Then - the first four are refused before root is asked; its name typed again updates it
        expect([
            yes[2].startsWith('command.bad-usage'),
            bare[2].startsWith('confirmation.name-needed'),
            machine[2],
            other[2],
            asked - before,
        ]).toStrictEqual([
            true,
            true,
            'confirmation.mismatch: dev',
            'confirmation.mismatch: git',
            0,
        ]);
        expect([named[0], named[2], root.asked.length - asked]).toStrictEqual([0, '', 1]);
    });

    test("an update of every plugin of a machine runs only on the machine's name typed again; a yes, no word or a plugin's name runs nothing", async () => {
        // Given - tool installed on dev
        const { dev, root } = await installed();
        const update = ['plugins', 'update', '--on', 'dev'];
        const before = root.asked.length;

        // When - all of dev's are updated with a yes, with no word, with a plugin's name, then with dev's
        const yes = await dev.command(...update, '--yes');
        const bare = await dev.command(...update);
        const plugin = await dev.command(...update, '--confirm', 'tool');
        const asked = root.asked.length;
        const named = await dev.command(...update, '--confirm', 'dev');

        // Then - the first three are refused before root is asked; the machine's name typed again updates them
        expect([
            yes[2].startsWith('command.bad-usage'),
            bare[2].startsWith('confirmation.name-needed'),
            plugin[2],
            asked - before,
        ]).toStrictEqual([
            true,
            true,
            'confirmation.mismatch: tool, where the command acts on dev',
            0,
        ]);
        expect([named[0], named[2], root.asked.length - asked]).toStrictEqual([0, '', 1]);
    });

    test('an update of a name no record holds is refused plugins.not-installed, as a removal and a move are, and runs nothing', async () => {
        // Given - tool installed on dev
        const { dev, root } = await installed();
        const before = root.asked.length;

        // When - an update names a plugin dev holds no record of, alone and beside tool, each on its own name typed again
        const alone = await dev.command(
            'plugins',
            'update',
            '--on',
            'dev',
            'ghost',
            '--confirm',
            'ghost',
        );
        const beside = await dev.command(
            'plugins',
            'update',
            '--on',
            'dev',
            'tool ghost',
            '--confirm',
            'tool ghost',
        );

        // Then - both are refused as not installed, naming ghost, and root was never asked
        expect([
            alone[0],
            alone[2],
            beside[0],
            beside[2],
            root.asked.length - before,
        ]).toStrictEqual([2, 'plugins.not-installed: ghost', 2, 'plugins.not-installed: ghost', 0]);
    });

    test('a removal of a name no record holds is refused plugins.not-installed, naming it, and runs nothing', async () => {
        // Given - tool installed on dev
        const { dev, root } = await installed();
        const before = root.asked.length;

        // When - a removal names a plugin dev holds no record of, on its name typed again
        const refused = await dev.command(
            'plugins',
            'remove',
            '--on',
            'dev',
            'ghost',
            '--confirm',
            'ghost',
        );

        // Then - it is refused as not installed, naming ghost, and root was never asked
        expect([refused[0], refused[2], root.asked.length - before]).toStrictEqual([
            2,
            'plugins.not-installed: ghost',
            0,
        ]);
    });

    test('the row of a plugin updates it as the named target of the call, the machine apart, on its name typed', async () => {
        // Given - tool installed on dev
        const { dev, root } = await installed();
        const line = { call: 'plugins.update', input: { machine: 'dev' }, target: 'tool' };
        const before = root.asked.length;

        // When - the window asks its update with a yes, then with another name, then with its own
        const yes = await dev.served({ ...line, confirmed: true });
        const other = await dev.served({ ...line, typed: 'dev' });
        const asked = root.asked.length;
        const named = await dev.served({ ...line, typed: 'tool' });

        // Then - refused until its name is typed, never as named twice; then updated on dev
        expect([yes, other].map((said) => told(said).code)).toStrictEqual([
            'confirmation.name-needed',
            'confirmation.mismatch',
        ]);
        expect([
            asked - before,
            named.includes('two-targets'),
            told(named).machine,
            root.asked.length - asked,
        ]).toStrictEqual([0, false, 'dev', 1]);
    });

    test("a window's update of every plugin of a machine runs only on the machine's name typed", async () => {
        // Given - tool installed on dev
        const { dev } = await installed();
        const line = { call: 'plugins.update', input: { machine: 'dev' } };

        // When - the window asks the update of all of dev's with a yes, a plugin's name, then dev's
        const yes = await dev.served({ ...line, confirmed: true });
        const plugin = await dev.served({ ...line, typed: 'tool' });
        const named = await dev.served({ ...line, typed: 'dev' });

        // Then - refused until the machine's name is typed, then updated on dev
        expect([yes, plugin, named].map((said) => told(said).code)).toStrictEqual([
            'confirmation.name-needed',
            'confirmation.mismatch',
            undefined,
        ]);
        expect(told(named).machine).toBe('dev');
    });
});
