import { Database } from 'bun:sqlite';
import { mkdirSync, readFileSync, truncateSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { sealed } from '../../../../apps/desktop/src/infrastructure/outbound/engine/deadline.ts';
import { engineFleet } from '../../../../apps/desktop/src/infrastructure/outbound/engine/fleet/fleet.ts';
import { apart, variables } from '../../../../apps/engine/specs/whole/__setup__/apart.ts';
import {
    homed,
    placed,
    soon,
    unmade,
} from '../../../../apps/engine/specs/whole/__setup__/homes.ts';
import type { Place } from '../../../../apps/engine/specs/whole/__setup__/homes.ts';
import {
    call,
    guests,
    holding,
    ownTart,
    tartOf,
} from '../../../../apps/engine/specs/whole/__setup__/life.ts';
import type { System } from '../../__setup__/budgets.ts';
import { paced } from '../../__setup__/paced.ts';
import { socketOf, timer } from '../../__setup__/socket.ts';
import { memory } from './memory.ts';

// value: a home that has served: its machines, a day of samples, one a minute, of this computer and of the machines
// that ran that day, the lines of its journal, and a program of tart of the size of the real one, whose sum is taken
// before each run. The samples and the lines take 1.8 MB.
const machines = 8;
const ran = 4;
const day = 1440;
const lines = 500;
const tart = 73 * 1024 * 1024;

// value: how long the window stays open: its first reads all end in the first of these seconds.
const open = 5000;

const encoder = new TextEncoder();
const minute = 60_000;

function momentOf(at: number): string {
    return new Date(at).toISOString().replace('.000Z', 'Z');
}

function sampleAt(at: number, count: number): string {
    return JSON.stringify({
        at: momentOf(at),
        system: 'linux',
        cores: 4,
        busy: count % 60,
        memory: { used: 4_123_456_789 + count, total: 8_589_934_592 },
        disk: { used: 41_234_567_890 + count, total: 53_687_091_200 },
        written: 123_456_789 + count * 1000,
        received: 987_654_321 + count * 1000,
    });
}

type Made = { readonly id: string; readonly made: string };

function isMade(value: unknown): value is Made {
    return typeof value === 'object' && value !== null && 'id' in value && 'made' in value;
}

function machinesIn(memoryOf: Database): readonly Made[] {
    return memoryOf
        .query<{ readonly said: string }, []>(
            "select cast(document as text) said from row where store = 'machine.machines'",
        )
        .all()
        .map((row): unknown => JSON.parse(row.said))
        .filter(isMade);
}

// invariant: the past is written in the engine's own memory while no engine holds it, under the keys and in the words
// the engine writes it, so the engine reads it as its own.
function lived(place: Place): readonly string[] {
    using memoryOf = new Database(join(place.state, 'memory.db'));
    const keep = memoryOf.query('insert or replace into row values (?, ?, ?)');
    const made = machinesIn(memoryOf);
    const now = Math.floor(Date.now() / 1000) * 1000;
    const documents = Array.from({ length: day }, (_, index) =>
        sampleAt(now - (day - index) * minute, index),
    );
    const samples = encoder.encode(JSON.stringify({ kind: 'history', documents }));
    const creations = made.map((one) => `${one.id}@${one.made.replaceAll(/[-:]/gu, '')}`);
    for (const key of ['this-mac', ...creations.slice(0, ran)]) {
        keep.run('activity.samples', key, samples);
    }
    for (let line = 0; line < lines; line += 1) {
        const at = new Date(now - line * minute).toISOString();
        const key = `${at.replace('Z', '000000Z')}/${String(line).padStart(6, '0')}`;
        const said = {
            kind: 'journal-line',
            at,
            call: 'machines.exec',
            outcome: 'done',
            target: `dev${String(line % machines)}`,
            actor: 'you',
            took: '105',
        };
        keep.run('journal.lines', key, encoder.encode(JSON.stringify(said)));
    }
    return made.map((one) => one.id);
}

function started(engine: string, place: Place): Bun.Subprocess<'pipe', 'ignore', 'ignore'> {
    const adds = { ...paced(), PATH: '/usr/bin:/bin', SPWN_MACHINES_HYPERVISOR: 'tart' };
    return Bun.spawn([engine, 'internal', 'engine'], {
        cwd: '/',
        env: variables(apart(place.home, adds)),
        stderr: 'ignore',
        stdin: 'pipe',
        stdout: 'ignore',
    });
}

async function answering(place: Place, engine: { readonly pid: number }): Promise<void> {
    if (!(await soon(async () => await holding(place, engine)))) {
        throw new Error('the engine of the full home did not answer');
    }
}

async function peopled(engine: string, place: Place): Promise<readonly string[]> {
    const runs = join(homed(), 'runs');
    ownTart(place, guests(runs));
    const base = join(place.machines, 'vms', 'base');
    mkdirSync(base, { mode: 0o700, recursive: true });
    writeFileSync(join(base, 'config.json'), '{"os":"linux"}', { mode: 0o600 });
    const first = started(engine, place);
    try {
        await answering(place, first);
        for (let count = 0; count < machines; count += 1) {
            const input = { name: `dev${String(count)}`, image: 'base' };
            const asked = JSON.stringify({ call: 'machines.create', input });
            const made = await call(place, asked);
            if (!made.startsWith('{"answer"')) {
                throw new Error(`the full home has no machine: ${made}`);
            }
        }
    } finally {
        await first.stdin.end();
        await first.exited;
    }
    truncateSync(tartOf(place), tart);
    const sum = new Bun.CryptoHasher('sha256').update(readFileSync(tartOf(place)));
    writeFileSync(join(place.data, 'tart', 'tart.sum'), sum.digest('hex'));
    return lived(place);
}

const ignore = (): void => undefined;

// invariant: the window reads through the app's own fleet, and draws the charts of every machine as soon as it lists
// them; it answers whether every chart was read.
async function windowed(place: Place, ids: readonly string[]): Promise<boolean> {
    const visibility = { current: () => true, listen: () => ignore };
    const fleet = engineFleet({ timer, transport: sealed(socketOf(place, [])), visibility });
    const drawn = new Set<string>();
    const charts = { opened: false };
    const drawing: (() => void)[] = [];
    const stops = [
        fleet.engine(ignore),
        fleet.operations(ignore),
        fleet.devices((read) => {
            if (charts.opened || read.kind !== 'read' || read.kept) {
                return;
            }
            charts.opened = true;
            for (const id of ids) {
                for (const figure of ['cpu', 'memory'] as const) {
                    drawing.push(
                        fleet.usage(
                            id,
                            figure,
                            '1h',
                        )((usage) => {
                            if (usage.kind === 'read') {
                                drawn.add(`${id} ${figure}`);
                            }
                        }),
                    );
                }
            }
        }),
    ];
    await Bun.sleep(open);
    for (const stop of [...stops, ...drawing]) {
        stop();
    }
    return drawn.size === machines * 2;
}

// value: the most memory the engine held, in megabytes, from its start in a home that has served until the app's window
// has read all of it; nothing when a chart was not drawn, since a window that read less weighs nothing.
export async function opening(on: System, engine: string): Promise<number | undefined> {
    const place = placed();
    try {
        const ids = await peopled(engine, place);
        const running = started(engine, place);
        try {
            await answering(place, running);
            const whole = await windowed(place, ids);
            const { peak } = await memory(on, running.pid, place.home);
            return whole ? peak : undefined;
        } finally {
            await running.stdin.end();
            await running.exited;
        }
    } finally {
        await unmade();
    }
}
