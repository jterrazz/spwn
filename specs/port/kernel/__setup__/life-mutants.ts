import type { Door, Kernel } from './ground.ts';

// value: the seeded mutants the process fuzz must catch, each a kernel wrong in one rule a runner or a lock stands on:
// a child started outside a session said to lead a group of its own; an end of the process that lets go of no
// listener it was handed; a listener let go that leaves its name, and its socket, where they were; a signal to a group
// that reaches its leader alone, so one member of a pair of sleeps is missed.
export const mutants = [
    'a child outside a session leads a group',
    'the end lets go of no listener',
    'a listener let go leaves its name',
    'a signal to a group misses one member',
] as const;

export type Mutant = (typeof mutants)[number];

function outsideSession(kernel: Kernel, door: Door): { door: Door; kernel: Kernel } {
    const outside = new Set<number>();
    return {
        door: {
            ...door,
            getpgid: async (pid) =>
                outside.has(pid) ? await Promise.resolve({ value: pid }) : await door.getpgid(pid),
        },
        kernel: {
            ...kernel,
            spawn: async (spawn) => {
                const told = await kernel.spawn(spawn);
                if ('value' in told && !spawn.session) {
                    outside.add(told.value.pid);
                }
                return told;
            },
        },
    };
}

function keptAtExit(kernel: Kernel): Kernel {
    return {
        ...kernel,
        self: {
            ...kernel.self,
            releaseAtExit: (handle) => {
                if ('fd' in handle) {
                    kernel.self.releaseAtExit(handle);
                }
            },
        },
    };
}

function nameLeft(kernel: Kernel): Kernel {
    return {
        ...kernel,
        listen: async (dir, name, mode) => {
            const told = await kernel.listen(dir, name, mode);
            return 'errno' in told
                ? told
                : { value: { accept: told.value.accept, stop: () => undefined } };
        },
    };
}

// value: a group of several members, a shell that started a sleep beside the one it runs, sent a signal that reaches
// its leader alone; it reaches it as SIGKILL, the one signal a case proves ends the pair's leader named alone.
function leaderAlone(kernel: Kernel): Kernel {
    const shells = new Set<number>();
    return {
        ...kernel,
        kill: async (pid, signal) =>
            shells.has(-pid) && signal !== 0
                ? await kernel.kill(-pid, 'SIGKILL')
                : await kernel.kill(pid, signal),
        spawn: async (spawn) => {
            const told = await kernel.spawn(spawn);
            if ('value' in told && spawn.program === '/bin/sh') {
                shells.add(told.value.pid);
            }
            return told;
        },
    };
}

// value: the kernel and its door with one mutant in them.
export function mutated(
    kernel: Kernel,
    door: Door,
    mutant: Mutant,
): { door: Door; kernel: Kernel } {
    switch (mutant) {
        case 'a child outside a session leads a group': {
            return outsideSession(kernel, door);
        }
        case 'the end lets go of no listener': {
            return { door, kernel: keptAtExit(kernel) };
        }
        case 'a listener let go leaves its name': {
            return { door, kernel: nameLeft(kernel) };
        }
        case 'a signal to a group misses one member': {
            return { door, kernel: leaderAlone(kernel) };
        }
    }
}
