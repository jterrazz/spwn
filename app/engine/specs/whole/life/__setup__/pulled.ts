import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { answers, homed, opened, placed, soon } from '../../__setup__/homes.ts';
import { guests, marked, ownTart } from '../../__setup__/life.ts';

// value: what a call still unanswered once the proof stopped waiting for it says.
export async function heldPast(ms: number): Promise<string> {
    await Bun.sleep(ms);
    return 'held';
}

// value: the emulated `tart` of the proof, whose pull from the registry holds until the file `release` exists.
function pulling(runs: string, release: string): string {
    const to = "at(args[2] ?? '')";
    return guests(runs).replace(
        "case 'clone': {",
        `case 'clone': { if ((args[1] ?? '').startsWith('ghcr.io/')) { while (!existsSync(${JSON.stringify(release)})) { Bun.sleepSync(20); } mkdirSync(${to}, { mode: 0o700, recursive: true }); writeFileSync(join(${to}, 'config.json'), '{"os":"darwin"}', { mode: 0o600 }); break; }`,
    );
}

// value: the code of the failure a line says, or the line itself when it says none.
export function codeOf(line: string): string {
    return /^\{"failure":\{"code":"(?<code>[^"]+)"/u.exec(line)?.groups?.code ?? line;
}

// value: an engine of a marked home, a machine image base held, whose own `tart` holds its pull of macos until the
// proof writes `release`, and writes each of its runs to `runs`.
export async function pullHeld(): Promise<{
    readonly engine: ReturnType<typeof opened>;
    readonly opening: boolean;
    readonly place: ReturnType<typeof placed>;
    readonly release: string;
    readonly runs: string;
}> {
    const place = placed();
    const runs = join(homed(), 'tart-runs');
    const release = join(place.machines, 'release');
    marked(place.home);
    ownTart(place, pulling(runs, release));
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
