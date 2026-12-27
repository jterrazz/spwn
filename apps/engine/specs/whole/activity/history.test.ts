import { Database } from 'bun:sqlite';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { answers, endedWithin, homed, opened, placed, soon, unmade } from '../__setup__/homes.ts';
import type { Place } from '../__setup__/homes.ts';
import { call, guests, ownTart } from '../__setup__/life.ts';

afterAll(async () => {
    await unmade();
});

// value: the programs a sample of a Linux guest reads, inside the machine of the proof.
const inside: Readonly<Record<string, string>> = {
    cat: [
        'case "$1" in',
        "/proc/loadavg) echo '8.00 4.00 2.00 3/200 4242' ;;",
        String.raw`/proc/meminfo) printf 'MemTotal: 8192 kB\nMemAvailable: 4096 kB\n' ;;`,
        "/proc/diskstats) echo '   8       0 vda 1 0 1 1 1 0 2048 1 0 1 1 0 0 0 0 0 0' ;;",
        String.raw`/proc/net/dev) printf 'Inter-|\n face |\n  eth0: 4096 1 0 0 0 0 0 0 0 0 0 0 0 0 0 0\n' ;;`,
        'esac',
        '',
    ].join('\n'),
    df: "echo 'Filesystem 1024-blocks Used Available Capacity Mounted on'\necho '/dev/disk1 10485760 5242880 5242880 50% /'\n",
    nproc: 'echo 4\n',
    // value: the shell of the guest finds the programs of the proof alone.
    sh: `PATH="\${0%/*}" exec /bin/sh "$@"\n`,
    // value: a start on a Mac puts this Mac's device key in the guest as root, which it takes with nothing said.
    sudo: 'exit 0\n',
    uname: 'echo Linux\n',
};

// value: how many samples the memory keeps of a machine, as the extension declares it.
const most = 1440;

// value: a sample at every beat asked, and none by the clock within the proof.
const configured = 'activity:\n    every: 0\n';

type Sample = { readonly at: string; readonly busy?: number; readonly unread?: string };

function field(document: unknown, name: string): unknown {
    return typeof document === 'object' && document !== null
        ? Object.entries(document).find(([key]) => key === name)?.[1]
        : undefined;
}

function sampleOf(document: unknown): Sample {
    const [at, busy, unread] = ['at', 'busy', 'unread'].map((name) => field(document, name));
    return {
        at: String(at),
        ...(typeof busy === 'number' ? { busy } : {}),
        ...(typeof unread === 'string' ? { unread } : {}),
    };
}

// value: the samples the engine answers of the machine over a day, the newest last.
async function sampled(place: Place): Promise<Sample[]> {
    const answered: unknown = JSON.parse(
        await call(place, '{"call":"activity.show","input":{"machine":"dev","span":"24h"}}'),
    );
    const samples = field(field(answered, 'answer'), 'samples');
    return Array.isArray(samples) ? samples.map((one: unknown) => sampleOf(one)) : [];
}

async function beat(place: Place): Promise<void> {
    await call(place, '{"call":"engine.beat","input":{"machine":"dev"}}');
}

async function made(place: Place): Promise<void> {
    await call(place, '{"call":"machines.create","input":{"name":"dev","image":"base"}}');
    await call(place, '{"call":"machines.start","input":{"name":"dev"}}');
}

function programs(place: Place): string {
    return join(place.machines, 'programs');
}

// value: a place whose own tart holds the image `base`, with the programs of the proof inside its guests.
function grounded(): { readonly place: Place; readonly project: string } {
    const place = placed();
    const runs = join(homed(), 'tart-runs');
    ownTart(place, guests(runs));
    const base = join(place.machines, 'vms', 'base');
    mkdirSync(base, { mode: 0o700, recursive: true });
    writeFileSync(join(base, 'config.json'), '{"os":"linux"}', { mode: 0o600 });
    mkdirSync(programs(place), { mode: 0o700, recursive: true });
    for (const [name, script] of Object.entries(inside)) {
        writeFileSync(join(programs(place), name), script, { mode: 0o700 });
    }
    const project = homed();
    writeFileSync(join(project, 'configuration.yaml'), configured, { mode: 0o600 });
    return { place, project };
}

// value: what an engine of its own process does on the place, then its clean end.
async function within<T>(
    { place, project }: { readonly place: Place; readonly project: string },
    does: () => Promise<T>,
): Promise<T> {
    const engine = opened(place.home, { SPWN_MACHINES_HYPERVISOR: 'tart' }, project);
    if (!(await soon(async () => await answers(place.socket)))) {
        throw new Error('the engine did not open');
    }
    const done = await does();
    await engine.stdin.end();
    const code = await endedWithin(engine);
    if (code !== 0) {
        throw new Error(`the engine ended with ${String(code)}`);
    }
    return done;
}

// value: the history of the one machine filled to what the memory keeps, with samples of the hours before, while no
// engine holds the database.
function filled(place: Place): void {
    const db = new Database(join(place.state, 'memory.db'));
    try {
        const row = db
            .query<{ document: Uint8Array; key: string }, []>(
                "SELECT key, document FROM row WHERE store = 'activity.samples'",
            )
            .get();
        const held: unknown = JSON.parse(new TextDecoder().decode(row?.document));
        const documents = field(held, 'documents');
        const kept: readonly unknown[] = Array.isArray(documents) ? documents : [];
        const start = Date.now() - 23 * 3_600_000;
        const older = Array.from({ length: most - kept.length }, (_, at) =>
            JSON.stringify({ at: instant(start + at * 1000), busy: 1 }),
        );
        const document = JSON.stringify({ kind: 'history', documents: [...older, ...kept] });
        db.run("UPDATE row SET document = ? WHERE store = 'activity.samples'", [
            new TextEncoder().encode(document),
        ]);
    } finally {
        db.close();
    }
}

function instant(at: number): string {
    return new Date(at).toISOString().replace(/\.\d{3}Z$/u, 'Z');
}

function seconds(from: Sample | undefined, to: Sample | undefined): number {
    return (Date.parse(to?.at ?? '') - Date.parse(from?.at ?? '')) / 1000;
}

describe('history', () => {
    // invariant: the history of a machine is one across the processes of the engine that kept it: each sample keeps its
    // moment, a reading that failed stays a gap that says why, the time no engine ran is left empty, the oldest goes
    // past what is kept, and a machine made again under the name reads none of it.
    test('two engines one after the other on one database keep the moments, the gaps and the bound of a guest, and a guest made again starts with none', async () => {
        // Given - a first engine that sampled a guest twice, once while it could not be read, then ended for three seconds
        const ground = grounded();
        const { place } = ground;
        const first = await within(ground, async () => {
            await made(place);
            await beat(place);
            rmSync(join(programs(place), 'cat'));
            await beat(place);
            writeFileSync(join(programs(place), 'cat'), inside.cat ?? '', { mode: 0o700 });
            return await sampled(place);
        });
        await Bun.sleep(3000);

        // When - a second samples it once, a third samples it past what is kept, then makes it again under its name
        const second = await within(ground, async () => {
            await beat(place);
            return await sampled(place);
        });
        filled(place);
        const third = await within(ground, async () => {
            const full = await sampled(place);
            await beat(place);
            const bounded = await sampled(place);
            await call(
                place,
                '{"call":"machines.stop","input":{"machine":"dev"},"confirmed":true}',
            );
            await call(
                place,
                '{"call":"machines.delete","input":{"name":"dev"},"confirmed":true,"typed":"dev"}',
            );
            await made(place);
            return { again: await sampled(place), bounded, full };
        });

        // Then - both samples keep their moment, the second a gap that says why, and nothing fills the time between
        expect(first.map((one) => [one.busy ?? 'none', one.unread === undefined])).toStrictEqual([
            [200, true],
            ['none', false],
        ]);
        expect([second.slice(0, 2), second.length]).toStrictEqual([first, 3]);
        expect(seconds(second[1], second[2])).toBeGreaterThanOrEqual(3);

        // Then - past what is kept the oldest alone went, and the guest made again has no history
        expect([third.full.length, third.bounded.slice(0, -1), third.again]).toStrictEqual([
            most,
            third.full.slice(1),
            [],
        ]);
    }, 120_000);
});
