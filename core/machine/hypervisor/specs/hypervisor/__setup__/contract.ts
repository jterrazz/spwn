import { background } from '../../../../../kernel/confirmation/context.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import type { Guest } from '../../../contract/hypervisor.ts';
import { halted, missing, running, taken, unlocked, unpinned } from '../../../contract/modes.ts';
import type { Technology } from '../../../internal/application/gateway/technology.ts';
import { proved } from '../../../internal/domain/proof.ts';

// value: an adapter of the technology opened on the guests it is told, each there and running or stopped.
export type Open = (...guests: readonly Partial<Guest>[]) => Promise<Technology>;

// value: one case of a suite: what it says, and what it read beside what it wants, which the test compares whole.
export type Case = {
    readonly name: string;
    readonly run: () => Promise<readonly [got: unknown, want: unknown]>;
};

const context = background();

function guest(name: string, runs = false): Guest {
    return { disk: 0, name, running: runs };
}

// value: the code a failure carries, empty when it answered.
export async function code(done: Promise<unknown>): Promise<string> {
    try {
        await done;
        return '';
    } catch (error) {
        return from(error).mode.code;
    }
}

const another = proved('other', 1, { read: true });

function lists(open: Open): readonly Case[] {
    return [
        {
            name: 'the guests are listed sorted, each running or not',
            run: async () => {
                const opened = await open(guest('zeta', true), guest('alpha'));
                return [await opened.guests(context), [guest('alpha'), guest('zeta', true)]];
            },
        },
        {
            name: 'no guest is no guest listed',
            run: async () => {
                const opened = await open();
                return [await opened.guests(context), []];
            },
        },
        {
            name: 'a running guest that leased nothing has no address, on either network',
            run: async () => {
                const opened = await open(guest('dev', true));
                const addresses = [
                    await opened.address(context, 'dev', 'behind', 1),
                    await opened.address(context, 'dev', 'bridged', 1),
                ];
                return [addresses, ['', '']];
            },
        },
        {
            name: 'a stop ends the run, as the guests say after it',
            run: async () => {
                const opened = await open(guest('dev', true));
                await opened.stop(context, 'dev');
                return [await opened.guests(context), [guest('dev')]];
            },
        },
        {
            name: "a bridged boot without the proof of this guest's lockdown is refused and boots nothing",
            run: async () => {
                const said: unknown[] = [];
                for (const proof of [undefined, another]) {
                    const opened = await open(guest('dev'));
                    const refused = await code(
                        opened.bridge(context, 'dev', { onto: 'en0', proof, shares: [] }),
                    );
                    said.push(refused, await opened.guests(context));
                }
                return [said, [unlocked.code, [guest('dev')], unlocked.code, [guest('dev')]]];
            },
        },
    ];
}

function changes(open: Open): readonly Case[] {
    return [
        {
            name: 'a stopped guest deleted is no longer listed',
            run: async () => {
                const opened = await open(guest('dev'), guest('lab'));
                await opened.delete(context, 'dev');
                return [await opened.guests(context), [guest('lab')]];
            },
        },
        {
            name: 'a running guest is not deleted, and still runs',
            run: async () => {
                const opened = await open(guest('dev', true));
                const refused = await code(opened.delete(context, 'dev'));
                return [
                    [refused, await opened.guests(context)],
                    [running.code, [guest('dev', true)]],
                ];
            },
        },
        {
            name: 'a stopped guest renamed is listed under its new name alone',
            run: async () => {
                const opened = await open(guest('dev'), guest('lab'));
                await opened.rename(context, 'dev', 'build');
                return [await opened.guests(context), [guest('build'), guest('lab')]];
            },
        },
        {
            name: 'a guest is renamed neither while it runs nor onto a name a guest holds',
            run: async () => {
                const opened = await open(guest('dev', true), guest('base'), guest('lab'));
                const ran = await code(opened.rename(context, 'dev', 'build'));
                const held = await code(opened.rename(context, 'base', 'lab'));
                return [
                    [ran, held, await opened.guests(context)],
                    [running.code, taken.code, [guest('base'), guest('dev', true), guest('lab')]],
                ];
            },
        },
        {
            name: 'a guest is made from no guest that is not there, and never over one that is',
            run: async () => {
                const opened = await open(guest('base'), guest('dev'));
                const gone = await code(opened.create(context, 'lab', 'gone'));
                const over = await code(opened.create(context, 'dev', 'base'));
                return [
                    [gone, over, await opened.guests(context)],
                    [missing.code, taken.code, [guest('base'), guest('dev')]],
                ];
            },
        },
    ];
}

const unpinnedSources = [
    'ghcr.io/cirruslabs/macos-tahoe-base:latest',
    'ghcr.io/cirruslabs/macos-tahoe-base',
    'ghcr.io/cirruslabs/macos-tahoe-base@sha256:65c3',
    'ghcr.io/cirruslabs/macos-tahoe-base:latest@sha256:65c3133a633fda8753cf1f71f2d55727792d534a2125b0032466563dcc8e58fd',
    'base',
    '--insecure',
];

function refusals(open: Open): readonly Case[] {
    return [
        {
            name: 'an image of a registry not named by its digest is refused, and nothing is fetched',
            run: async () => {
                const opened = await open(guest('base'));
                const said: string[] = [];
                for (const source of unpinnedSources) {
                    said.push(await code(opened.fetch(context, 'image', source)));
                }
                return [
                    [said, await opened.guests(context)],
                    [unpinnedSources.map(() => unpinned.code), [guest('base')]],
                ];
            },
        },
        {
            name: 'a command in a stopped guest is refused, never answered',
            run: async () => {
                const opened = await open(guest('dev'));
                return [await code(opened.exec(context, 'dev', ['true'])), halted.code];
            },
        },
        {
            name: 'a guest that is not there is said missing, by every verb that names one',
            run: async () => {
                const opened = await open();
                const proof = proved('ghost', 1, { read: true });
                const said = {
                    address: await code(opened.address(context, 'ghost', 'behind', 1)),
                    boot: await code(opened.boot(context, 'ghost', [])),
                    bridge: await code(
                        opened.bridge(context, 'ghost', { onto: 'en0', proof, shares: [] }),
                    ),
                    delete: await code(opened.delete(context, 'ghost')),
                    exec: await code(opened.exec(context, 'ghost', ['true'])),
                    rename: await code(opened.rename(context, 'ghost', 'spirit')),
                    stop: await code(opened.stop(context, 'ghost')),
                };
                const want = Object.fromEntries(
                    Object.keys(said).map((verb) => [verb, missing.code]),
                );
                return [said, want];
            },
        },
    ];
}

// invariant: every adapter of the technology passes this half, the fake included, which licenses the fake to stand in.
export function technologyCases(open: Open): readonly Case[] {
    return [...lists(open), ...changes(open), ...refusals(open)];
}

// invariant: every adapter that boots passes this half: a stopped guest booted runs, behind the Mac or bridged.
export function bootCases(open: Open): readonly Case[] {
    const proof = proved('dev', 1, { read: true });
    return [
        {
            name: 'a stopped guest booted behind the Mac runs',
            run: async () => {
                const opened = await open(guest('dev'));
                await opened.boot(context, 'dev', []);
                return [await opened.guests(context), [guest('dev', true)]];
            },
        },
        {
            name: 'a stopped guest booted bridged runs',
            run: async () => {
                const opened = await open(guest('dev'));
                await opened.bridge(context, 'dev', { onto: 'en0', proof, shares: [] });
                return [await opened.guests(context), [guest('dev', true)]];
            },
        },
    ];
}
