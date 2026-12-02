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

const writing = /O_WRONLY|O_RDWR|O_CREAT|O_TRUNC/u;
const replacing = /O_CREAT|O_TRUNC|O_WRONLY/u;
const decoded = /^-?\d+<(?<path>.*)>$/u;
const cwd = /^AT_FDCWD/u;

function pathIn(text: string): string | undefined {
    return decoded.exec(text)?.groups?.path;
}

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

const whole = /^(?<pid>\d+) (?<name>\w+)\((?<args>.*)\) += (?<result>.*)$/u;
const started = /^(?<pid>\d+) (?<name>\w+)\((?<args>.*) <unfinished \.\.\.>$/u;
const resumed = /^(?<pid>\d+) <\.\.\. (?<name>\w+) resumed>(?<args>.*)\) += (?<result>.*)$/u;

type Groups = Record<'args' | 'name' | 'pid' | 'result', string>;

function groupsOf(pattern: RegExp, line: string): Groups | undefined {
    const found = pattern.exec(line)?.groups;
    if (found === undefined) {
        return undefined;
    }
    const { args = '', name = '', pid = '', result = '' } = found;
    return { args, name, pid, result };
}

// invariant: a call strace split in two, `<unfinished ...>` then `<... resumed>`, is one call of the process that
// began it, its arguments the two halves joined.
function callsOf(text: string): Call[] {
    const open = new Map<string, string>();
    const calls: Call[] = [];
    for (const line of text.split('\n')) {
        const begun = groupsOf(started, line);
        if (begun !== undefined) {
            open.set(begun.pid, begun.args);
            continue;
        }
        const ended = groupsOf(resumed, line);
        const done = ended ?? groupsOf(whole, line);
        if (done !== undefined) {
            const head = ended === undefined ? '' : (open.get(done.pid) ?? '');
            calls.push({
                args: argsOf(head + done.args),
                name: done.name,
                pid: Number(done.pid),
                result: done.result,
            });
            open.delete(done.pid);
        }
    }
    return calls;
}

// value: a quoted name as strace printed it, `NULL` the empty name of a call on the descriptor itself, and
// undefined for a name it cut short or did not print.
function stringOf(arg: string | undefined): string | undefined {
    if (arg === 'NULL') {
        return '';
    }
    if (arg === undefined || !arg.startsWith('"') || arg.endsWith('...')) {
        return undefined;
    }
    return arg.slice(1, -1);
}

function folderOf(arg: string | undefined): string | undefined {
    return arg === undefined ? undefined : pathIn(arg.replace(cwd, '0'));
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
    const landed = pathIn(call.result);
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
    const reads: Named[] = replacing.test(flags) ? [] : [{ act: 'read', path: at }];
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
    if (
        call.name in { linkat: 1, mkdirat: 1, renameat: 1, renameat2: 1, symlinkat: 1, unlinkat: 1 }
    ) {
        return made(call);
    }
    return [{ act: 'probe', path: named(folderOf(call.args[0]), stringOf(call.args[1])) }];
}

// invariant: every call strace printed is an access with a path, a line of `cut`, the calls whose path could not be
// read, or a call on a descriptor that is no file (a pipe, a socket, an anonymous inode), which names no path; a
// caller that keys a run on its accesses refuses to key one with any line in `cut`.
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
            } else if (isAbsolute(one.path)) {
                accesses.push({
                    act: one.act,
                    argv: argvs.get(call.pid) ?? none,
                    found: succeeded(call.result),
                    path: one.path,
                    pid: call.pid,
                });
            }
        }
    }
    return { accesses, cut };
}
