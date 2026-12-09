import { rmSync } from 'node:fs';
import { join } from 'node:path';

import type { System } from './budgets.ts';

export const megabytes = (bytes: number): number => bytes / 1_000_000;

// value: the resident memory of a process in megabytes, or nothing once it is gone.
async function rss(pid: number): Promise<number | undefined> {
    const ps = Bun.spawn(['/bin/ps', '-o', 'rss=', '-p', String(pid)], {
        stderr: 'ignore',
        stdout: 'pipe',
    });
    const printed = await new Response(ps.stdout).text();
    await ps.exited;
    const kibibytes = Number(printed.trim());
    return Number.isFinite(kibibytes) && kibibytes > 0 ? megabytes(kibibytes * 1024) : undefined;
}

function field(value: unknown, key: string): unknown {
    return typeof value === 'object' && value !== null ? Reflect.get(value, key) : undefined;
}

// value: the physical footprint of a process in megabytes, and the most it ever reached, as `footprint` reads them
// from the kernel (`phys_footprint` and `phys_footprint_peak`), or nothing once the process is gone.
async function footprint(
    pid: number,
    into: string,
): Promise<undefined | { readonly now: number; readonly peak: number }> {
    rmSync(into, { force: true });
    const read = Bun.spawn(['/usr/bin/footprint', '-j', into, String(pid)], {
        stderr: 'ignore',
        stdout: 'ignore',
    });
    await read.exited;
    const file = Bun.file(into);
    if (!(await file.exists())) {
        return undefined;
    }
    const parsed: unknown = JSON.parse(await file.text());
    const processes = field(parsed, 'processes');
    const first: unknown = Array.isArray(processes) ? processes[0] : undefined;
    const auxiliary = field(first, 'auxiliary');
    const now = field(auxiliary, 'phys_footprint');
    const peak = field(auxiliary, 'phys_footprint_peak');
    return typeof now === 'number' && typeof peak === 'number' && now > 0
        ? { now: megabytes(now), peak: megabytes(peak) }
        : undefined;
}

// value: what the engine kept of a load, read as the least of its memory over the readings taken from the moment the
// load ended (plan amendment 214): under load the engine's memory is mostly garbage its collector has not reached yet,
// so the most read then says when it last collected, and swung from 40 to 138 MB on one commit; the least read once
// the load ended is what a collection left, with no call of the engine's own to force one. Nothing when no reading
// answered a number above 0.
export function kept(readings: readonly (number | undefined)[]): number | undefined {
    const read = readings.filter((one): one is number => one !== undefined && one > 0);
    return read.length === 0 ? undefined : Math.min(...read);
}

// value: the engine's memory in megabytes at this moment, in the figure its system's budgets count: the resident size
// on Linux, the physical footprint on macOS; and, on macOS, the most the footprint ever reached.
export async function memory(
    on: System,
    pid: number,
    home: string,
): Promise<{ readonly now: number | undefined; readonly peak: number | undefined }> {
    if (on === 'linux') {
        return { now: await rss(pid), peak: undefined };
    }
    const held = await footprint(pid, join(home, 'footprint.json'));
    return { now: held?.now, peak: held?.peak };
}
