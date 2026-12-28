import { planning } from '../../../../../kernel/call/call.ts';
import { given, named } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/__tests__/environment/fake.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { image } from '../../../__tests__/machine/gateway.ts';
import { keep, keepOwn, made } from '../../../__tests__/machine/owned.ts';
import { own } from '../../../composition.ts';
import { store, unread, written } from '../../../internal/infrastructure/own/record.ts';

const context = background();

type Input = Readonly<Partial<Record<string, string>>>;

// value: the context of a change whose word was typed: the name of what it destroys, or the yes.
function worded(input: Input) {
    return input.name === undefined ? given(context) : named(given(context), input.name);
}

// value: the calls of a fleet over a technology held in memory, each asked for its plan or run with its word given.
function over(shelf: ReturnType<typeof inProcess>, technology: Technology) {
    const fleet = own({
        clock: () => made,
        open: async () => await Promise.resolve(fake(technology)),
        shelf,
    });
    const ask = async (name: string, input: Input, plans: boolean): Promise<unknown> => {
        const call = fleet.calls.find((one) => one.meta().name === name);
        return await call
            ?.invoke(plans ? planning(context) : worded(input), JSON.stringify(input))
            .catch((error: unknown) => from(error).mode.code);
    };
    const held = async (): Promise<unknown> => [technology.asked(), await shelf.all(context)];
    return { ask, held, technology };
}

// value: a fleet of four guests: Work, which runs, Rest, which is stopped, and two throwaways, one of them running.
function fleetOf() {
    const shelf = inProcess();
    const technology = new Technology(
        { name: 'dev', running: true },
        { disk: 40, identity: 'rest-guest', name: 'rest' },
        { identity: 'tmp-1-guest', name: 'tmp-1' },
        { name: 'tmp-2', running: true },
    );
    keep(shelf, 'dev', 'linux', 'Work');
    keepOwn(shelf, 'rest', 'rest-guest', 'Rest');
    for (const id of ['tmp-1', 'tmp-2']) {
        const guest = `${id}-guest`;
        const record = {
            ephemeral: true,
            guest,
            id,
            image,
            made: '2026-11-30T09:00:00Z',
            name: id,
        };
        shelf.plant(store.name, id, written({ ...record, system: 'linux' }));
    }
    return over(shelf, technology);
}

// value: three machines of macOS, two of which run.
function macsOf() {
    const shelf = inProcess();
    const technology = new Technology(
        { name: 'one', running: true },
        { name: 'two', running: true },
        { name: 'three' },
    );
    for (const id of ['one', 'two', 'three']) {
        technology.mac(id);
        keep(shelf, id, 'macos', id);
    }
    return over(shelf, technology);
}

const refused = [
    ['machines.delete', { name: 'dev' }, 'machine.running'],
    ['machines.delete', { name: 'nowhere' }, 'machine.no-machine'],
    ['machines.edit', { machine: 'dev', memory: '4G' }, 'machine.running'],
    ['machines.edit', { machine: 'rest', name: 'Work' }, 'machine.taken'],
    ['machines.edit', { disk: '10G', machine: 'rest' }, 'machine.small-disk'],
    ['machines.edit', { machine: 'rest' }, 'machine.unasked'],
    ['machines.edit', { machine: 'dev' }, 'machine.unasked'],
    ['machines.cleanup', { machine: 'rest' }, 'machine.kept'],
    ['machines.stop', { machine: 'nowhere' }, 'machine.no-machine'],
    ['machines.restart', { machine: 'nowhere' }, 'machine.no-machine'],
] as const;

// invariant: a change foretold names what the change then acts on, asks no word, and touches no guest and no record; it is
// refused in the words the change is refused with.
describe('foretold', () => {
    test.each([
        [
            'machines.delete',
            { name: 'Rest' },
            [
                'Delete Rest (rest), its disk and everything on it, and forget what Spwn kept about it',
            ],
            ['machine.machines/rest', 'vms/vms/rest'],
        ],
        [
            'machines.cleanup',
            {},
            [
                'Delete tmp-1 (tmp-1), its disk and everything on it, and forget what Spwn kept about it',
                'Leave tmp-2 (tmp-2), which runs',
            ],
            ['machine.machines/tmp-1', 'vms/vms/tmp-1'],
        ],
        [
            'machines.stop',
            { machine: 'Work' },
            ['Stop Work (dev), its disk kept; what runs on it and was not saved is lost'],
            ['machine.machines/dev'],
        ],
        [
            'machines.stop',
            { machine: 'Rest' },
            ['Leave Rest (rest) stopped, and settle what an interrupted start left on it'],
            ['machine.machines/rest'],
        ],
        ['machines.edit', { machine: 'Rest', name: 'Rest' }, ['Leave Rest (rest) as it is'], []],
        [
            'machines.edit',
            { cpus: '4', disk: '64G', machine: 'Rest', name: 'Night' },
            [
                'Give Rest (rest) 4 CPUs, a disk of 64 GiB',
                'Rename Rest (rest) to Night, its id kept',
            ],
            ['machine.machines/rest'],
        ],
        [
            'machines.edit',
            { machine: 'Work', name: 'Day' },
            ['Rename Work (dev) to Day, its id kept'],
            ['machine.machines/dev'],
        ],
    ])('%s %j says what it would do and does none of it', async (name, input, steps, writes) => {
        // Given - a fleet, and what it holds
        const { ask, held } = fleetOf();
        const before = await held();

        // When - the change is asked for its plan, with no word given
        const plan = await ask(name, input, true);

        // Then - its steps name the machine by its name and its id, and nothing moved
        expect(plan).toStrictEqual({ steps, writes });
        const after = await held();
        expect(after).toStrictEqual(before);
    });

    test('a restart says the stop it makes, then the steps of the start', async () => {
        // Given - a machine that runs and one that does not
        const { ask, held } = fleetOf();
        const before = await held();

        // When - each restart is asked for its plan, then the start of the stopped one
        const running = await ask('machines.restart', { machine: 'dev' }, true);
        const stopped = await ask('machines.restart', { machine: 'rest' }, true);
        const start = await ask('machines.start', { name: 'rest' }, true);

        // Then - the first opens with the stop, and the second is the start alone
        expect(running).toHaveProperty(
            ['steps', 0],
            'Stop Work (dev), its disk kept; what runs on it and was not saved is lost',
        );
        expect(running).toHaveProperty(['steps', 1], 'Boot Work (dev) behind this Mac');
        expect(stopped).toStrictEqual(start);
        const after = await held();
        expect(after).toStrictEqual(before);
    });

    test.each(refused)(
        '%s %j is refused %s by its plan as by itself',
        async (name, input, code) => {
            // Given - the same fleet twice
            const [foretold, asked] = [fleetOf(), fleetOf()];

            // Then - one refusal for both
            expect([
                await foretold.ask(name, input, true),
                await asked.ask(name, input, false),
            ]).toStrictEqual([code, code]);
        },
    );

    test('a restart of a third machine running macOS is refused by its plan as by itself', async () => {
        // Given - two machines running macOS, and a third that is stopped
        const [foretold, asked] = [macsOf(), macsOf()];
        const third = { machine: 'three' };

        // When - its restart is foretold, then asked
        const codes = [
            await foretold.ask('machines.restart', third, true),
            await asked.ask('machines.restart', third, false),
        ];

        // Then - one refusal for both, and nothing was started
        expect(codes).toStrictEqual(['machine.two-macs', 'machine.two-macs']);
        expect(foretold.technology.asked().filter((one) => one.startsWith('boot'))).toStrictEqual(
            [],
        );
    });

    test.each([
        ['machines.start', { name: 'half' }],
        ['machines.restart', { machine: 'half' }],
        ['machines.stop', { machine: 'half' }],
        ['machines.edit', { machine: 'half', name: 'Other' }],
    ])(
        '%s of a machine declared and not made is refused by its plan as by itself',
        async (name, input) => {
            // Given - a machine whose record waits for its guest
            const shelf = inProcess();
            keep(shelf, 'half', unread);
            const { ask } = over(shelf, new Technology());

            const before = await shelf.all(context);

            // When - it is foretold, then asked
            const answers = [await ask(name, input, true), await ask(name, input, false)];
            const after = await shelf.all(context);

            // Then - one refusal for both, and nothing written
            expect(answers).toStrictEqual(['machine.unmade', 'machine.unmade']);
            expect(after).toStrictEqual(before);
        },
    );

    test('a cleanup deletes the very machines its plan named', async () => {
        // Given - the plan of a cleanup
        const { ask, technology } = fleetOf();
        const plan = JSON.stringify(await ask('machines.cleanup', {}, true));

        // When - the cleanup runs
        const done = await ask('machines.cleanup', {}, false);

        // Then - one machine is gone, the one named, and the one that runs is there
        expect(done).toMatchObject({ deleted: ['tmp-1'], running: ['tmp-2'] });
        expect(plan).toContain('Delete tmp-1');
        expect(technology.asked().filter((one) => one.startsWith('delete'))).toStrictEqual([
            'delete tmp-1',
        ]);
    });
});
