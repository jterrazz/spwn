import { packageData } from '@spwn/test/data';
import { grounds, systems } from '@spwn/test/double';
import type { HeldSystem } from '@spwn/test/double';

import type { Block } from '../../../../block.ts';
import { said } from '../../../../plugin.ts';
import type { Effect, Step } from '../../../../plugin.ts';
import { quoted } from '../../../../quote.ts';
import { programs, written } from './findings.ts';
import { taken } from './taken.ts';
import { trial } from './trial.ts';

// value: what a step of an effect fails to say, each with its place: a step that is not sound, or cannot say its writes.
function unsound(steps: readonly Step[]): string[] {
    return steps.flatMap((given, at) => {
        const refused = said(given);
        return refused === undefined
            ? []
            : [`step ${String(at + 1)} (${given.does()}): ${refused.message}`];
    });
}

// invariant: an effect of blocks runs nothing on a system: the core writes its blocks through the door of the files,
// and the proof of that writing is the setting brick's. What is proved here is each value the document lists: taken,
// and every block it keeps sound. A document that lists no value leaves the values to the effect's own proof.
function placed(
    given: Effect,
    blocks: (value: string) => readonly Block[],
    values: readonly string[],
): string[] {
    return values.flatMap((value) => {
        const kept = taken(blocks, value);
        if (kept instanceof Error) {
            return [`${given.name}: ${quoted(value)} is refused: ${kept.message}`];
        }
        return kept.flatMap((block) => {
            const refused = block.sound();
            return refused === undefined
                ? []
                : [`${given.name}: ${quoted(value)}: ${refused.message}`];
        });
    });
}

type Proved = { readonly findings: string[]; readonly ran: boolean };

// invariant: a value is proved on a system that has the programs its steps run, from a fresh machine and from each
// ground a case of one of those programs lays; a value refused, or whose steps cannot say their writes, is said, and
// proved on no machine.
function prove(
    given: Effect,
    set: (value: string) => readonly Step[],
    system: HeldSystem,
    value: string,
): Proved {
    const base = `${given.name} on ${system.name}`;
    const steps = taken(set, value);
    if (steps instanceof Error) {
        return {
            findings: [`${base}: ${quoted(value)} is refused: ${steps.message}`],
            ran: false,
        };
    }
    const unsaid = unsound(steps);
    if (unsaid.length > 0) {
        return {
            findings: unsaid.map((finding) => `${base}: set ${quoted(value)}, ${finding}`),
            ran: true,
        };
    }
    const everything = [...steps, ...given.undo];
    const runs = programs(everything);
    if (!system.has(runs)) {
        return { findings: [], ran: false };
    }
    const data = packageData();
    const laid = grounds(data);
    const findings: string[] = [];
    for (const ground of ['', ...Object.keys(laid).toSorted()]) {
        if (ground !== '' && !runs.includes(ground.split('/')[0] ?? '')) {
            continue;
        }
        findings.push(
            ...trial({
                declared: written(everything),
                effect: given,
                ground: laid[ground],
                had: ground === '' ? 'a fresh machine had' : 'it had',
                steps,
                system,
                value,
                where: ground === '' ? base : `${base}, on the ground ${ground}`,
            }),
        );
    }
    return { findings, ran: true };
}

// invariant: an effect is proved on every fake system that has the programs its steps run, from a fresh machine and
// from each ground a case of one of those programs lays: each value is set, then taken back, and every step exits
// 0. What each program reads of the machine after the taking back is what it read before the value was set, so an
// undo that takes away what the machine already held is refused; and so are its files, so an undo that leaves a file
// no program reads any more is refused too. Every file the value or its undo changes on the way is one the effect
// declares, so the files a setting changes are a part of those its steps say. A set stopped after any of its steps,
// as a run killed there leaves it, is finished by the next: set again, the machine is as one whole set leaves it, so
// the undo that follows takes it back whole. Every finding is said, system by system, value by value, ground by ground.
export function check(given: Effect, ...values: readonly string[]): string[] {
    const unsoundly = given.sound();
    if (unsoundly !== undefined) {
        return [`${given.name}: ${unsoundly.message}`];
    }
    if (given.blocks !== undefined) {
        return placed(given, given.blocks, values);
    }
    if (given.set === undefined || values.length === 0) {
        return [`${given.name}: proved with no value: name each value the effect takes`];
    }
    const findings: string[] = [];
    let ran = false;
    for (const system of systems(packageData())) {
        for (const value of values) {
            const proved = prove(given, given.set, system, value);
            findings.push(...proved.findings);
            ran ||= proved.ran;
        }
    }
    if (!ran) {
        findings.push(`${given.name}: no fake system has the programs its steps run`);
    }
    return findings;
}
