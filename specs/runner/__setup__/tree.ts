import { createHash } from 'node:crypto';

// value: one thing a run depends on, valued from git at the commit: what stands at a path (`entry`), the names a folder
// holds (`names`), a folder's whole tree (`tree`), or the commit and every ref (`refs`).
export interface Input {
    readonly kind: 'entry' | 'names' | 'refs' | 'tree';
    readonly path: string;
}

interface Entry {
    readonly id: string;
    readonly mode: string;
    readonly type: string;
}

// value: a commit's tree as git holds it: what stands at each path, the names each folder holds, the root's tree id,
// and the commit with every ref, which a run that read the history is keyed on.
export interface Tree {
    readonly children: ReadonlyMap<string, readonly string[]>;
    readonly entries: ReadonlyMap<string, Entry>;
    readonly refs: string;
    readonly root: string;
}

function git(root: string, args: readonly string[]): string {
    const run = Bun.spawnSync(['git', ...args], { cwd: root, stderr: 'pipe', stdout: 'pipe' });
    if (run.exitCode !== 0) {
        throw new Error(`git ${args.join(' ')} failed: ${run.stderr.toString().trim()}`);
    }
    return run.stdout.toString();
}

function parentOf(path: string): string {
    return path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
}

export function treeOf(root: string, commit = 'HEAD'): Tree {
    const entries = new Map<string, Entry>();
    const children = new Map<string, string[]>();
    for (const line of git(root, ['ls-tree', '-r', '-t', '-z', '--full-tree', commit]).split(
        '\0',
    )) {
        const tab = line.indexOf('\t');
        if (tab === -1) {
            continue;
        }
        const [mode = '', type = '', id = ''] = line.slice(0, tab).split(' ');
        const path = line.slice(tab + 1);
        entries.set(path, { id, mode, type });
        const parent = parentOf(path);
        const names = children.get(parent) ?? [];
        names.push(`${type} ${path.slice(parent === '' ? 0 : parent.length + 1)}`);
        children.set(parent, names);
    }
    const head = git(root, ['rev-parse', commit]).trim();
    const refs = git(root, ['for-each-ref', '--format=%(refname) %(objectname)']).trim();
    return {
        children,
        entries,
        refs: `HEAD ${head}\n${refs}`,
        root: git(root, ['rev-parse', `${commit}^{tree}`]).trim(),
    };
}

// invariant: an input's value is read from git alone, so a run's inputs are valued the same on every host that holds
// the commit, and before the run as after it.
export function valueOf(tree: Tree, input: Input): string {
    if (input.kind === 'refs') {
        return tree.refs;
    }
    if (input.kind === 'names') {
        return [...(tree.children.get(input.path) ?? [])].toSorted().join('\n');
    }
    if (input.path === '') {
        return input.kind === 'tree' ? tree.root : 'tree';
    }
    const entry = tree.entries.get(input.path);
    if (entry === undefined) {
        return 'none';
    }
    if (input.kind === 'tree' || entry.type !== 'tree') {
        return `${entry.mode} ${entry.type} ${entry.id}`;
    }
    return 'tree';
}

export function sumOf(lines: readonly string[]): string {
    return createHash('sha256').update(lines.toSorted().join('\n')).digest('hex');
}

// value: the digest of a run's inputs valued on a tree: the same inputs valued the same give the same digest.
export function digestOf(tree: Tree, inputs: readonly Input[]): string {
    return sumOf(inputs.map((input) => `${input.kind}\t${input.path}\t${valueOf(tree, input)}`));
}
