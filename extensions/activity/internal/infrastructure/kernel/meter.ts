import type { Context, Machine } from '@spwn/core/extension';

import * as domain from '../../domain/work.ts';
import type { Meter } from '../../application/gateway/meter.ts';

type Programs = {
    readonly disk: string;
    readonly load: string;
    readonly memory: string;
    readonly memoryOf: (said: string) => domain.Size;
    readonly processors: string;
    readonly received: string;
    readonly receivedOf: (said: string) => number;
    readonly written: string;
    readonly writtenOf: (said: string) => number;
};

// value: what each system is asked, program by program, and how each answer is read. A Mac's disk is the volume its
// data is on, never its root, which is the sealed volume of the system and holds no file the owner writes.
const asked: Readonly<Record<domain.System, Programs>> = {
    linux: {
        disk: 'df -Pk /',
        load: 'cat /proc/loadavg',
        memory: 'cat /proc/meminfo',
        memoryOf: domain.meminfo,
        processors: 'nproc',
        received: 'cat /proc/net/dev',
        receivedOf: domain.netDev,
        written: 'cat /proc/diskstats',
        writtenOf: domain.diskstats,
    },
    macos: {
        disk: 'df -Pk /System/Volumes/Data',
        load: 'sysctl -n vm.loadavg',
        memory: `sysctl -n ${domain.macMemory.join(' ')}`,
        memoryOf: domain.paged,
        processors: 'sysctl -n hw.ncpu',
        received: 'netstat -ib',
        receivedOf: domain.netstat,
        written: 'ioreg -r -c IOBlockStorageDriver -k Statistics',
        writtenOf: domain.ioreg,
    },
};

// invariant: a program that does not answer, or answers a status other than zero, is an error that names it.
async function run(context: Context, machine: Machine, command: string): Promise<string> {
    let ran: Awaited<ReturnType<Machine['run']>>;
    try {
        ran = await machine.run(context, ...command.split(/\s+/u).filter((word) => word !== ''));
    } catch (error) {
        throw new Error(`\`${command}\` did not answer: ${error instanceof Error ? error.message : String(error)}`, {
            cause: error,
        });
    }
    if (ran.exit !== 0) {
        throw new Error(`\`${command}\` answered exit ${String(ran.exit)}`);
    }
    return ran.output;
}

// value: the meter of a machine, read from what its kernel reports, each asked through the handle by a program its
// system has. The system is told by what it is, the name `uname -s` says, never by which programs it has: a Mac that
// has `nproc` is still read as a Mac.
// invariant: a reading is whole or it is none: the kernel, the processors, the load, the memory, the disk, what the
// disks wrote and what the network received, each read, and the first that is not is the reason.
export const kernel: Meter = {
    read: async (context, machine) => {
        const system = domain.kernel(await run(context, machine, 'uname -s'));
        const p = asked[system];
        const count = domain.processors(await run(context, machine, p.processors));
        const load = domain.load(await run(context, machine, p.load));
        const memory = p.memoryOf(await run(context, machine, p.memory));
        const disk = domain.disk(await run(context, machine, p.disk));
        const written = p.writtenOf(await run(context, machine, p.written));
        const received = p.receivedOf(await run(context, machine, p.received));
        return { busy: domain.busy(load, count), disk, memory, received, system, written };
    },
};
