import { unnamed } from '../../../../kernel/confirmation/reason.ts';
import type { Kernel } from '../../contract/kernel.ts';
import type { Counts } from '../domain/counts.ts';

// invariant: a kernel that counts what it is asked, and answers what the one under it answers: a program once it
// started, under its reason and its last name; a timer once it woke the process, never one cut before; and the bytes
// a file took, never those refused.
export function counted(kernel: Kernel, counts: Counts): Kernel {
    return {
        ...kernel,
        boot: {
            ...kernel.boot,
            write: async (fd, bytes, at, reason = unnamed) => {
                const wrote = await kernel.boot.write(fd, bytes, at);
                if ('value' in wrote) {
                    counts.add('bytes', reason, wrote.value);
                }
                return wrote;
            },
        },
        clock: {
            ...kernel.clock,
            timer: async (at, cancelled, reason = unnamed) => {
                await kernel.clock.timer(at, cancelled);
                if (cancelled?.aborted !== true) {
                    counts.add('wakeups', reason);
                }
            },
        },
        spawn: async (spawn) => {
            const started = await kernel.spawn(spawn);
            if ('value' in started) {
                const name = spawn.program.slice(spawn.program.lastIndexOf('/') + 1);
                counts.add('programs', `${spawn.reason ?? unnamed} ${name}`);
            }
            return started;
        },
    };
}
