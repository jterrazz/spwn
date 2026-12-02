import type { Files } from '../fs/files.ts';
import { answersOf, unheld } from './answers.ts';
import { bootOf } from './boots.ts';
import { proven } from './branches.ts';
import type { Branching } from './branches.ts';
import { doorOf } from './doors.ts';
import type { World } from './doors.ts';
import { namedBy, numbersOf } from './numbers.ts';
import { Descriptors } from './opened.ts';
import { actorOf, selfOf } from './process.ts';
import type { ProcessOptions, Releasable } from './process.ts';
import type { Doorway } from './way.ts';

// value: a seeded draw of bytes, the same on every machine laid with the same seed.
function drawn(seed: number): (count: number) => Uint8Array {
    let state = seed % 2_147_483_647 || 1;
    return (count) =>
        Uint8Array.from({ length: count }, () => {
            state = (state * 48_271) % 2_147_483_647;
            return state % 256;
        });
}

// value: the emulated kernel of one process of the machine: every verb of the contract the system brick stands on,
// over the machine's files, each answered as a promise; a refusal is the number its system gives it, and a code no
// system numbers, as the runtime throws one, is numbered below zero as the real kernel numbers it.
export function emulatedKernel(files: Files, given: ProcessOptions, world: World) {
    const numbers = numbersOf(files.state.system);
    const thrown: string[] = [];
    const actor = actorOf(given);
    const descriptors = new Descriptors(files, numbers);
    const branching: Branching = { kernel: files.state.system, tag: undefined, taken: [] };
    const way: Doorway = { actor, branching, descriptors, files, numbers };
    const releasing: Releasable[] = [];
    const answers = answersOf(numbers, thrown, branching);

    function closed(fd: number): void {
        descriptors.close(fd);
        const at = releasing.findIndex((each) => 'fd' in each && each.fd === fd);
        if (at !== -1) {
            releasing.splice(at, 1);
        }
    }

    return {
        boot: bootOf(way, answers, closed, doorOf(way, answers, world, closed)),
        branches: { proven, taken: branching.taken },
        clock: {
            monotonic: () => files.state.clock,
            now: () => files.state.clock,
            timer: async (at: number, _cancelled?: AbortSignal) => {
                files.state.clock = Math.max(files.state.clock, at);
                await Promise.resolve();
            },
        },
        dial: async (_path: string) => await Promise.resolve(unheld('dial')),
        isatty: async (_fd: number) => await answers.answered('isatty', () => false),
        kill: async (_pid: number, _signal: 0 | 'SIGINT' | 'SIGKILL' | 'SIGTERM') =>
            await Promise.resolve(unheld('kill')),
        listen: async (_dir: number, _name: string, _mode: number) =>
            await Promise.resolve(unheld('listen')),
        named: namedBy(files.state.system, thrown),
        random: drawn(world.seed),
        self: selfOf(actor, given, { descriptors, releasing }),
        spawn: async (_spawn: unknown) => await Promise.resolve(unheld('spawn')),
    };
}

export type EmulatedKernel = ReturnType<typeof emulatedKernel>;
