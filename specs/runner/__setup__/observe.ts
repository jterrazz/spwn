import { basename, isAbsolute, relative, sep } from 'node:path';

import type { Access } from './trace.ts';

// value: one thing a run read from the tree, valued from git at the commit it ran: what stands at a path (`entry`),
// the names a folder holds (`names`), a folder's whole tree (`tree`), or the commit and every ref (`refs`).
export interface Input {
    readonly kind: 'entry' | 'names' | 'refs' | 'tree';
    readonly path: string;
}

export interface Observation {
    readonly inputs: readonly Input[];
    readonly present: ReadonlySet<string>;
    readonly unkeyable: readonly string[];
}

// invariant: a path the key leaves out is one a run reads but the key holds another way: what pnpm installed from the
// lockfile (`node_modules`), the toolchain's packages, whose sums the key holds, and cargo's own build cache of the
// door, which cargo keys on its sources; a run's other reads outside git make it unkeyable.
const installed = (path: string): boolean =>
    path.split('/').includes('node_modules') ||
    path === '.artifacts/packages' ||
    path.startsWith('.artifacts/packages/') ||
    path === '.artifacts/door/target' ||
    path.startsWith('.artifacts/door/target/');

// value: the folders that hold what the key leaves out, made before the run, which a run may see without being keyed.
export const prepared = new Set(['.artifacts', '.artifacts/door']);

// value: the git commands whose answer is the tree's at the paths they name, or the whole tree's with none.
const trailing = /\/$/u;

const treeCommands = new Set(['check-ignore', 'clean', 'ls-files', 'status']);

// value: the flags of `rev-parse` that answer where the repository is, which no commit changes.
const placeFlags = new Set([
    '--git-dir',
    '--is-inside-work-tree',
    '--show-cdup',
    '--show-prefix',
    '--show-toplevel',
]);

function inTree(root: string, path: string): string | undefined {
    const rel = relative(root, path);
    if (!isAbsolute(path) || rel.startsWith('..') || rel.startsWith(sep)) {
        return undefined;
    }
    return rel.split(sep).join('/');
}

function within(rel: string, folder: string): boolean {
    return rel === folder || rel.startsWith(`${folder}/`);
}

function commandOf(argv: readonly string[]): { args: readonly string[]; name: string } {
    let at = 1;
    while (at < argv.length && (argv[at] ?? '').startsWith('-')) {
        at += argv[at] === '-C' || argv[at] === '-c' ? 2 : 1;
    }
    return { args: argv.slice(at + 1), name: argv[at] ?? '' };
}

function pathspecs(args: readonly string[]): string[] {
    const dash = args.indexOf('--');
    return dash === -1 ? [] : args.slice(dash + 1).map((one) => one.replace(trailing, ''));
}

function revision(arg: string): Input | undefined {
    if (arg.startsWith('HEAD:')) {
        return { kind: 'tree', path: arg.slice('HEAD:'.length).replace(trailing, '') };
    }
    if (arg === 'HEAD^{tree}') {
        return { kind: 'tree', path: '' };
    }
    return undefined;
}

// invariant: a git command a run ran in the tree is keyed by what its answer can depend on: a command of the tree's
// paths by the tree at those paths (the files it opens there are keyed as any read), `rev-parse` of `HEAD:<path>` by
// that path's tree, and any other, which can read the history or a ref, by the commit and every ref.
export function gitInputs(argv: readonly string[]): Input[] {
    const command = commandOf(argv);
    if (treeCommands.has(command.name)) {
        const paths = pathspecs(command.args);
        return (paths.length === 0 ? [''] : paths).map((path) => ({ kind: 'tree' as const, path }));
    }
    if (command.name === 'rev-parse') {
        const asked = command.args.filter((arg) => !arg.startsWith('-'));
        const inputs = asked.map(revision).filter((one) => one !== undefined);
        const placeOnly = command.args.every((arg) => placeFlags.has(arg));
        if (asked.length === 0 ? placeOnly : inputs.length === asked.length) {
            return inputs;
        }
    }
    return [{ kind: 'refs', path: '' }];
}

function isGit(argv: readonly string[]): boolean {
    return basename(argv[0] ?? '') === 'git';
}

interface Seen {
    readonly inputs: Map<string, Input>;
    readonly present: Set<string>;
    readonly produced: Set<string>;
    readonly gits: Set<readonly string[]>;
}

function producedAt(seen: Seen, rel: string): boolean {
    let at = rel;
    while (at !== '') {
        if (seen.produced.has(at)) {
            return true;
        }
        at = at.includes('/') ? at.slice(0, at.lastIndexOf('/')) : '';
    }
    return false;
}

function add(seen: Seen, input: Input): void {
    seen.inputs.set(`${input.kind}\t${input.path}`, input);
}

function took(seen: Seen, access: Access, rel: string): void {
    if (access.act === 'write') {
        seen.produced.add(rel);
        return;
    }
    if (producedAt(seen, rel)) {
        return;
    }
    if (access.found) {
        seen.present.add(rel);
    }
    add(seen, { kind: access.act === 'list' ? 'names' : 'entry', path: rel });
}

// invariant: the inputs of a run are every path of the tree it read, listed or asked about before writing it, each
// once; a path the run wrote first, or one under a folder it made, is its own output and no input; git's own reads of
// `.git` are keyed by the command that made them; any other read of `.git` keys the run on the commit and every ref.
export function observe(
    accesses: readonly Access[],
    root: string,
    real: (path: string) => string,
): Observation {
    const seen: Seen = {
        gits: new Set(),
        inputs: new Map(),
        present: new Set(),
        produced: new Set(),
    };
    for (const access of accesses) {
        const rel = inTree(root, real(access.path));
        if (rel === undefined || installed(rel)) {
            continue;
        }
        if (within(rel, '.git')) {
            if (isGit(access.argv)) {
                seen.gits.add(access.argv);
            } else {
                add(seen, { kind: 'refs', path: '' });
            }
            continue;
        }
        took(seen, access, rel === '' ? '' : rel);
    }
    for (const argv of seen.gits) {
        for (const input of gitInputs(argv)) {
            add(seen, input);
        }
    }
    return { inputs: [...seen.inputs.values()], present: seen.present, unkeyable: [] };
}
