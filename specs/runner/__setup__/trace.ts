import { isAbsolute, join, resolve } from 'node:path';

// value: what a process did to a path, read from one line of strace: read its bytes, listed its names, asked whether
// it is there, wrote or removed it, or ran it.
export type Act = 'exec' | 'list' | 'probe' | 'read' | 'write';

export interface Access {
    readonly act: Act;
    readonly argv: readonly string[];
    readonly found: boolean;
    readonly path: string;
    readonly pid: number;
}

export interface Traced {
    readonly accesses: readonly Access[];
    readonly cut: readonly string[];
}

// value: the calls strace is asked to show, every one that names a path on arm64, where each takes a folder by its
// descriptor, which `-y` prints with the folder's path.
export const traced = [
    'openat',
    'newfstatat',
    'statx',
    'faccessat',
    'faccessat2',
    'readlinkat',
    'mkdirat',
    'unlinkat',
    'renameat',
    'renameat2',
    'linkat',
    'symlinkat',
    'execve',
    'execveat',
] as const;

const writing = /O_WRONLY|O_RDWR|O_CREAT|O_TRUNC/;
const decoded = /^-?\d+<(.*)>$/;

interface Call {
    readonly args: readonly string[];
    readonly name: string;
    readonly pid: number;
    readonly result: string;
}

function quoted(text: string, from: number): { end: number; value: string } {
    let value = '';
    let at = from + 1;
    while (at < text.length && text[at] !== '"') {
        if (text[at] === '\\') {
            const next = text[at + 1] ?? '';
            const escapes: Record<string, string> = { '"': '"', '\\': '\\', n: '\n', t: '\t' };
            value += escapes[next] ?? `\\${next}`;
            at += 2;
        } else {
            value += text[at];
            at += 1;
        }
    }
    return { end: at + 1, value };
}

function argsOf(text: string): string[] {
    const args: string[] = [];
    let current = '';
    let depth = 0;
    let at = 0;
    while (at < text.length) {
        const char = text[at] ?? '';
        if (char === '"') {
            const read = quoted(text, at);
            current += `"${read.value}"${text.slice(read.end, read.end + 3) === '...' ? '...' : ''}`;
            at = read.end + (text.slice(read.end, read.end + 3) === '...' ? 3 : 0);
            continue;
        }
        if ('[{<'.includes(char)) {
            depth += 1;
        } else if (']}>'.includes(char)) {
            depth -= 1;
        }
        if (char === ',' && depth === 0) {
            args.push(current.trim());
            current = '';
        } else {
            current += char;
        }
        at += 1;
    }
    if (current.trim() !== '') {
        args.push(current.trim());
    }
    return args;
}

const whole = /^(\d+) (\w+)\((.*)\) += (.*)$/;
const started = /^(\d+) (\w+)\((.*) <unfinished \.\.\.>$/;
const resumed = /^(\d+) <\.\.\. (\w+) resumed>(.*)\) += (.*)$/;

function callsOf(text: string): Call[] {
    const open = new Map<number, string>();
    const calls: Call[] = [];
    for (const line of text.split('\n')) {
        const begun = started.exec(line);
        if (begun !== null) {
            open.set(Number(begun[1]), begun[3] ?? '');
            continue;
        }
        const ended = resumed.exec(line);
        const done = ended ?? whole.exec(line);
        if (done === null) {
            continue;
        }
        const pid = Number(done[1]);
        const head = ended === null ? '' : (open.get(pid) ?? '');
        open.delete(pid);
        calls.push({ args: argsOf(head + (done[3] ?? '')), name: done[2] ?? '', pid, result: done[4] ?? '' });
    }
    return calls;
}

function stringOf(arg: string | undefined): string | undefined {
    if (arg === undefined || !arg.startsWith('"') || arg.endsWith('...')) {
        return undefined;
    }
    return arg.slice(1, -1);
}

function folderOf(arg: string | undefined): string | undefined {
    return arg === undefined ? undefined : decoded.exec(arg.replace(/^AT_FDCWD/, '0'))?.[1];
}

// value: the path a call named, from the folder of its descriptor and its name: undefined when strace cut the name
// short or printed no folder, which the caller counts as a read it cannot name.
function named(folder: string | undefined, name: string | undefined): string | undefined {
    if (name === undefined) {
        return undefined;
    }
    if (isAbsolute(name)) {
        return resolve(name);
    }
    if (folder === undefined) {
        return undefined;
    }
    return name === '' ? folder : join(folder, name);
}

function succeeded(result: string): boolean {
    return !result.startsWith('-1');
}

interface Named {
    readonly act: Act;
    readonly path: string | undefined;
}

function opened(call: Call): Named[] {
    const flags = call.args[2] ?? '';
    const path = named(folderOf(call.args[0]), stringOf(call.args[1]));
    const landed = decoded.exec(call.result)?.[1];
    const at = landed ?? path;
    if (!succeeded(call.result)) {
        return [{ act: 'probe', path }];
    }
    if (flags.includes('O_DIRECTORY')) {
        return [{ act: 'list', path: at }];
    }
    if (flags.includes('O_PATH')) {
        return [{ act: 'probe', path: at }];
    }
    const reads: Named[] = /O_CREAT|O_TRUNC|O_WRONLY/.test(flags) ? [] : [{ act: 'read', path: at }];
    return writing.test(flags) ? [...reads, { act: 'write', path: at }] : reads;
}

function made(call: Call): Named[] {
    const pairs: Record<string, number[]> = {
        linkat: [2],
        mkdirat: [0],
        renameat: [0, 2],
        renameat2: [0, 2],
        symlinkat: [1],
        unlinkat: [0],
    };
    if (!succeeded(call.result)) {
        return (pairs[call.name] ?? []).map((at) => ({
            act: 'probe' as const,
            path: named(folderOf(call.args[at]), stringOf(call.args[at + 1])),
        }));
    }
    return (pairs[call.name] ?? []).map((at) => ({
        act: 'write' as const,
        path: named(folderOf(call.args[at]), stringOf(call.args[at + 1])),
    }));
}

function argvOf(arg: string | undefined): string[] {
    if (arg === undefined || !arg.startsWith('[')) {
        return [];
    }
    return argsOf(arg.slice(1, -1)).map((one) => stringOf(one) ?? one);
}

function namedBy(call: Call): Named[] {
    if (call.name === 'openat') {
        return opened(call);
    }
    if (call.name === 'execve') {
        return [{ act: 'exec', path: stringOf(call.args[0]) }];
    }
    if (call.name === 'execveat') {
        return [{ act: 'exec', path: named(folderOf(call.args[0]), stringOf(call.args[1])) }];
    }
    if (call.name in { linkat: 1, mkdirat: 1, renameat: 1, renameat2: 1, symlinkat: 1, unlinkat: 1 }) {
        return made(call);
    }
    return [{ act: 'probe', path: named(folderOf(call.args[0]), stringOf(call.args[1])) }];
}

// invariant: every call strace printed is either an access with a path, or a line of `cut`, the calls whose path
// could not be read; a caller that keys a run on its accesses refuses to key one with any line in `cut`.
export function traceOf(text: string): Traced {
    const accesses: Access[] = [];
    const argvs = new Map<number, readonly string[]>();
    const none: readonly string[] = [];
    const cut: string[] = [];
    for (const call of callsOf(text)) {
        if (call.name.startsWith('execve') && succeeded(call.result)) {
            argvs.set(call.pid, argvOf(call.args[call.name === 'execve' ? 1 : 2]));
        }
        for (const one of namedBy(call)) {
            if (one.path === undefined) {
                cut.push(`${call.pid} ${call.name}(${call.args.slice(0, 2).join(', ')})`);
            } else {
                accesses.push({
                    act: one.act,
                    argv: argvs.get(call.pid) ?? none,
                    found: succeeded(call.result), path: one.path, pid: call.pid });
            }
        }
    }
    return { accesses, cut };
}
