import { definedProgram } from './define.ts';
import type { Extension, Program } from './define.ts';
import { heldBy } from './ledgers.ts';
import type { Ledger } from './machine.ts';
import type { State } from './program.ts';
import { RefusedError } from './refused.ts';
import { known } from './state.ts';
import { packageStates } from './states.ts';

export function admitted(program: Program): void {
    if (!definedProgram(program)) {
        throw new RefusedError(
            `\`${program.program}\` was not made by defineProgram: a machine takes an extension's program as the package's primitive made it, answering through the states it declares`,
        );
    }
}

export function ledgersOf(extensions: readonly Extension[]): ReadonlyMap<string, Ledger> {
    const ledgers = new Map<string, Ledger>();
    for (const extension of extensions) {
        const ledger = heldBy(extension);
        for (const program of extension.programs) {
            ledgers.set(program.program, ledger);
        }
    }
    return ledgers;
}

export function standIns(programs: readonly Program[]): readonly Program[] {
    for (const program of programs) {
        admitted(program);
        if (program.declared === undefined) {
            throw new RefusedError(
                `\`${program.program}\` is neither declared nor held to ledgers: a stand-in says who declared it, and a program held to ledgers comes in by its extension`,
            );
        }
    }
    return programs;
}

export function statesOf(programs: readonly Program[]): readonly State<unknown>[] {
    const found = new Map<string, State<unknown>>(
        packageStates.map((state) => [state.name, state]),
    );
    for (const state of programs.flatMap((each) => each.states)) {
        if (!known(state)) {
            throw new RefusedError(
                `the state ${state.name} was not made by defineState: a machine holds the states the package's primitive made`,
            );
        }
        if (found.get(state.name) !== undefined && found.get(state.name) !== state) {
            throw new RefusedError(
                `two states are named ${state.name}: a state has one owner, and one definition`,
            );
        }
        found.set(state.name, state);
    }
    return [...found.values()].toSorted((a, b) => (a.name < b.name ? -1 : 1));
}
