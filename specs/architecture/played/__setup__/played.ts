import { posix } from 'node:path';

import { specificationsOf, tierOf } from '../../../../packages/test/tiers.ts';
import type { Files } from '../../../__setup__/files.ts';
import { jobsIn } from './workflows.ts';
import type { Job } from './workflows.ts';

export const unplayedFile = 'specs/architecture/played/unplayed.txt';

// value: what the check reads: the tree, the files git holds, and what `make` would run for a target.
export type Played = {
    readonly files: Files;
    readonly recipe: (target: string) => string;
    readonly tracked: readonly string[];
};

type Plays = (file: string) => boolean;

const suite = /\.(?:test|spec)\.tsx?$/u;
const rust = /(?:_test\.rs|\/tests\/[^/]+\.rs)$/u;
const swift = '/sources/stories/main.swift';
const cellRules = 'packages/test/cell/src/linux/__tests__/';

// value: whether a file holds tests a command of the tree runs, a story of the command line left to the lists of
// `unselected.ts`, and a draft and a fixture left aside.
function holdsTests(file: string): boolean {
    return (
        (suite.test(file) ||
            rust.test(file) ||
            [swift, '.test.sh'].some((end) => file.endsWith(end))) &&
        !/^__drafts__\/|(?:^|\/)__fixtures__\//u.test(file)
    );
}

function tier(files: Files, file: string): string {
    const [specification] = specificationsOf(files.read(file) ?? '');
    if (specification === undefined) {
        return 'emulated';
    }
    const path = posix.join(posix.dirname(file), specification);
    return tierOf(path, files.read(path) ?? '');
}

function below(file: string, path: string): boolean {
    const plain = path.replace(/^\.\//u, '').replace(/\/$/u, '');
    return file === plain || plain === '.' || file.startsWith(`${plain}/`);
}

// value: what a `bun test` runs, or the router's `test`, which leaves the real tiers to their own targets: the suites
// under its paths, but those its patterns ignore.
function bunPlays(files: Files, line: string): Plays {
    const [, routed = '', words = ''] =
        /(?:bun test|(?<routed>route\.ts) test)(?<words>[^;&|]*)/u.exec(line) ?? [];
    const ignored = [...words.matchAll(/--path-ignore-patterns='(?<glob>[^']+)'/gu)].map(
        (one) => new Bun.Glob(one.groups?.glob ?? ''),
    );
    const paths = words.split(/\s+/u).filter((word) => word.includes('/') && !word.startsWith('-'));
    return (file) =>
        suite.test(file) &&
        paths.some((path) => below(file, path)) &&
        !ignored.some((glob) => glob.match(file)) &&
        (routed === '' || tier(files, file) === 'emulated');
}

// value: what vitest runs in a member's folder: its projects of units and components read every suite but the
// stories of its pages, the project `website` reads those, and the project `cli` reads the stories of the lists.
function vitestPlays(member: string, line: string): Plays {
    const words = line.split(/\s+/u);
    const projects = words.filter((_, index) => words[index - 1] === '--project');
    const paths = words.filter((word) => suite.test(word)).map((word) => `${member}/${word}`);
    return (file) => {
        const project = file.startsWith(`${member}/specs/website/`) ? 'website' : 'unit';
        return (
            suite.test(file) &&
            below(file, member) &&
            (projects.length === 0 || projects.includes(project)) &&
            (paths.length === 0 || paths.includes(file))
        );
    };
}

// value: the scripts of the members a `pnpm` line runs: one member's by its name, or each member's that has it.
function scriptsOf(tree: Played, line: string): readonly { member: string; script: string }[] {
    const [, filter, script = ''] =
        /pnpm (?:-r|--filter (?<filter>\S+)) run (?<script>[a-z:]+)/u.exec(line) ?? [];
    if (script === '') {
        return [];
    }
    return tree.tracked
        .filter((file) => file.endsWith('/package.json') && !file.startsWith('__drafts__/'))
        .map((file) => ({ manifest: tree.files.read(file) ?? '', member: posix.dirname(file) }))
        .filter(({ manifest }) => filter === undefined || manifest.includes(`"name": "${filter}"`))
        .map(({ manifest, member }) => ({
            member,
            script:
                new RegExp(`"${script}": "(?<run>[^"]*)"`, 'u').exec(manifest)?.groups?.run ?? '',
        }));
}

// value: what one command of a job, or one line of a recipe, runs.
function plays(tree: Played, line: string): readonly Plays[] {
    const [, crate] = /cd (?<crate>[^\s;&]+) &&[^;&]*cargo test/u.exec(line) ?? [];
    const [, panel] = /cd (?<panel>[^\s;&]+) && swift run/u.exec(line) ?? [];
    const [, script] = /bash (?<script>\S+\.test\.sh)/u.exec(line) ?? [];
    return [
        ...(/bun test|route\.ts test/u.test(line) ? [bunPlays(tree.files, line)] : []),
        ...scriptsOf(tree, line).flatMap(({ member, script: run }) =>
            run
                .split('&&')
                .filter((part) => part.includes('vitest '))
                .map((part) => vitestPlays(member, part)),
        ),
        (file) => crate !== undefined && rust.test(file) && below(file, crate),
        (file) => panel !== undefined && file.endsWith(swift) && below(file, panel),
        (file) => file === script,
        (file) =>
            line.includes('linux/real.sh') &&
            suite.test(file) &&
            (file.startsWith(cellRules) || tier(tree.files, file) === 'cell'),
        (file) =>
            line.includes('macos/mac-real.sh') &&
            suite.test(file) &&
            tier(tree.files, file) === 'contract',
    ];
}

// value: the host a file asks for beyond the one that runs it: a guest the kit's list names, which no runner is, for
// the suites of `onGuest` and the files named for it; a Mac, for a suite or a test of Rust skipped anywhere else.
function asks(file: string, text: string): 'guest' | 'mac' | undefined {
    if (/^import\s*\{[^}]*\bonGuest\b[^}]*\}|^const onGuest\b/mu.test(text)) {
        return 'guest';
    }
    const skips = rust.test(file)
        ? /^#\[cfg_attr\(not\(target_os = "macos"\), ignore|^#\[cfg\(target_os = "macos"\)\]\nmod /mu
        : /^const \w+ = .*=== 'darwin' \? describe : describe\.skip/mu;
    return skips.test(text) ? 'mac' : undefined;
}

// value: the files that hold a test no job runs, by what they lack: a job, or the host a job of theirs is not.
export function silent(tree: Played): ReadonlyMap<string, string> {
    const run = jobsIn(tree.files).map((job: Job) => ({
        mac: job.mac,
        plays: [
            ...job.runs,
            ...job.targets.flatMap((name) => tree.recipe(name).split('\n')),
        ].flatMap((line) => plays(tree, line)),
    }));
    const found = new Map<string, string>();
    for (const file of tree.tracked.filter(holdsTests)) {
        const by = run.filter((job) => job.plays.some((one) => one(file)));
        const asked = asks(file, tree.files.read(file) ?? '');
        if (by.length === 0) {
            found.set(file, 'no job of .github/workflows runs it');
        } else if (asked === 'guest') {
            found.set(file, 'its suites of a marked guest are skipped by the job that runs it');
        } else if (asked === 'mac' && !by.some((job) => job.mac)) {
            found.set(file, 'its tests of a Mac are skipped by the job that runs it');
        }
    }
    return found;
}

type Listed = { readonly files: readonly string[]; readonly wrong: readonly string[] };

// value: the list as written: a line at the margin says who runs the files below it and why no job does, `<who>:
// <reason>`; a file is on a line of its own, indented by four spaces.
export function listedIn(text: string): Listed {
    const files: string[] = [];
    const wrong: string[] = [];
    let headed = false;
    for (const line of text.split('\n').filter((one) => one !== '')) {
        if (/^ {4}\S+$/u.test(line) && headed) {
            files.push(line.trim());
        } else if (/^\S[^:]*: \S/u.test(line)) {
            headed = true;
        } else {
            wrong.push(line);
        }
    }
    return { files, wrong };
}

// invariant: a file of tests no job of a pull request or of `main` runs whole is red, unless `unplayed.txt` names it
// under who runs it and why; and a line of that list is red once a job runs its file, or once the file is gone.
export function unplayed(tree: Played): readonly string[] {
    const found = silent(tree);
    const { files, wrong } = listedIn(tree.files.read(unplayedFile) ?? '');
    return [
        ...[...found]
            .filter(([file]) => !files.includes(file))
            .map(
                ([file, lacks]) =>
                    `${file}: ${lacks}: give it one, or name it in ${unplayedFile} under who runs it and why no job does`,
            ),
        ...files
            .filter((file, index) => !found.has(file) || files.indexOf(file) !== index)
            .map(
                (file) =>
                    `${unplayedFile} names ${file}, which a job runs, which is gone or which is named twice: remove the line`,
            ),
        ...wrong.map(
            (line) =>
                `${unplayedFile} holds a line that says neither who runs a file and why, nor a file: ${line}`,
        ),
    ];
}
