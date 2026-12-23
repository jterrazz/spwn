import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { keys } from '../../../composition.ts';
import type { CreateInput } from '../../../contract/inputs.ts';
import type { Machinefiles } from '../../../internal/application/gateway/host.ts';
import { instance } from '../../../internal/application/instance.ts';
import { Machines } from '../../../internal/application/machines.ts';
import type { Order } from '../../../internal/domain/machine.ts';
import { unshared } from '../../../internal/domain/machine.ts';
import { Host } from '../__setup__/host.adapter.ts';

const context = background();

// value: a host that keeps each order it was given, as it made it.
class Ordered extends Host {
    readonly orders: Order[] = [];

    override async create(given: Context, order: Order): Promise<string> {
        this.orders.push(order);
        return await super.create(given, order);
    }
}

// value: a create's input as the command line hands it, every flag left out but those given.
function asked(given: Partial<CreateInput>): CreateInput {
    const input: CreateInput = {
        cpus: '',
        disk: '',
        ephemeral: '',
        from: '',
        image: '',
        memory: '',
        mount: '',
        name: 'dev',
        network: '',
        press: '',
        preview: '',
        ...given,
    };
    return input;
}

// value: Machinefiles of the proofs, each by its name, as its chain resolves it; and each follow asked, in order.
function files(
    declared: Readonly<Record<string, Readonly<Record<string, string>>>>,
): Machinefiles & {
    readonly followed: string[];
} {
    const followed: string[] = [];
    return {
        follow: async (_context, machine, file) => {
            followed.push(`${machine} ${file}`);
            await Promise.resolve();
        },
        followed,
        promised: async () => await Promise.resolve<'unread' | undefined>(undefined),
        resolved: async (_context, file) => {
            const found = declared[file];
            if (found === undefined) {
                throw new Error(`no file ${file}`);
            }
            return await Promise.resolve(new Map(Object.entries(found)));
        },
    };
}

const workshop = {
    image: '"@spwn/ubuntu-24.04"',
    size: '{"cpus":16,"memory":"42G","disk":"256G"}',
};

describe('instance', () => {
    test('a CPU count keeps the size code and gives no storage advice', () => {
        // Given - the same key reads counts and storage sizes
        const size = keys().find((key) => key.name === 'size');

        // When - a CPU count is fractional or text and memory is a number
        const reasons = ['{"cpus":1.5}', '{"cpus":"2"}', '{"memory":4}'].map((raw) => {
            const failure = held(size?.accepts?.(raw));
            return [
                failure?.mode.code,
                failure?.repair.includes('positive whole number'),
                failure?.repair.includes('8G'),
            ];
        });

        // Then - each repair describes only the invalid quantity
        expect(reasons).toStrictEqual([
            ['machine.bad-size', true, false],
            ['machine.bad-size', true, false],
            ['machine.bad-size', false, true],
        ]);
    });

    // invariant: a machine made `--from` a Machinefile is an instance of it (ADR-029, I1): the file's image and size are
    // its defaults (K7), and it follows the file once made, nothing applied.
    test("a create --from takes the file's image and size, then follows the file", async () => {
        // Given - a host and the file @fleet/berth-workshop, which names an image and a size
        const host = new Ordered();
        const read = files({ '@fleet/berth-workshop': workshop });
        const machines = new Machines({ host, pages: [], unshared });

        // When - a machine is made from it
        const made = await instance(
            machines,
            read,
            context,
            asked({ from: '@fleet/berth-workshop' }),
        );

        // Then - it was made from ubuntu-24.04 at the file's size, and follows the file
        expect([made.id, host.orders.map((one) => [one.image, one.size])]).toStrictEqual([
            'dev',
            [['ubuntu-24.04', { cpus: 16, disk: 256, memory: 43_008 }]],
        ]);
        expect(read.followed).toStrictEqual(['dev @fleet/berth-workshop']);
    });

    // invariant: a flag typed at the create wins over the file's default, key by key: two instances of one file differ
    // by what each was told alone (ADR-029: `--memory 32G`).
    test('a flag typed wins over the default of the file, and the rest keeps it', async () => {
        // Given - a host and the same file
        const host = new Ordered();
        const read = files({ '@fleet/berth-workshop': workshop });
        const machines = new Machines({ host, pages: [], unshared });

        // When - an instance is made with its own memory
        await instance(
            machines,
            read,
            context,
            asked({ from: '@fleet/berth-workshop', memory: '32G', name: 'mini' }),
        );

        // Then - its memory is the flag's, its processors and disk the file's
        expect(host.orders.map((one) => one.size)).toStrictEqual([
            { cpus: 16, disk: 256, memory: 32_768 },
        ]);
    });

    test.each([
        '{"cpus":0}',
        '{"cpus":-2}',
        '{"cpus":9007199254740992}',
        '{"memory":"0G"}',
        '{"memory":"1KB"}',
        '{"disk":"999M"}',
        '{"disk":"1000000G"}',
    ])('a default of %s makes nothing, until flags replace it', async (size) => {
        // Given - a file whose size no machine could have
        const host = new Ordered();
        const read = files({ bad: { ...workshop, size } });
        const machines = new Machines({ host, pages: [], unshared });
        const making = async (flags: Partial<CreateInput>) =>
            await instance(machines, read, context, asked({ from: 'bad', ...flags }));

        // When - a machine is made from it, then again with a flag for each quantity
        const [bare] = await Promise.allSettled([making({})]);
        const before = [...host.orders];
        const made = await making({ cpus: '1', disk: '256G', memory: '4G' });

        // Then - the first is refused with nothing cloned, and the second is made and follows the file
        expect([
            bare.status === 'rejected' && String(bare.reason).includes('machine.bad-size'),
            before,
            made.id,
            read.followed,
        ]).toStrictEqual([true, [], 'dev', ['dev bad']]);
    });

    // invariant: a file whose defaults are no image or no size makes nothing and follows nothing; a file that cannot be
    // read the same; a build handed no reader makes nothing from a file.
    test.each([
        ['an image that is a path', { image: '"images/ubuntu"' }, 'machine.no-image'],
        ['a size with a stray key', { size: '{"gpus":1}' }, 'machine.bad-size'],
        ['a file the reader refuses', undefined, 'machine.bad-machinefile: bad: no file bad'],
    ])('%s makes nothing', async (_said, declared, code) => {
        // Given - a host and a file with that default, or no file of that name
        const host = new Ordered();
        const read = files(declared === undefined ? {} : { bad: declared });
        const machines = new Machines({ host, pages: [], unshared });

        // When - a machine is made from it
        let refused = '';
        try {
            await instance(machines, read, context, asked({ from: 'bad' }));
        } catch (error) {
            refused = error instanceof Error ? error.message : String(error);
        }

        // Then - it is refused in the words of a create, and nothing was made or followed
        expect([refused.startsWith(code), host.orders, read.followed]).toStrictEqual([
            true,
            [],
            [],
        ]);
    });

    // invariant: a create tied to a preview is refused before it makes anything, when the preview is not the engine's of
    // that file as it stands, when its word is not its own, and when it names no file at all.
    test.each([
        ['a preview nobody read', 'base', 'unread', 'machine.preview-unread'],
        ['a preview that covers no plan', 'base', 'uncoverable', 'machine.preview-uncoverable'],
        ['a word already used', 'base', 'spent', 'machine.press-needed'],
        ['a preview and no file', '', undefined, 'machine.preview-unread'],
    ] as const)('%s makes nothing', async (_said, from, why, code) => {
        // Given - a host and a reader that ties no create to a preview, for that reason
        const host = new Ordered();
        const read = {
            ...files({ base: workshop }),
            promised: async () => await Promise.resolve(why),
        };
        const machines = new Machines({ host, pages: [], unshared });

        // When - a machine is made with a preview and a word
        const refused = await instance(
            machines,
            read,
            context,
            asked({ from, press: 'mine', preview: 'shown' }),
        ).then(
            () => undefined,
            (error: unknown) => held(error)?.mode.code,
        );

        // Then - it is refused by its mode, and nothing was made or followed
        expect([refused, host.orders, read.followed]).toStrictEqual([code, [], []]);
    });

    test('a build that reads no Machinefile makes nothing from one', async () => {
        // Given - a host and no reader
        const host = new Ordered();
        const machines = new Machines({ host, pages: [], unshared });

        // When - a machine is made from a file
        let refused = '';
        try {
            await instance(machines, undefined, context, asked({ from: '@fleet/berth-workshop' }));
        } catch (error) {
            refused = error instanceof Error ? error.message : String(error);
        }

        // Then - it is refused, and nothing was made
        expect([refused.startsWith('machine.host-failed'), host.orders]).toStrictEqual([true, []]);
    });

    // invariant: a follow refused once the machine is made leaves the machine made, and the refusal names the machine
    // and the file it does not follow, with why.
    test('a follow refused after the create leaves the machine made, and its error names the machine', async () => {
        // Given - a host and a file whose follow is refused, as when the machine made cannot be opened
        const host = new Ordered();
        const read = {
            ...files({ '@fleet/berth-workshop': workshop }),
            follow: async () => {
                await Promise.reject(new Error('dev could not be opened'));
            },
        };
        const machines = new Machines({ host, pages: [], unshared });

        // When - a machine is made from it
        let refused = '';
        try {
            await instance(machines, read, context, asked({ from: '@fleet/berth-workshop' }));
        } catch (error) {
            refused = error instanceof Error ? error.message : String(error);
        }

        // Then - the machine was made and is kept, and the error says so by its name
        const { machines: kept } = await machines.list(context, {});
        expect([refused, host.orders.length, kept.map((one) => one.id)]).toStrictEqual([
            'machine.unfollowed: dev was made, and follows no @fleet/berth-workshop: dev could not be opened',
            1,
            ['dev'],
        ]);
    });

    // invariant: `image:` and `size:` are keys of a Machinefile this brick owns (K7): each plans nothing, and refuses a
    // document that is no image's name or no size.
    test('the keys image and size plan nothing and refuse what is no image or no size', async () => {
        // Given - the brick's keys
        const given = keys();
        const accepts = (at: number, raw: string): string | undefined =>
            given[at]?.accepts?.(raw)?.message;

        // When - each is handed a document it reads and one it refuses
        const said = [
            accepts(0, '"@spwn/macos-xcode"'),
            accepts(0, '3'),
            accepts(1, '{"cpus":4,"memory":"8G","disk":"40G"}'),
            accepts(1, '[1]'),
        ];

        // Then - the names are image and size, the good documents are read, and the others refused
        expect(given.map((one) => one.name)).toStrictEqual(['image', 'size']);
        expect(said).toStrictEqual([
            undefined,
            'machine.no-image: 3',
            undefined,
            'machine.bad-size: [1]',
        ]);
    });
});
