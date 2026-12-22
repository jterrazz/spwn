import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import { noMachine, running, smallDisk } from '../../../contract/modes.ts';
import type { Host as Port } from '../../../internal/application/gateway/host.ts';
import type { Machine, Order } from '../../../internal/domain/machine.ts';

// value: the disk of the image of the suite, in gigabytes, and of every machine the suite lays.
export const imageDisk = 50;

// value: the image every host of the suite holds.
export const image = 'base';

// value: one case of the suite: what it says, and what it read beside what it wants, which the test compares whole.
export type Case = {
    readonly name: string;
    readonly run: () => Promise<readonly [got: unknown, want: unknown]>;
};

// value: what opens a host of the adapter under proof, holding exactly the machines it is given.
export type Open = (...fleet: readonly Machine[]) => Port;

const context = background();
const dev: Machine = { id: 'dev', name: 'Dev', state: 'stopped' };
const lab: Machine = { id: 'lab', name: 'Lab Box', state: 'running' };

// value: a machine ordered from the image every host of the suite holds, kept, of the image's size.
const order: Order = {
    ephemeral: false,
    id: '',
    image,
    mounts: [],
    name: '',
    network: 'nat',
    size: { cpus: 0, disk: 0, memory: 0 },
};

// value: the fleet as the suite compares it: ids, names and states, whatever system a host knows of each.
async function seen(host: Port): Promise<readonly Machine[]> {
    const fleet = await host.machines(context);
    return fleet.map((one) => ({ id: one.id, name: one.name, state: one.state }));
}

// value: the code a failure of the host carries, empty when it answered.
async function code(done: Promise<unknown>): Promise<string> {
    try {
        await done;
        return '';
    } catch (error) {
        return from(error).mode.code;
    }
}

// invariant: every adapter of Host passes the half of the suite that only reads, the adapter that never acts
// included: the fleet, a watch, a command run.
function reads(open: Open): readonly Case[] {
    return [
        {
            name: 'the fleet is answered in the order of the ids',
            run: async () => [await seen(open(lab, dev)), [dev, lab]],
        },
        {
            name: 'a host with no machine answers an empty fleet',
            run: async () => [await open().machines(context), []],
        },
        {
            name: 'a watch ends when its context is done',
            run: async () => {
                const [done, cancel] = withCancel(context);
                cancel();
                return [
                    await code(open(dev).watch(done, async () => await Promise.resolve(false))),
                    '',
                ];
            },
        },
        {
            name: 'a command that ran and failed is an answer, with its exit status',
            run: async () => [
                await open(lab).run(context, 'lab', ['sh', '-c', 'echo up; exit 3']),
                { exit: 3, output: 'up\n' },
            ],
        },
    ];
}

function lives(open: Open): readonly Case[] {
    return [
        {
            name: 'a started machine is running when Start returns',
            run: async () => {
                const host = open(dev, lab);
                await host.start(context, 'dev');
                return [await seen(host), [{ ...dev, state: 'running' }, lab]];
            },
        },
        {
            name: 'a stopped machine is stopped when Stop returns, and stays in the fleet',
            run: async () => {
                const host = open(dev, lab);
                await host.stop(context, 'lab');
                return [await seen(host), [dev, { ...lab, state: 'stopped' }]];
            },
        },
        {
            name: 'a deleted machine leaves the fleet, and a running one is refused and stays',
            run: async () => {
                const host = open(dev, lab);
                await host.delete(context, 'dev');
                const refused = await code(host.delete(context, 'lab'));
                return [
                    [refused, await seen(host)],
                    [running.code, [lab]],
                ];
            },
        },
    ];
}

function makes(open: Open): readonly Case[] {
    return [
        {
            name: 'a machine made is in the fleet by its id and its name, stopped, and an id the fleet holds takes the next number free',
            run: async () => {
                const host = open(dev, lab, { id: 'dev-2', name: 'Dev Again', state: 'stopped' });
                const fresh = await host.create(context, { ...order, id: 'new', name: 'New One' });
                const clashed = await host.create(context, {
                    ...order,
                    id: 'dev',
                    name: 'Dev Too',
                });
                return [
                    [fresh, clashed, await seen(host)],
                    [
                        'new',
                        'dev-3',
                        [
                            dev,
                            { id: 'dev-2', name: 'Dev Again', state: 'stopped' },
                            { id: 'dev-3', name: 'Dev Too', state: 'stopped' },
                            lab,
                            { id: 'new', name: 'New One', state: 'stopped' },
                        ],
                    ],
                ];
            },
        },
        {
            name: "a throwaway is listed as one, and a disk asked under the image's is refused and makes nothing",
            run: async () => {
                const host = open(dev);
                await host.create(context, { ...order, ephemeral: true, id: 'tmp', name: 'tmp' });
                const tiny = {
                    ...order,
                    id: 'tiny',
                    name: 'tiny',
                    size: { ...order.size, disk: 1 },
                };
                const refused = await code(host.create(context, tiny));
                const fleet = await host.machines(context);
                const read = fleet.map((one) => [one.id, one.ephemeral === true, one.disk ?? 0]);
                return [
                    [refused, read],
                    [
                        smallDisk.code,
                        [
                            ['dev', false, 0],
                            ['tmp', true, imageDisk],
                        ],
                    ],
                ];
            },
        },
    ];
}

function changes(open: Open): readonly Case[] {
    return [
        {
            name: 'a stopped machine is resized, a running one refused',
            run: async () => {
                const host = open(dev, lab);
                const size = { ...order.size, disk: imageDisk + 10 };
                const refused = await code(host.resize(context, 'lab', size));
                await host.resize(context, 'dev', size);
                const [first] = await host.machines(context);
                return [
                    [refused, first?.disk],
                    [running.code, imageDisk + 10],
                ];
            },
        },
        {
            name: 'a machine renamed keeps its id and takes the new name alone, stopped or running; one not there is refused',
            run: async () => {
                const host = open(dev, lab);
                await host.rename(context, 'lab', 'Build Box');
                await host.rename(context, 'dev', 'Été');
                const gone = await code(host.rename(context, 'ghost', 'Ghost'));
                const renamed = [
                    { ...dev, name: 'Été' },
                    { ...lab, name: 'Build Box' },
                ];
                return [
                    [gone, await seen(host)],
                    [noMachine.code, renamed],
                ];
            },
        },
    ];
}

// invariant: every adapter of Host passes this suite, which licenses the fake to stand for the real one in a proof.
export function suite(open: Open): readonly Case[] {
    return [...reads(open), ...lives(open), ...makes(open), ...changes(open)];
}
