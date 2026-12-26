import { Database } from 'bun:sqlite';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { homed, soon, unmade } from '../__setup__/homes.ts';
import type { Place } from '../__setup__/homes.ts';
import { call, gated, pulling } from '../__setup__/life.ts';
import { watched } from '../__setup__/watched.ts';
import { digestOf, openedOver, started } from './__setup__/fleet.ts';
import { asked as commanded, followed } from './__setup__/repairs.ts';

type Proof = { readonly folder: string; readonly place: Place };

afterAll(async () => {
    await unmade();
});

// value: the long act that needs an image fetched before it, so its `tart` fetches one; no other pulls to its end.
const every = 'update of every image';

// value: what `work` opens, its home made where `df` tells of no disk, when the system has such a root.
// invariant: an update is refused where the disk lacks room for a second copy, and the space of the computer a proof
// runs on is no part of it.
async function roomy<T>(work: () => Promise<T>): Promise<T> {
    const memory = '/dev/shm';
    vi.stubEnv('TMPDIR', existsSync(memory) ? memory : tmpdir());
    try {
        return await work();
    } finally {
        vi.unstubAllEnvs();
    }
}

// value: an engine of the proof: `other` runs, and `long` too, unless its start is the long act.
async function opening(act: string): Promise<Proof> {
    const folder = homed();
    const open = async () =>
        await openedOver('linux', (source) =>
            gated(act === every ? pulling(source) : source, folder),
        );
    const { place } = act === every ? await roomy(open) : await open();
    await started(place, 'other');
    await started(place, 'long');
    if (act === 'start') {
        await call(place, line('machines.stop', { machine: 'long' }));
    }
    return { folder, place };
}

function line(name: string, input: Readonly<Record<string, readonly string[] | string>>): string {
    return JSON.stringify({ call: name, confirmed: true, input });
}

// value: an apply of the file `long` follows, by the plan shown of it: its first word to its guest is a reading.
function applying(place: Place): string {
    followed(place, {
        'machinefiles/dev.yaml':
            "kind: machinefile\nsummary: 'A machine with a tool.'\nplugins:\n    - '@fleet/tool'\n",
        'plugins/tool.yaml':
            "kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        apt: tool\n        brew: tool\n",
    });
    commanded(place, 'machinefile', 'follow', '@fleet/dev', '--on', 'long');
    const seen = digestOf(commanded(place, 'machinefile', 'plan', '--on', 'long').stdout);
    return line('machinefile.apply', { machine: 'long', seen });
}

// value: an update of every image, where this Mac holds one fetched from another address than the one this build pins.
async function updating(place: Place): Promise<string> {
    await call(place, line('images.update', { image: 'macos' }));
    const db = new Database(join(place.state, 'memory.db'));
    try {
        const held = db
            .query<{ document: Uint8Array }, []>(
                "SELECT document FROM row WHERE store = 'machine.images' AND key = 'macos'",
            )
            .get();
        const older = new TextDecoder()
            .decode(held?.document)
            .replace(/"source":"[^"]*"/u, '"source":"ghcr.io/older/macos:1"');
        db.run("UPDATE row SET document = ? WHERE store = 'machine.images' AND key = 'macos'", [
            new TextEncoder().encode(older),
        ]);
    } finally {
        db.close();
    }
    return line('images.update', {});
}

// value: a copy of a file of the home into `long`.
function copying({ home }: Place): string {
    const source = join(home, 'report.txt');
    writeFileSync(source, 'report');
    return line('machines.cp', { destination: 'long:/tmp/', source });
}

// value: the long acts, each by the guest its gate holds, and what is made ready before that gate is closed.
const long: readonly (readonly [
    string,
    string,
    ((place: Place) => Promise<string> | string) | string,
])[] = [
    ['start', 'long', line('machines.start', { name: 'long' })],
    ['restart', 'long', line('machines.restart', { machine: 'long' })],
    ['stop', 'long', line('machines.stop', { machine: 'long' })],
    ['create', 'new', line('machines.create', { image: 'base', name: 'new' })],
    ['image update', 'fetch', line('images.update', { image: 'macos' })],
    ['image build', 'fetch', line('images.build', { machinefile: '@spwn/ubuntu-24.04' })],
    [every, 'fetch', updating],
    ['copy', 'long-ip', copying],
    ['apply whose guest is silent', 'long', applying],
    ['sign-in', 'long', line('accounts.sign-in', { machine: 'long', service: 'gh' })],
];

// value: what a person does in the other machine, side by side, then its stop and its start, one after the other.
const other = { machine: 'other' };
const during: readonly string[] = [
    line('machines.list', {}),
    line('machines.logs', other),
    line('machines.exec', { ...other, command: ['true'] }),
    line('machines.ssh', other),
];
// value: what an emulated guest cannot serve to its end, so only that it is not kept waiting is proved.
const reached: readonly string[] = [
    line('ports.list', other),
    line('machines.cp', { destination: 'other:/tmp/', source: import.meta.path }),
];
const after: readonly string[] = [
    line('machines.stop', other),
    line('machines.start', { name: 'other' }),
];

// value: how a call ended within ten seconds: `answered`, what it was refused with, or `waited`.
async function ended(place: Place, words: string): Promise<string> {
    const said = await Promise.race([call(place, words), Bun.sleep(10_000).then(() => undefined)]);
    if (said === undefined) {
        return 'waited';
    }
    return said.startsWith('{"answer"') ? 'answered' : said;
}

describe('apart', () => {
    // invariant: a person working in one machine never waits for a long act of another one, or of an image.
    test.each(long)(
        'nothing done in another machine waits for a %s in progress',
        async (act, guest, words) => {
            // Given - a running machine, and a long act held on purpose in the middle of what it runs
            const { folder, place } = await opening(act);
            const asking = typeof words === 'string' ? words : await words(place);
            const gate = join(folder, guest);
            writeFileSync(gate, '');
            const asked = call(place, asking);
            const held = await soon(() => existsSync(`${gate}.reached`));

            // When - the other machine is read, watched, worked in, stopped and started before the long act goes on
            const watch = await watched(place, ['{"call":"machines.list"}']);
            const worked = await Promise.all(during.map(async (one) => await ended(place, one)));
            const tried = await Promise.all(reached.map(async (one) => await ended(place, one)));
            const moved: string[] = [];
            for (const one of after) {
                moved.push(await ended(place, one));
            }
            const told = await soon(() =>
                watch.messages.some(({ text }) => text.includes('other')),
            );
            watch.left();
            const still = existsSync(gate);
            rmSync(gate, { force: true });
            rmSync(`${gate}.reached`, { force: true });
            await asked;

            // Then - each was answered while the act was held, its ports and a copy never kept waiting
            expect([held, still, told]).toStrictEqual([true, true, true]);
            expect([...worked, ...moved]).toStrictEqual(
                [...during, ...after].map(() => 'answered'),
            );
            expect(
                tried.filter((said) => said === 'waited' || said.includes('engine.busy')),
            ).toStrictEqual([]);
        },
        90_000,
    );
});
