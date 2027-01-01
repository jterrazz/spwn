import { settled } from '@spwn/test/double';

import { strict } from '../../../extension/strict.ts';
import { background, withCancel } from '../../../kernel/confirmation/context.ts';
import { fleet as fleetOf } from '../../../machine/machine/contract/documents.ts';
import { ask } from '../__setup__/ask.ts';
import { released } from '../__setup__/machines.ts';
import type { Fleet, Options } from '../__setup__/machines.ts';
import { asking, dev } from './__setup__/asking.ts';
import { child, deletes, managing, marked, names, planted } from './__setup__/managing.ts';
import { granted, owner } from './__setup__/owner.ts';
import { applied, lay } from './__setup__/scoped.ts';

type Row = NonNullable<Options['planted']>[number];

const withdrawn = async (on: Fleet): Promise<void> => {
    lay(on, 'poem: hello\n');
    await applied(on);
};
const renamed = async (on: Fleet): Promise<void> => {
    await on.run('machines', 'edit', 'dev', '--name', 'desk');
};
const secret = async (on: Fleet): Promise<void> => {
    await granted(on, 'dev');
};
const deleted = async (on: Fleet): Promise<void> => {
    await on.run('machines', 'delete', 'dev', '--confirm', 'dev');
};

// value: what `df` says of a disk with room.
const free =
    'Filesystem 1024-blocks Used Available Capacity Mounted on\n/dev/disk3s5 500000000 1 499999999 1% /\n';

// value: a fleet where dev may manage, and what happens as a step of a make runs, the copy of its disk if none is given.
async function midway(
    happens: (on: Fleet) => Promise<void>,
    step = / clone base /u,
): Promise<Fleet> {
    const held: { on?: Fleet } = {};
    const on = await managing([], {
        guests: {
            says: async (line) => {
                if (held.on !== undefined && step.test(line)) {
                    const { on: fleet } = held;
                    delete held.on;
                    await happens(fleet);
                }
                return;
            },
        },
        world: owner(),
    });
    held.on = on;
    return on;
}

afterEach(settled);

// invariant: a make that has begun ends whole, its maker on its record, or leaves nothing.
describe('midway', () => {
    afterEach(released);

    test.each([
        ['its scope is withdrawn', withdrawn, '', 'engine.scope-missing'],
        ['it is given a secret', secret, '', 'machine.taken'],
        ['it is renamed', renamed, '', 'machine.taken'],
        ['it is deleted', deleted, ',"gone":true', 'engine.unknown-asker'],
    ])(
        'a machine being made ends whole when, of its maker, %s',
        async (_what, happens, gone, next) => {
            // Given - dev makes one, and something happens to dev as its disk is copied
            const on = await midway(happens);

            // When - the make ends, and dev asks for another of that name
            const { calls } = asking(on);
            const made = await calls('machines.create', { image: 'base', name: 'new' });
            const again = await calls('machines.create', { image: 'base', name: 'new' });

            // Then - it is whole, its record says who made it, and what dev asks next is judged as it stands now
            expect(made).toContain('"id":"new"');
            expect(again).toContain(next);
            const shown = await ask(on, 'machines', 'show', 'new');
            const maker = `"maker":{"creation":"${dev.creation}","id":"dev","name":"dev"${gone}}`;
            expect(shown.replaceAll(/\s+/gu, '')).toContain(maker);
            expect(shown.replaceAll(/\s+/gu, '')).toContain('"proof":"proved"');
        },
    );

    test.each([
        [
            'before its disk is copied',
            / clone base /u,
            [],
            { gone: /^\{"id":"new"/u, state: 'not-made' },
        ],
        [
            'once its disk is copied',
            / set new /u,
            [{ name: 'new', recorded: false, running: false }],
            { gone: /^machine\.unproved/u, state: 'stopped' },
        ],
    ])(
        'a make the engine was cut in, %s, is there with its maker at the next start: a retry makes no second one, and it deletes what has no disk or leaves it to the owner',
        async (_what, step, left, { gone, state }) => {
            // Given - what the memory holds at that step of a make of dev, and an engine started over it
            const cut: Row[] = [];
            const before = await midway(async (fleet) => {
                const rows = await fleet.rows();
                cut.push(...rows.filter(({ key }) => key === 'new'));
            }, step);
            const size = { cpus: '2', image: 'base', name: 'new' };
            await asking(before).calls('machines.create', size);
            const on = await managing(left, { planted: [...planted, ...cut] });

            // When - the fleet is listed, and dev asks for that one again
            const listed = await ask(on, 'machines', 'list');
            const again = await asking(on).calls('machines.create', size);

            // Then - it is there under dev, not made, and the retry is refused and makes none
            const { machines } = strict(listed, fleetOf);
            const maker = { ...dev, name: 'dev' };
            expect(cut).not.toStrictEqual([]);
            expect(machines.find((one) => one.id === 'new')).toMatchObject({
                maker,
                state,
            });
            expect(again).toMatch(/^machine\.taken/u);
            await expect(names(on)).resolves.toStrictEqual(['dev', 'new']);
            const mark = await marked(on, 'new');
            expect(mark.includes(':') ? mark : await deletes(on, 'new', dev, mark)).toMatch(gone);
        },
    );

    test('a make whose maker went away with its door leaves no guest and no record', async () => {
        // Given - dev makes one, and the connection it asked through ends once its disk was copied
        const [context, cancel] = withCancel(background());
        const on = await midway(async (fleet) => {
            await deleted(fleet);
            cancel();
            throw new Error('the run was killed');
        }, / set new /u);

        // When - the make ends
        const input = { image: 'base', name: 'new' };
        const made = await asking(on).calls('machines.create', input, context);

        // Then - nothing of it is left, in the memory or in the hypervisor
        expect(made).not.toContain('"id":"new"');
        await expect(names(on)).resolves.toStrictEqual([]);
        const rows = await on.rows();
        expect(rows.filter(({ key }) => key.startsWith('new'))).toStrictEqual([]);
        const held = on.double.run({ argv: ['tart', 'list', '--format', 'json'] });
        expect(held.stdout).not.toContain('new');
    });

    test('a machine whose maker is gone is deleted by its owner alone, whatever has the name of its maker', async () => {
        // Given - lab, which dev made, its mark, and dev deleted, then made again by the owner with the same scope
        const on = await managing([child]);
        const mark = await marked(on, 'lab');
        await deleted(on);

        // When - dev, then one made under its name since, delete lab, and its owner does
        const late = await deletes(on, 'lab', dev, mark);
        const [exit] = await on.run('machines', 'delete', 'lab', '--confirm', 'lab');

        // Then - the machine is refused, and the owner is not
        expect(late).toMatch(/^engine\.unknown-asker/u);
        expect(exit).toBe(0);
        await expect(names(on)).resolves.toStrictEqual([]);
    });

    test('a cleanup leaves what a machine made, stopped or not, to who made it and to the owner who names it', async () => {
        // Given - lab, a throwaway dev made, and one the owner made, both stopped
        const mine = { ephemeral: true, name: 'mine', running: false, whole: true };
        const on = await managing([{ ...child, ephemeral: true }, mine], {
            guests: { says: (line) => (line.startsWith('/bin/df ') ? free : undefined) },
        });

        // When - the owner cleans up
        const [exit, out] = await on.run('machines', 'cleanup', '--yes');

        // Then - the owner's throwaway alone is deleted
        expect([exit, out.includes('lab')]).toStrictEqual([0, false]);
        await expect(names(on)).resolves.toStrictEqual(['dev', 'lab']);
    });
});
