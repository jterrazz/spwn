import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import { running, smallDisk, taken } from '../../../contract/modes.ts';
import type { Host } from '../../../internal/application/gateway/host.ts';
import type { Machine } from '../../../internal/domain/machine.ts';

// value: the disk of the image of the suite, in gigabytes, and of every machine the suite lays.
export const imageDisk = 50;

// value: the image every host of the suite holds, which a machine is made from.
export const image = 'base';

// value: one case of the suite: what it says, and what it read beside what it wants, which the test compares whole.
export type Case = {
    readonly name: string;
    readonly run: () => Promise<readonly [got: unknown, want: unknown]>;
};

export type Open = (...fleet: readonly Machine[]) => Host;

const context = background();
const dev: Machine = { name: 'dev', state: 'stopped' };
const lab: Machine = { name: 'lab', state: 'running' };

// value: the fleet as the suite compares it: names and states, whatever system a host knows of each.
async function seen(host: Host): Promise<readonly Machine[]> {
    return (await host.machines(context)).map((one) => ({ name: one.name, state: one.state }));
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
export function reads(open: Open): readonly Case[] {
    return [
        {
            name: 'the fleet is answered in the order of the names',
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
                return [await code(open(dev).watch(done, async () => {})), ''];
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

function acts(open: Open): readonly Case[] {
    return [
        {
            name: 'a started machine is running when Start returns',
            run: async () => {
                const host = open(dev, lab);
                await host.start(context, 'dev');
                return [await seen(host), [{ name: 'dev', state: 'running' }, lab]];
            },
        },
        {
            name: 'a stopped machine is stopped when Stop returns, and stays in the fleet',
            run: async () => {
                const host = open(dev, lab);
                await host.stop(context, 'lab');
                return [await seen(host), [dev, { name: 'lab', state: 'stopped' }]];
            },
        },
        {
            name: 'a deleted machine leaves the fleet, and a running one is refused and stays',
            run: async () => {
                const host = open(dev, lab);
                await host.delete(context, 'dev');
                const refused = await code(host.delete(context, 'lab'));
                return [[refused, await seen(host)], [running.code, [lab]]];
            },
        },
        {
            name: 'a machine made is in the fleet, stopped, and none is made over a name the fleet holds',
            run: async () => {
                const host = open(dev, lab);
                const order = { ephemeral: false, image, mounts: [], size: { cpus: 0, disk: 0, memory: 0 } };
                await host.create(context, { ...order, name: 'new' });
                const refused = await code(host.create(context, { ...order, name: 'dev' }));
                return [
                    [refused, await seen(host)],
                    [taken.code, [dev, lab, { name: 'new', state: 'stopped' }]],
                ];
            },
        },
        ...sized(open),
    ];
}

function sized(open: Open): readonly Case[] {
    return [
        {
            name: 'a throwaway is listed as one, and a disk asked under the image\'s is refused and makes nothing',
            run: async () => {
                const host = open(dev);
                const order = { ephemeral: false, image, mounts: [], size: { cpus: 0, disk: 0, memory: 0 } };
                await host.create(context, { ...order, ephemeral: true, name: 'tmp' });
                const refused = await code(
                    host.create(context, { ...order, name: 'tiny', size: { cpus: 0, disk: 1, memory: 0 } }),
                );
                const fleet = await host.machines(context);
                return [
                    [refused, fleet.map((one) => [one.name, one.ephemeral === true, one.name === 'tmp' ? one.disk : 0])],
                    [smallDisk.code, [['dev', false, 0], ['tmp', true, imageDisk]]],
                ];
            },
        },
        {
            name: 'a stopped machine is resized, a running one refused',
            run: async () => {
                const host = open(dev, lab);
                const refused = await code(
                    host.resize(context, 'lab', { cpus: 0, disk: imageDisk + 10, memory: 0 }),
                );
                await host.resize(context, 'dev', { cpus: 0, disk: imageDisk + 10, memory: 0 });
                const [first] = await host.machines(context);
                return [[refused, first?.disk], [running.code, imageDisk + 10]];
            },
        },
        {
            name: 'a stopped machine renamed is in the fleet by its new name alone; a running one, or a name taken, is refused',
            run: async () => {
                const host = open(dev, lab, { name: 'old', state: 'stopped' });
                const ran = await code(host.rename(context, 'lab', 'build'));
                const held = await code(host.rename(context, 'dev', 'old'));
                await host.rename(context, 'dev', 'build');
                return [
                    [ran, held, await seen(host)],
                    [
                        running.code,
                        taken.code,
                        [{ name: 'build', state: 'stopped' }, lab, { name: 'old', state: 'stopped' }],
                    ],
                ];
            },
        },
    ];
}

// invariant: every adapter of Host passes this suite, the fake included: it is what licenses the fake to stand for
// the real one in every other proof. open answers a host that holds exactly the machines it is given.
export function host(open: Open): readonly Case[] {
    return [...reads(open), ...acts(open)];
}
