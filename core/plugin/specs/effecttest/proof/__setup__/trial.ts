import type { Computer, System } from '@spwn/test/double';

import type { Effect, Step } from '../../../../plugin.ts';
import { quoted } from '../../../../quote.ts';
import { apart, changed, same, sameFiles, told, undeclared } from './findings.ts';
import type { Reads } from './findings.ts';
import { play } from './play.ts';

type Files = Readonly<Record<string, string>>;

// value: one value of an effect on one system from one ground: the steps its set runs, the files its steps declare, the
// words that place it in a finding, and the files the ground lays, none for a fresh machine.
export type Round = {
    readonly declared: readonly string[];
    readonly effect: Effect;
    readonly ground: Files | undefined;
    readonly had: string;
    readonly steps: readonly Step[];
    readonly system: System;
    readonly value: string;
    readonly where: string;
};

// invariant: a set stopped after each of its steps but the last, then set again from there, leaves the machine as
// one whole set does: what each program reads, and every file. A run of the next set that fails is said too.
function finished(round: Round, whole: Reads, files: Files): string[] {
    const { ground, steps, system, value, where } = round;
    const findings: string[] = [];
    for (let stopped = 1; stopped < steps.length; stopped += 1) {
        const machine: Computer = system.boot(ground);
        const failed = play(machine, { phase: 'set', value, where }, steps.slice(0, stopped));
        if (failed.length > 0) {
            return [...findings, ...failed];
        }
        const phase = `set again after a set stopped after step ${String(stopped)}`;
        const again = play(machine, { phase, value, where }, steps);
        const reads = machine.observe();
        const lead = `${where}: set ${quoted(value)} stopped after step ${String(stopped)} then set again leaves`;
        if (again.length > 0) {
            findings.push(...again);
        } else if (!same(whole, reads)) {
            const was = told(apart(whole, reads));
            findings.push(`${lead} ${told(apart(reads, whole))}, where a whole set leaves ${was}`);
        } else if (!sameFiles(files, machine.state.files)) {
            const now = changed(files, machine.state.files).join('; ');
            findings.push(`${lead} ${now}, where a whole set does not`);
        }
    }
    return findings;
}

// invariant: what each program reads of the machine after the taking back is what it read before the value was set,
// and so are its files: an undo that takes away what the machine already held is refused, and so is one that leaves a
// file no program reads any more.
function undone(round: Round, machine: Computer, before: Reads, held: Files): string[] {
    const { had, value, where } = round;
    const after = machine.observe();
    const left = changed(held, machine.state.files);
    if (!same(before, after)) {
        const now = told(apart(after, before));
        const was = told(apart(before, after));
        return [`${where}: set ${quoted(value)} then undo leaves ${now}, where ${had} ${was}`];
    }
    return left.length > 0
        ? [`${where}: set ${quoted(value)} then undo leaves ${left.join('; ')}`]
        : [];
}

// invariant: a value of an effect is set, then taken back, on a machine booted from the ground: every step exits 0, a
// set stopped part way is finished by the next, the taking back leaves what the machine read and held, and every file
// that changes on the way is one the effect declares.
export function trial(round: Round): string[] {
    const { effect, ground, steps, system, value, where } = round;
    const machine = system.boot(ground);
    const before = machine.observe();
    const held = { ...machine.state.files };
    const failed = play(machine, { phase: 'set', value, where }, steps);
    const set = { ...machine.state.files };
    const whole = machine.observe();
    const finishing = failed.length === 0 ? finished(round, whole, set) : [];
    const taking = play(machine, { phase: 'undo', value, where }, effect.undo);
    return [
        ...failed,
        ...finishing,
        ...taking,
        ...undone(round, machine, before, held),
        ...undeclared(round.declared, machine.state.home, held, set, machine.state.files).map(
            (file) =>
                `${where}: set ${quoted(value)} or its undo changes the file ${file}, which the effect does not declare`,
        ),
    ];
}
