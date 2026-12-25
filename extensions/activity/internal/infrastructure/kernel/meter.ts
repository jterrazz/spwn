import { Mode } from '@spwn/core/extension';
import type { Context, Machine } from '@spwn/core/extension';

import type { Meter, Weigher } from '../../application/gateway/meter.ts';
import { asked, cut, naming, reading as readingOf } from '../../domain/asking.ts';
import type { Answer, Part } from '../../domain/asking.ts';
import { diskstats, ioreg, netDev, netstat } from '../../domain/counts.ts';
import { linuxPrograms, macPrograms } from '../../domain/programs.ts';
import {
    busy,
    disk,
    kernel as kernelOf,
    load,
    meminfo,
    paged,
    processors,
} from '../../domain/reading.ts';
import type { Reading, Size, System } from '../../domain/reading.ts';
import { linuxReading, macReading } from '../../domain/reducing.ts';

type Read = {
    readonly memory: (said: string) => Size;
    readonly received: (said: string) => number;
    readonly written: (said: string) => number;
};

// value: how the answers each system gives in words of its own are read.
const reads: Readonly<Record<System, Read>> = {
    linux: { memory: meminfo, received: netDev, written: diskstats },
    macos: { memory: paged, received: netstat, written: ioreg },
};

// value: how the programs of each system are read: what the reading is called when it fails, the script the machine
// runs, which says shares and names alone, and what reads its answer.
const weighed = {
    linux: ['/proc', linuxReading, linuxPrograms],
    macos: ['ps', macReading, macPrograms],
} as const;

// invariant: a failure is said by its sentence, never by its code nor the codes it carries, so what the overview and
// the page say of a reading that did not answer is words a person reads.
function said(error: unknown): string {
    if (error instanceof Error && 'mode' in error && error.mode instanceof Mode) {
        return error.mode.when;
    }
    return error instanceof Error ? error.message : String(error);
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

// invariant: a program the shell of the machine ran is held to what a program run alone is: a status other than zero is
// an error that names it, and so is an answer that was cut.
function answerOf(answers: ReadonlyMap<string, Answer>, name: string, command: string): string {
    const answer = answers.get(name);
    if (answer === undefined) {
        throw new Error(`\`${command}\` did not answer`);
    }
    if (answer.exit !== 0) {
        throw new Error(`\`${command}\` answered exit ${String(answer.exit)}`);
    }
    return answer.said;
}

// value: a reading from the answers of a machine: every part that was read, and why each other was not.
function readingFrom(system: System, answers: ReadonlyMap<string, Answer>): Reading {
    const missing: string[] = [];
    const part = <Value>(name: Part, read: (said: string) => Value): undefined | Value => {
        try {
            return read(answerOf(answers, name, asked[system][name]));
        } catch (error) {
            missing.push(said(error));
            return undefined;
        }
    };
    const cores = part('processors', processors);
    const loaded = part('load', load);
    const parts = {
        ...(cores === undefined || loaded === undefined ? {} : { busy: busy(loaded, cores) }),
        ...held('cores', cores),
        ...held('disk', part('disk', disk)),
        ...held('memory', part('memory', reads[system].memory)),
        ...held('received', part('received', reads[system].received)),
        ...held('written', part('written', reads[system].written)),
    };
    if (Object.keys(parts).length === 0) {
        throw new Error(missing.join('; '));
    }
    return { ...parts, system, ...(missing.length === 0 ? {} : { missing }) };
}

function held<Name extends string, Value>(
    name: Name,
    value: undefined | Value,
): Partial<Record<Name, Value>>;
function held(name: string, value: unknown): Readonly<Record<string, unknown>> {
    return value === undefined ? {} : { [name]: value };
}

const shell = '/bin/sh';

// value: the meter of a machine, read from what its kernel reports, asked through the handle by one run of its shell.
// The system is told by what it is, the name `uname -s` says, never by which programs it has: a Mac that has `nproc`
// is still read as a Mac.
// invariant: a machine that does not answer, or whose kernel no meter reads, is not read; a part it does not say is
// left out, with why, and leaves the others.
export const kernel: Meter & Weigher = {
    read: async (context, machine) => {
        const answers = cut(await answered(context, machine, shell, [shell, '-c', readingOf]));
        return readingFrom(kernelOf(answerOf(answers, 'kernel', naming)), answers);
    },
    programs: async (context, machine) => {
        const system = kernelOf(await answered(context, machine, naming, naming.split(' ')));
        const [named, script, programs] = weighed[system];
        return programs(await answered(context, machine, named, [shell, '-c', script]));
    },
};
