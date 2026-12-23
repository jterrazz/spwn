import { failed, noProgram, UnstartedError } from '../../contract/errors.ts';
import type { Kernel } from '../../contract/kernel.ts';
import type { Command } from '../../contract/local.ts';

// value: a path from the root, made clean: no empty name, no `.`, and a `..` taking the name before it away.
export function cleaned(path: string): string {
    const kept: string[] = [];
    for (const name of path.split('/')) {
        if (name === '..') {
            kept.pop();
        } else if (name !== '' && name !== '.') {
            kept.push(name);
        }
    }
    return `/${kept.join('/')}`;
}

// value: the environment a command is handed, as the child receives it: each line `NAME=value`, a name written twice
// the last of its values; a line with no `=` or no name is refused before anything runs. The names are gathered in a
// map and its entries made own properties, so a name such as `__proto__` is a variable like any other.
export function environmentOf(command: Command): Readonly<Record<string, string>> {
    const environment = new Map<string, string>();
    for (const line of command.env ?? []) {
        const at = line.indexOf('=');
        if (at < 1) {
            const why = 'a line of its environment is no NAME=value';
            throw new UnstartedError(failed, command.program, why);
        }
        environment.set(line.slice(0, at), line.slice(at + 1));
    }
    return Object.fromEntries(environment);
}

// value: the folders a bare name is looked for in: those of each `PATH=` line of the command's environment, in the
// order the lines are written, as the Go looks.
function paths(command: Command): readonly string[] {
    return (command.env ?? [])
        .filter((line) => line.startsWith('PATH='))
        .flatMap((line) => line.slice('PATH='.length).split(':'));
}

// value: whether a mode lets someone run the file: any of its three bits of running.
function runnable(mode: number): boolean {
    return [1, 8, 64].some((bit) => Math.floor(mode / bit) % 2 === 1);
}

async function runs(kernel: Kernel, file: string): Promise<boolean> {
    const told = await kernel.boot.stat(file);
    return 'value' in told && told.value.kind === 'file' && runnable(told.value.mode % 0o1000);
}

// invariant: a bare name is found on the PATHs the command is given, never on the engine's, each folder of them taken
// only from the root; a name with a `/` is taken only whole, from the root; `.`, `..` and an empty name are no
// program; what is found is a plain file, its links followed, that someone may run.
export async function resolved(kernel: Kernel, command: Command): Promise<string> {
    const name = command.program;
    if (name.includes('/')) {
        if (!name.startsWith('/') || !(await runs(kernel, name))) {
            throw new UnstartedError(noProgram, name);
        }
        return name;
    }
    if (name !== '' && name !== '.' && name !== '..') {
        for (const folder of paths(command)) {
            const candidate = cleaned(`${folder}/${name}`);
            if (folder.startsWith('/') && (await runs(kernel, candidate))) {
                return candidate;
            }
        }
    }
    throw new UnstartedError(noProgram, name);
}
