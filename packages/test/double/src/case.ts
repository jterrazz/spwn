import { posix } from 'node:path';

import type { Folder } from './data.ts';
import { quote } from './program.ts';
import { RefusedError } from './refused.ts';
import { all } from './systems.ts';

// value: a tree of files by their path from its root, as the package's data or an extension's, handed in as values.

export interface Tree {
    readonly files: readonly string[];
    readonly read: (path: string) => string | undefined;
}

export function treeOf(folder: Folder): Tree {
    return mapTree(folder.files);
}

export function mapTree(files: Readonly<Record<string, string>>): Tree {
    return { files: Object.keys(files).toSorted(), read: (path) => files[path] };
}

// value: whether a path matches a pattern whose `*` stands for any part of one folder's name.

export function matches(path: string, pattern: string): boolean {
    const parts = path.split('/');
    const wanted = pattern.split('/');
    const part = (at: number): RegExp =>
        new RegExp(
            `^${(wanted[at] ?? '').replaceAll('.', String.raw`\.`).replaceAll('*', '[^/]*')}$`,
            'u',
        );
    return parts.length === wanted.length && parts.every((each, at) => part(at).test(each));
}

// value: where the cases of a program are: the folder a case is in names the one program its runs call.

export const cases = 'programs/*/cases/*.spec.yaml';

// value: where the cases only the emulator reads are, beside the shared ones: the Go kit globs `cases/` alone, so a
// case here, which says a placeholder or a state to start from, is no case of the Go's (plan amendment 45).

export const emulated = 'programs/*/emulated/*.spec.yaml';

const droppedLine = /^(?<path>\S+\.spec\.yaml): dropped by amendment \d+$/u;

// invariant: a case a line of `dropped.txt` names is no case of the emulator: the Go kit reads it still, unchanged,
// and the emulator holds a case of its own for the behaviour (plan amendments 42 and 44).

export function dropped(tree: Tree): ReadonlySet<string> {
    return new Set(
        (tree.read('dropped.txt') ?? '')
            .split('\n')
            .map((line) => droppedLine.exec(line.trim())?.groups?.path)
            .filter((path) => path !== undefined),
    );
}

// value: the cases of a tree: the files a pattern names, the emulator's own beside them when the pattern is the
// package's, less those it dropped.

export function caseFiles(tree: Tree, pattern = cases): string[] {
    const gone = pattern === cases ? dropped(tree) : new Set<string>();
    return tree.files.filter(
        (path) =>
            (matches(path, pattern) || (pattern === cases && matches(path, emulated))) &&
            !gone.has(path),
    );
}

export interface Run {
    readonly command: string;
    readonly exit: number;
    readonly stderr: string;
    readonly stdin: string;
    readonly stdout: string;
}

// value: one behaviour of one program, as a spec document of the shared test framework: the ground it lays as the
// home, the processes it starts, and its runs, each exact; the kernel it needs is read from its name.

export interface Case {
    readonly description: string;
    readonly env: readonly string[];
    readonly fixture: string;
    readonly kernel: string;
    readonly runs: readonly Run[];
    readonly serve: readonly Readonly<Record<string, Readonly<Record<string, string>>>>[];
}

function record(
    value: unknown,
    where: string,
    fields?: readonly string[],
): Record<string, unknown> {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        throw new RefusedError(`${where}: not a mapping`);
    }
    const found: Record<string, unknown> = Object.fromEntries(Object.entries(value));
    const unknown = Object.keys(found).find((key) => fields !== undefined && !fields.includes(key));
    if (unknown !== undefined) {
        throw new RefusedError(`${where}: field ${unknown} not found in the grammar of a case`);
    }
    return found;
}

function list(value: unknown): readonly unknown[] {
    return Array.isArray(value) ? value : [];
}

export function text(value: unknown): string {
    if (typeof value === 'string') {
        return value;
    }
    return typeof value === 'number' || typeof value === 'boolean' ? String(value) : '';
}

function runOf(value: unknown, where: string): Run {
    const run = record(value, where, ['command', 'stdin', 'exit', 'stdout', 'stderr']);
    const { exit } = run;
    if (exit !== undefined && exit !== null && !Number.isInteger(exit)) {
        throw new RefusedError(
            `${where}: exit ${typeof exit === 'number' || typeof exit === 'string' ? exit : typeof exit} is no whole number`,
        );
    }
    return {
        command: scalar(run.command, where),
        exit: typeof exit === 'number' ? exit : 0,
        stderr: scalar(run.stderr, where),
        stdin: scalar(run.stdin, where),
        stdout: scalar(run.stdout, where),
    };
}

// invariant: a stream of a case is text: a list or a mapping is refused as Go's reader refuses it, and a plain scalar
// YAML reads as a number, a boolean or null is refused too, since Go would keep its characters where this reader cannot:
// stricter than Go, never different from it.

function scalar(value: unknown, where: string): string {
    if (value === undefined || typeof value === 'string') {
        return value ?? '';
    }
    if (typeof value === 'object' && value !== null) {
        throw new RefusedError(`${where}: a stream is a scalar, never a list or a mapping`);
    }
    const parsedAs = typeof value === 'number' || typeof value === 'boolean' ? value : null;
    throw new RefusedError(
        `${where}: a stream reads as ${parsedAs === null ? 'null' : typeof parsedAs}: quote it, as '${String(parsedAs)}'`,
    );
}

function served(value: unknown, where: string): Record<string, Record<string, string>> {
    return Object.fromEntries(
        Object.entries(record(value, where)).map(([word, env]) => [
            word,
            Object.fromEntries(
                Object.entries(record(env ?? {}, where)).map(([key, said]) => [key, text(said)]),
            ),
        ]),
    );
}

function parsed(path: string, raw: string): Case {
    const document = record(Bun.YAML.parse(raw), path, [
        'description',
        'fixture',
        'env',
        'serve',
        'runs',
    ]);
    const kernel = all().find((system) =>
        posix
            .basename(path)
            .endsWith(`-on-${system.ground.hardware.kernel.toLowerCase()}.spec.yaml`),
    );
    if (list(document.runs).length === 0) {
        throw new RefusedError(`${path}: a case has no run: it says nothing`);
    }
    return {
        description: text(document.description),
        env: list(document.env).map(text),
        fixture: text(document.fixture),
        kernel: kernel?.ground.hardware.kernel ?? '',
        runs: list(document.runs).map((run) => runOf(run, path)),
        serve: list(document.serve).map((entry) => served(entry, path)),
    };
}

// value: every case of every program, by its path from the folder of the emulated systems.

export function read(tree: Tree, pattern = cases): Record<string, Case> {
    return Object.fromEntries(
        caseFiles(tree, pattern).map((path) => [path, parsed(path, tree.read(path) ?? '')]),
    );
}

export function programOf(path: string): string {
    return posix.basename(posix.dirname(posix.dirname(path)));
}

// value: the files of a fixture, a folder written `./__fixtures__/<name>/` beside the case, by their path inside it.

export function fixture(tree: Tree, dir: string, named: string): Record<string, string> {
    if (named === '') {
        return {};
    }
    if (!named.startsWith('./__fixtures__/') || !named.endsWith('/')) {
        throw new RefusedError(
            `fixture ${quote(named)}: a ground is a folder under the \`__fixtures__/\` beside the case, written \`./__fixtures__/<name>/\``,
        );
    }
    const root = posix.join(dir, named.slice(0, -1));
    return Object.fromEntries(
        tree.files
            .filter((path) => path.startsWith(`${root}/`))
            .map((path) => [path.slice(root.length + 1), tree.read(path) ?? '']),
    );
}
