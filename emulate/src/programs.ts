import { definedProgram } from './define.ts';
import type { Extension, Program } from './define.ts';
import { heldBy } from './ledgers.ts';
import type { Ledger } from './machine.ts';
import type { Slice } from './program.ts';
import { RefusedError } from './refused.ts';
import { known } from './slice.ts';
import { packageSlices } from './slices.ts';

export function admitted(program: Program): void {
    if (!definedProgram(program)) {
        throw new RefusedError(
            `\`${program.program}\` was not made by defineProgram: a machine takes an extension's program as the package's primitive made it, answering through the slices it declares`,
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

export function slicesOf(programs: readonly Program[]): readonly Slice<unknown>[] {
    const found = new Map<string, Slice<unknown>>(
        packageSlices.map((slice) => [slice.name, slice]),
    );
    for (const slice of programs.flatMap((each) => each.slices)) {
        if (!known(slice)) {
            throw new RefusedError(
                `the slice ${slice.name} was not made by defineState: a machine holds the slices the package's primitive made`,
            );
        }
        if (found.get(slice.name) !== undefined && found.get(slice.name) !== slice) {
            throw new RefusedError(
                `two slices are named ${slice.name}: a slice has one owner, and one definition`,
            );
        }
        found.set(slice.name, slice);
    }
    return [...found.values()].toSorted((a, b) => (a.name < b.name ? -1 : 1));
}
