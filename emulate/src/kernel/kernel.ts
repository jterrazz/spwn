import type { Files } from '../fs/files.ts';
import { RefusalError } from '../fs/refusal.ts';
import { kill } from '../processes/signals.ts';
import type { Own, Sent } from '../processes/signals.ts';
import { dialled, listened } from '../processes/sockets.ts';
import { spawned } from '../processes/spawn.ts';
import type { Spawn } from '../processes/spawn.ts';
import type { Processes } from '../processes/table.ts';
import { answersOf } from './answers.ts';
import type { Answers } from './answers.ts';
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

// value: the answers of the kernel, each call of the driver told first to the machine's scheduler.
function calledBy(answers: Answers, processes: Processes): Answers {
    const called = (): void => {
        processes.scheduler.called();
    };
    return {
        answered: async (verb, call) => {
            called();
            return await answers.answered(verb, call);
        },
        carried: async (call) => {
            called();
            return await answers.carried(call);
        },
        done: async (verb, call) => {
            called();
            return await answers.done(verb, call);
        },
    };
}

// value: the emulated kernel of one process of the machine: every verb of the contract the system brick stands on,
// over the machine's files and processes, each answered as a promise; a refusal is the number its system gives it,
// and a code no system numbers, as the runtime throws one, is numbered below zero as the real kernel numbers it.
export function emulatedKernel(files: Files, given: ProcessOptions, world: World) {
    const numbers = numbersOf(files.state.system);
    const thrown: string[] = [];
    const actor = actorOf(given);
    const descriptors = new Descriptors(files, numbers);
    const branching: Branching = { kernel: files.state.system, tag: undefined, taken: [] };
    const way: Doorway = { actor, branching, descriptors, files, numbers };
    const releasing: Releasable[] = [];
    const { processes, sockets } = world;
    const answers = calledBy(answersOf(numbers, thrown, branching), processes);
    const { carried } = answers;
    const pid = processes.kernel(given.pid ?? 4242);
    const own: Own = { pgid: pid, pid, sid: pid };

    function closed(fd: number): void {
        descriptors.close(fd);
        const at = releasing.findIndex((each) => 'fd' in each && each.fd === fd);
        if (at !== -1) {
            releasing.splice(at, 1);
        }
    }

    return {
        boot: bootOf(way, answers, closed, doorOf(way, answers, { ...world, own }, closed)),
        branches: { proven, taken: branching.taken },
        clock: {
            monotonic: () => files.state.clock,
            now: () => files.state.clock,
            timer: async (at: number, cancelled?: AbortSignal) => {
                const { scheduler } = processes;
                scheduler.called();
                await scheduler.timer(at, scheduler.driver(), undefined, cancelled);
            },
        },
        dial: async (path: string) => await carried(() => dialled(way, sockets, processes, path)),
        isatty: async (_fd: number) => await answers.answered('isatty', () => false),
        kill: async (target: number, signal: Sent) => {
            const told = await carried(() => {
                kill(processes, { actor, own }, target, signal);
            });
            return 'errno' in told ? told : { value: undefined };
        },
        listen: async (dir: number, name: string, mode: number) =>
            await carried(() => listened(way, sockets, processes, { dir, mode, name })),
        named: namedBy(files.state.system, thrown),
        random: drawn(world.seed),
        self: selfOf(actor, pid, { descriptors, releasing }),
        spawn: async (spawn: Spawn) =>
            await carried(() => {
                const child = spawned({ actor, files, processes, self: own }, spawn);
                if (child === 'absent') {
                    processes.took('spawn/ENOENT');
                    throw new RefusalError('ENOENT');
                }
                processes.took('spawn/started');
                return child;
            }),
    };
}

export type EmulatedKernel = ReturnType<typeof emulatedKernel>;
