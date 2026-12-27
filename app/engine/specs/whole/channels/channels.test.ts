import { placeOf } from '@spwn/core/kernel/configuration/place';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import {
    answers,
    endedWithin,
    homed,
    opened,
    pidOf,
    placed,
    soon,
    told,
    unmade,
} from '../__setup__/homes.ts';
import type { Place } from '../__setup__/homes.ts';
import { inventory, moved } from '../__setup__/kept.ts';
import { call, guests, ownTart, thisMacRow } from '../__setup__/life.ts';

afterAll(async () => {
    await unmade();
});

// value: the two channels of the story, each with the machine it makes.
const both = [
    { channel: 'release', machine: 'rel' },
    { channel: 'next', machine: 'dev' },
] as const;

// value: the folders of the home a channel's engine keeps its files in, by their path from the home.
function ownOf(channel: 'next' | 'release'): readonly string[] {
    const { leaf } = placeOf(channel);
    return ['.config', '.local/share', '.local/state', '.cache'].map((root) => `${root}/${leaf}`);
}

// value: the paths either engine's life may make beside its own folders: the roots its folders lie in, and the owner's
// folder of ssh and the file its blocks are led in.
const beside = new Set([
    '.ssh',
    '.ssh/config',
    '.local',
    '.local/state',
    '.local/share',
    '.config',
    '.cache',
]);

function under(name: string, folders: readonly string[]): boolean {
    return folders.some((folder) => name === folder || name.startsWith(`${folder}/`));
}

// value: a channel's place in the home, its own tart holding the image `base`.
function laid(home: string, channel: 'next' | 'release'): Place {
    const place = placed(home, channel);
    const runs = join(homed(), 'tart-runs');
    ownTart(place, guests(runs));
    const base = join(place.machines, 'vms', 'base');
    mkdirSync(base, { mode: 0o700, recursive: true });
    writeFileSync(join(base, 'config.json'), '{"os":"linux"}', { mode: 0o600 });
    return place;
}

// invariant: the guest double removes its running pipe on the first poll after its parent exits.
// Take the inventory after that removal and refuse a pipe that came back during the walk.
async function afterGuests(
    home: string,
    started: readonly (typeof both)[number][],
): Promise<ReturnType<typeof inventory>> {
    const pipes = started.map(({ channel, machine }) =>
        join(placed(home, channel).machines, 'vms', machine, 'running'),
    );
    const gone = (): boolean => pipes.every((pipe) => !existsSync(pipe));
    if (!(await soon(gone))) {
        throw new Error('a guest double kept its running pipe after the engine exited');
    }
    const after = inventory(home);
    if (!gone() || pipes.some((pipe) => after.has(relative(home, pipe)))) {
        throw new Error('a guest running pipe returned during the inventory');
    }
    return after;
}

describe('channels', () => {
    // invariant: the release and the next channel live side by side in one home and never touch each other's space:
    // both engines open at once, each answers on its own socket and holds its own lock, each makes and lists its own
    // machine and none of the other's, each leads its own block in the owner's ssh configuration, which keeps both, and
    // between them nothing is written outside their own folders but that file.
    test('testTwoChannelsLiveInOneHome: both engines open at once, each on its own socket, its own machines and its own block', async () => {
        // Given - one home holding a place for each channel, and a tart on PATH that must never run
        const home = homed();
        const places = both.map(({ channel }) => laid(home, channel));
        const bin = homed();
        writeFileSync(join(bin, 'tart'), `#!/bin/sh\n: > '${join(bin, 'tart-ran')}'\n`, {
            mode: 0o755,
        });
        const adds = { PATH: `${bin}:/usr/bin:/bin`, SPWN_MACHINES_HYPERVISOR: 'tart' };
        const before = inventory(home);

        // When - both engines open in it at once, each makes and starts its machine, then each is asked its fleet
        const engines = both.map(({ channel }) => opened(home, adds, '/', channel));
        const open = await Promise.all(
            places.map(async (place) => await soon(async () => await answers(place.socket))),
        );
        const made: boolean[] = [];
        for (const [at, { machine }] of both.entries()) {
            const place = places[at] ?? placed(home);
            for (const line of [
                `{"call":"machines.create","input":{"name":"${machine}","image":"base"}}`,
                `{"call":"machines.start","input":{"name":"${machine}"}}`,
            ]) {
                const reply = await call(place, line);
                made.push(reply.startsWith('{"answer"'));
            }
        }
        const fleets = both.map(({ channel }) =>
            told(home, ['machines', 'list'], adds, { channel }),
        );
        const locks = places.map((place) => pidOf(place));
        const included = places.map((place) =>
            readFileSync(join(place.state, 'ssh', 'included'), 'utf8'),
        );
        const his = readFileSync(join(home, '.ssh', 'config'), 'utf8');
        await Promise.all(engines.map(async (engine) => await engine.stdin.end()));
        const ended = await Promise.all(engines.map(async (engine) => await endedWithin(engine)));
        const written = moved(
            before,
            await afterGuests(home, both),
            (name) => beside.has(name) || under(name, [...ownOf('release'), ...ownOf('next')]),
        );

        // Then - each on its own socket and lock, its own machine and hosts and block, both blocks kept, nothing else written
        expect({
            ended,
            fleets: fleets.map((said) => [said.exit, said.stdout, said.stderr]),
            his: places.map((place) =>
                his.includes(`Include "${join(place.state, 'ssh', 'included')}"`),
            ),
            hosts: included.map((text) =>
                text.split('\n').filter((line) => line.startsWith('Host ')),
            ),
            locks: locks.map((pid, at) => pid === engines[at]?.pid),
            made,
            markers: his.split('\n').filter((line) => line.startsWith('# >>> ')),
            open,
            tartRan: existsSync(join(bin, 'tart-ran')),
            written,
        }).toStrictEqual({
            ended: [0, 0],
            fleets: [
                [0, `${thisMacRow}rel\trunning\n`, ''],
                [0, `${thisMacRow}dev\trunning\n`, ''],
            ],
            his: [true, true],
            hosts: [
                ['Host rel', 'Host *'],
                ['Host dev.next', 'Host *'],
            ],
            locks: [true, true],
            made: [true, true, true, true],
            markers: [
                `# >>> spwn ssh ${placeOf('next').leaf} >>>`,
                `# >>> spwn ssh ${placeOf('release').leaf} >>>`,
            ],
            open: [true, true],
            tartRan: false,
            written: [],
        });
    }, 120_000);

    // invariant: each engine alone writes under its own leaf and nothing of the other's, so a write one channel made
    // under the other's folders is never hidden by the other's own writes there.
    test.each(both)(
        'testEachChannelWritesOnlyItsOwn: the $channel engine alone makes and lists its machine, and writes nothing of the other channel',
        async (entry) => {
            // Given - one home holding a place for each channel, and a tart on PATH that must never run
            const { channel, machine } = entry;
            const home = homed();
            const places = both.map((one) => laid(home, one.channel));
            const place = places[both.findIndex((one) => one.channel === channel)] ?? placed(home);
            const bin = homed();
            writeFileSync(join(bin, 'tart'), `#!/bin/sh\n: > '${join(bin, 'tart-ran')}'\n`, {
                mode: 0o755,
            });
            const adds = { PATH: `${bin}:/usr/bin:/bin`, SPWN_MACHINES_HYPERVISOR: 'tart' };
            const before = inventory(home);

            // When - its engine alone opens, makes and starts its machine, is asked its fleet, and ends
            const engine = opened(home, adds, '/', channel);
            const open = await soon(async () => await answers(place.socket));
            const made: boolean[] = [];
            for (const line of [
                `{"call":"machines.create","input":{"name":"${machine}","image":"base"}}`,
                `{"call":"machines.start","input":{"name":"${machine}"}}`,
            ]) {
                const reply = await call(place, line);
                made.push(reply.startsWith('{"answer"'));
            }
            const fleet = told(home, ['machines', 'list'], adds, { channel });
            await engine.stdin.end();
            const ended = await endedWithin(engine);
            const written = moved(
                before,
                await afterGuests(home, [entry]),
                (name) => beside.has(name) || under(name, ownOf(channel)),
            );

            // Then - it made its own machine, and wrote nothing outside its own folders and the owner's ssh file
            expect({
                ended,
                fleet: [fleet.exit, fleet.stdout],
                made,
                open,
                tartRan: existsSync(join(bin, 'tart-ran')),
                written,
            }).toStrictEqual({
                ended: 0,
                fleet: [0, `${thisMacRow}${machine}\trunning\n`],
                made: [true, true],
                open: true,
                tartRan: false,
                written: [],
            });
        },
        120_000,
    );
});
