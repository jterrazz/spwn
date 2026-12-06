import type { Program } from './program.ts';

// value: a guest program this build ships, by the system and the architecture Go names it for, the version it
// answers, the sum its build recorded for it, and its bytes, read anew at each call and held to that sum.
export type Guest = {
    readonly arch: string;
    readonly bytes: () => Promise<Uint8Array>;
    readonly os: string;
    readonly sum: string;
    readonly version: string;
};

// value: the systems of a machine, by the name Go gives the system of a guest, and the one architecture a guest of
// this Mac runs.
const systems: ReadonlyMap<string, string> = new Map([
    ['darwin', 'macos'],
    ['linux', 'linux'],
]);
const guestArch = 'arm64';

// invariant: a machine is kept at the program this build ships for its system and the architecture of a guest; a
// program for another architecture, or a system no machine runs, is never written into one. With none handed, a start
// keeps nothing.
export function shipped(guests: readonly Guest[] | undefined): ReadonlyMap<string, Program> {
    const programs = new Map<string, Program>();
    for (const guest of guests ?? []) {
        const system = systems.get(guest.os);
        if (system !== undefined && guest.arch === guestArch) {
            programs.set(system, { bytes: guest.bytes, sum: guest.sum, version: guest.version });
        }
    }
    return programs;
}
