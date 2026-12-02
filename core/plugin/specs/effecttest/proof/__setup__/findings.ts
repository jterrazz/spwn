import type { Step } from '../../../../plugin.ts';

// value: what each program read of a machine, by the name of the program.
export type Reads = Readonly<Record<string, readonly string[]>>;

function equal(left: readonly string[], right: readonly string[]): boolean {
    return left.length === right.length && left.every((one, at) => one === right[at]);
}

// value: whether two machines read the same keys with every program, in the same order.
export function same(left: Reads, right: Reads): boolean {
    const names = Object.keys(left);
    return (
        names.length === Object.keys(right).length &&
        names.every(
            (program) => program in right && equal(left[program] ?? [], right[program] ?? []),
        )
    );
}

// value: whether two machines hold the same files, each with the same text.
export function sameFiles(
    left: Readonly<Record<string, string>>,
    right: Readonly<Record<string, string>>,
): boolean {
    const names = Object.keys(left);
    return (
        names.length === Object.keys(right).length &&
        names.every((file) => Object.hasOwn(right, file) && left[file] === right[file])
    );
}

// value: what each program read that the other reading did not, so a finding names the programs an undo changed and
// none of those it left as they were.
export function apart(seen: Reads, other: Reads): Reads {
    return Object.fromEntries(
        Object.entries(seen).filter(([program, keys]) => !equal(keys, other[program] ?? [])),
    );
}

export function told(seen: Reads): string {
    return Object.keys(seen)
        .toSorted()
        .map((program) => {
            const keys = seen[program] ?? [];
            return `${program}: ${keys.length > 0 ? keys.join(', ') : 'nothing'}`;
        })
        .join('; ');
}

// value: every file the steps say they may change, each once.
export function written(steps: readonly Step[]): string[] {
    return [...new Set(steps.flatMap((given) => given.files()))].toSorted();
}

// value: the programs the steps run, each once, in the order they first run.
export function programs(steps: readonly Step[]): string[] {
    const named = steps.flatMap((step) => step.run().slice(0, 1));
    return [...new Set(named)];
}

// invariant: each file the machine holds after the taking back that it did not hold before, holds no more, or holds
// otherwise, by its path. An empty file where there was none is no change: git leaves its global file so once its last
// key is unset, and an empty file is read as none. A folder made is no change either: no program reads an empty folder,
// and an undo that took it away could take the user's.
export function changed(
    before: Readonly<Record<string, string>>,
    after: Readonly<Record<string, string>>,
): string[] {
    const said: string[] = [];
    for (const file of Object.keys(after).toSorted()) {
        const was = before[file];
        const is = after[file] ?? '';
        if (was === undefined && is !== '') {
            said.push(`the file ${file}, which was not there`);
        } else if (was !== undefined && was !== is) {
            said.push(`the file ${file} changed`);
        }
    }
    for (const file of Object.keys(before).toSorted()) {
        if (!Object.hasOwn(after, file)) {
            said.push(`no file ${file}, which was there`);
        }
    }
    return said;
}

// invariant: the files that change from each state of the machine to the next and that the effect does not declare,
// each once, by the path it declares a file by: from the home, or from the root outside it. A file that appears
// empty where there was none is no change, as for the taking back.
export function undeclared(
    declared: readonly string[],
    home: string,
    ...states: readonly Readonly<Record<string, string>>[]
): string[] {
    const said: string[] = [];
    for (const [at, is] of states.slice(1).entries()) {
        const was = states[at] ?? {};
        for (const file of [...new Set([...Object.keys(was), ...Object.keys(is)])].toSorted()) {
            const held = Object.hasOwn(was, file);
            const after = is[file] ?? '';
            if (
                (held === Object.hasOwn(is, file) && was[file] === is[file]) ||
                (!held && after === '')
            ) {
                continue;
            }
            const named = file.startsWith(`${home}/`) ? file.slice(home.length + 1) : file;
            if (!declared.includes(named) && !said.includes(named)) {
                said.push(named);
            }
        }
    }
    return said;
}
