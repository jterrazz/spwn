import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { answers, homed, opened, placed, soon } from '../../__setup__/homes.ts';
import { guests, ownTart } from '../../__setup__/life.ts';

// value: what a call still unanswered once the proof stopped waiting for it says.
export async function heldPast(ms: number): Promise<string> {
    await Bun.sleep(ms);
    return 'held';
}

// value: what the emulated pull prints on its output before it holds, and once let go, as the real `tart clone` prints
// it on a pipe (LA-L0's recording, `toolkit/t0/la-l0-measure.txt`, H1): the disk's compressed size, then whole percents.
export const pulledBefore = 'pulling manifest...\npulling disk (3.1 GB compressed)...\n0%\n4%\n';
const pulledAfter = '100%\npulling NVRAM...\n';

// value: the emulated `tart` of the proof, whose pull from the registry says its first lines, holds until the file
// `release` exists, then says its last.
function pulling(runs: string, release: string): string {
    const to = "at(args[2] ?? '')";
    return guests(runs)
        .replace('import { appendFileSync,', 'import { writeSync, appendFileSync,')
        .replace(
            "case 'clone': {",
            `case 'clone': { if ((args[1] ?? '').startsWith('ghcr.io/')) { writeSync(1, ${JSON.stringify(pulledBefore)}); while (!existsSync(${JSON.stringify(release)})) { Bun.sleepSync(20); } writeSync(1, ${JSON.stringify(pulledAfter)}); mkdirSync(${to}, { mode: 0o700, recursive: true }); writeFileSync(join(${to}, 'config.json'), '{"os":"darwin"}', { mode: 0o600 }); break; }`,
        );
}

// value: the emulated `tart` of the proof, whose clone of a base from the registry holds until the proof writes
// `release`, then makes its guest.
export function holding(runs: string, release: string): string {
    const to = "at(args[2] ?? '')";
    return guests(runs).replace(
        "case 'clone': {",
        `case 'clone': { if ((args[1] ?? '').startsWith('ghcr.io/')) { while (!existsSync(${JSON.stringify(release)})) { Bun.sleepSync(20); } mkdirSync(${to}, { mode: 0o700, recursive: true }); writeFileSync(join(${to}, 'config.json'), '{"os":"linux"}', { mode: 0o600 }); break; }`,
    );
}

// value: the code of the failure a line says, or the line itself when it says none.
export function codeOf(line: string): string {
    return /^\{"failure":\{"code":"(?<code>[^"]+)"/u.exec(line)?.groups?.code ?? line;
}

// value: an engine of a home, a machine image base held, whose own `tart` holds its pull of macos until the
// proof writes `release`, and writes each of its runs to `runs`.
export async function pullHeld(listed: 'itself' | 'script' = 'script'): Promise<{
    readonly engine: ReturnType<typeof opened>;
    readonly opening: boolean;
    readonly place: ReturnType<typeof placed>;
    readonly release: string;
    readonly runs: string;
}> {
    const place = placed();
    const runs = join(homed(), 'tart-runs');
    const release = join(place.machines, 'release');
    ownTart(place, pulling(runs, release), listed);
    const base = join(place.machines, 'vms', 'base');
    mkdirSync(base, { mode: 0o700, recursive: true });
    writeFileSync(join(base, 'config.json'), '{"os":"linux"}', { mode: 0o600 });
    const engine = opened(place.home, {
        PATH: '/usr/bin:/bin',
        SPWN_MACHINES_HYPERVISOR: 'tart',
    });
    const opening = await soon(async () => await answers(place.socket));
    return { engine, opening, place, release, runs };
}

// value: the pulls from the registry the engine's own `tart` was asked, as its runs say.
export function pulls(runs: string): number {
    return existsSync(runs)
        ? readFileSync(runs, 'utf8')
              .split('\n')
              .filter((run) => run.startsWith('clone ghcr.io/')).length
        : 0;
}

// value: a field of a document read from the wire, none when it is no document or holds no such field.
export function field(document: unknown, name: string): unknown {
    return typeof document === 'object' && document !== null
        ? Object.entries(document).find(([key]) => key === name)?.[1]
        : undefined;
}

// invariant: the state is the operation's own, read from the document: each of its steps has a state too, and a build
// whose fetch is done still runs.
// value: the operations an answer of `operations.list` holds, each its call then its state, in the order it lists them.
export function operationsIn(listed: string): readonly string[] {
    const operations = field(field(JSON.parse(listed), 'answer'), 'operations');
    return Array.isArray(operations)
        ? operations.map((one) => `${String(field(one, 'call'))} ${String(field(one, 'state'))}`)
        : [];
}
