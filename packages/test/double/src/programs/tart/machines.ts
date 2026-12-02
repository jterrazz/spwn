import { compare, quote, refused, said, without } from '../../program.ts';
import type { Answer, Condition } from '../../program.ts';

// value: where `tart` keeps its machines under the folder its own variable names, one folder per machine.

export const root = '.tart/vms/';
export const config = 'config.json';
export function folderOf(state: Condition, name: string): string {
    return `${state.home}/${root}${name}/`;
}

export function held(state: Condition, name: string): boolean {
    return state.held.includes(`${folderOf(state, name)}${config}`);
}

// value: the machines of the state by name, each the files of its folder; a folder with no configuration is none a
// case laid, so the whole state is then unknown.

export function machines(state: Condition): Map<string, Record<string, string>> | undefined {
    const found = new Map<string, Record<string, string>>();
    const prefix = `${state.home}/${root}`;
    for (const [path, content] of Object.entries(state.files).filter(([file]) =>
        file.startsWith(prefix),
    )) {
        const [machine = '', ...rest] = path.slice(prefix.length).split('/');
        if (rest.length === 0) {
            return undefined;
        }
        const files = found.get(machine) ?? without({}, '');
        Object.defineProperty(files, rest.join('/'), {
            configurable: true,
            enumerable: true,
            value: content,
            writable: true,
        });
        found.set(machine, files);
    }
    return [...found.values()].every((files) => config in files) ? found : undefined;
}

export function names(found: ReadonlyMap<string, unknown>): string[] {
    return [...found.keys()].toSorted(compare);
}

export function local(...named: string[]): boolean {
    return !named.some((each) => /[/:@]/u.test(each));
}

export function missing(name: string): Answer {
    return said({ exit: 2, stderr: `the specified VM ${quote(name)} does not exist\n` });
}

export function notRunning(name: string): Answer {
    return said({ exit: 2, stderr: `VM ${quote(name)} is not running\n` });
}

export function moved(
    state: Condition,
    from: string,
    to: string | undefined,
    files: Readonly<Record<string, string>>,
): Condition {
    const next = state.clone();
    const gone = new Set(Object.keys(files).map((file) => `${folderOf(state, from)}${file}`));
    next.files = Object.fromEntries(Object.entries(next.files).filter(([path]) => !gone.has(path)));
    for (const [file, content] of Object.entries(to === undefined ? {} : files)) {
        next.files[`${folderOf(state, to ?? from)}${file}`] = content;
    }
    return next;
}

// value: a machine a run names, once the machines are read and the name is local: refused when they cannot be, the
// refusal of a machine not there, or its files.

export function there(state: Condition, name: string): Answer | Record<string, string> {
    const found = machines(state);
    if (found === undefined || !local(name)) {
        return refused;
    }
    return found.get(name) ?? missing(name);
}

export function isAnswer(found: Answer | Record<string, string>): found is Answer {
    return 'exit' in found && 'refused' in found && typeof found.exit === 'number';
}
