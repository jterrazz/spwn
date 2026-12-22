import { Mode } from '@spwn/core/extension';
import type { Context, Machine } from '@spwn/core/extension';

import type { Meter, Weigher } from '../../application/gateway/meter.ts';
import { diskstats, ioreg, netDev, netstat } from '../../domain/counts.ts';
import { linuxPrograms, macPrograms } from '../../domain/programs.ts';
import {
    busy,
    disk,
    kernel as kernelOf,
    load,
    macMemory,
    meminfo,
    paged,
    processors,
} from '../../domain/reading.ts';
import type { Size, System } from '../../domain/reading.ts';
import { linuxReading, macReading } from '../../domain/reducing.ts';

type Programs = {
    readonly disk: string;
    readonly load: string;
    readonly memory: string;
    readonly memoryOf: (said: string) => Size;
    readonly processors: string;
    readonly received: string;
    readonly receivedOf: (said: string) => number;
    readonly written: string;
    readonly writtenOf: (said: string) => number;
};

// value: what each system is asked, program by program, and how each answer is read. A Mac's disk is the volume its
// data is on, never its root, which is the sealed volume of the system and holds no file the owner writes.
const asked: Readonly<Record<System, Programs>> = {
    linux: {
        disk: 'df -Pk /',
        load: 'cat /proc/loadavg',
        memory: 'cat /proc/meminfo',
        memoryOf: meminfo,
        processors: 'nproc',
        received: 'cat /proc/net/dev',
        receivedOf: netDev,
        written: 'cat /proc/diskstats',
        writtenOf: diskstats,
    },
    macos: {
        disk: 'df -Pk /System/Volumes/Data',
        load: 'sysctl -n vm.loadavg',
        memory: `sysctl -n ${macMemory.join(' ')}`,
        memoryOf: paged,
        processors: 'sysctl -n hw.ncpu',
        received: 'netstat -ib',
        receivedOf: netstat,
        written: 'ioreg -r -c IOBlockStorageDriver -k Statistics',
        writtenOf: ioreg,
    },
};

// value: how the programs of each system are read: what the reading is called when it fails, the script the machine
// runs, which says shares and names alone, and what reads its answer.
const weighed = {
    linux: ['/proc', linuxReading, linuxPrograms],
    macos: ['ps', macReading, macPrograms],
} as const;

// invariant: a failure is said by its sentence, never by its code nor the codes it carries, so what the overview and
// the page say of a reading that did not answer is words a person reads (E2E-FIX-A #8).
function said(error: unknown): string {
    if (error instanceof Error && 'mode' in error && error.mode instanceof Mode) {
        return error.mode.when;
    }
    return error instanceof Error ? error.message : String(error);
}

async function run(context: Context, machine: Machine, command: string): Promise<string> {
    const words = command.split(/\s+/u).filter((word) => word !== '');
    return await answered(context, machine, command, words);
}

// invariant: a program that does not answer, or answers a status other than zero, is an error that names it.
async function answered(
    context: Context,
    machine: Machine,
    command: string,
    words: readonly string[],
): Promise<string> {
    let ran: Awaited<ReturnType<Machine['run']>>;
    try {
        ran = await machine.run(context, ...words);
    } catch (error) {
        throw new Error(`\`${command}\` did not answer: ${said(error)}`, { cause: error });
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
export const kernel: Meter & Weigher = {
    read: async (context, machine) => {
        const system = kernelOf(await run(context, machine, 'uname -s'));
        const p = asked[system];
        const count = processors(await run(context, machine, p.processors));
        const loaded = load(await run(context, machine, p.load));
        const memory = p.memoryOf(await run(context, machine, p.memory));
        const volume = disk(await run(context, machine, p.disk));
        const written = p.writtenOf(await run(context, machine, p.written));
        const received = p.receivedOf(await run(context, machine, p.received));
        return {
            busy: busy(loaded, count),
            cores: count,
            disk: volume,
            memory,
            received,
            system,
            written,
        };
    },
    programs: async (context, machine) => {
        const system = kernelOf(await run(context, machine, 'uname -s'));
        const [named, script, programs] = weighed[system];
        return programs(await answered(context, machine, named, ['/bin/sh', '-c', script]));
    },
};
