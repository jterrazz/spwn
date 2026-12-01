import { readdirSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';

import { name, quote } from './program.ts';
import { all, models, Refused } from './systems.ts';
import type { Machine, System } from './systems.ts';

// value: a tree of files read by their path from its root, as the folder of the fake systems or a fixture of it.
export interface Tree {
    readonly files: readonly string[];
    read(name: string): string | undefined;
}

// value: the files of a folder on the disk, every one under it by its path from it.
export function dirTree(root: string): Tree {
    const files: string[] = [];
    const walk = (folder: string, prefix: string): void => {
        for (const entry of readdirSync(folder, { withFileTypes: true })) {
            if (entry.isDirectory()) {
                walk(join(folder, entry.name), `${prefix}${entry.name}/`);
            } else {
                files.push(`${prefix}${entry.name}`);
            }
        }
    };
    walk(root, '');
    return {
        files: files.toSorted(),
        read: (name) => (files.includes(name) ? readFileSync(join(root, name), 'utf8') : undefined),
    };
}

// value: a tree held in memory, each file by its path.
export function mapTree(files: Readonly<Record<string, string>>): Tree {
    return { files: Object.keys(files).toSorted(), read: (name) => files[name] };
}

// value: whether a path matches a pattern whose `*` stands for any part of one folder's name.
export function matches(path: string, pattern: string): boolean {
    const parts = path.split('/');
    const wanted = pattern.split('/');
    return (
        parts.length === wanted.length &&
        wanted.every((part, at) =>
            new RegExp(
                `^${part.replaceAll('.', String.raw`\.`).replaceAll('*', '[^/]*')}$`,
                'u',
            ).test(parts[at] ?? ''),
        )
    );
}

// value: where the cases of a program are, from the folder of the fake systems: the folder a case is in names the one
// program its runs call, which is what the case needs of a system.
export const cases = 'programs/*/cases/*.spec.yaml';

// value: what every case's environment opens with: its working directory is the home of the user, so `--global`
// reads and writes the ground the case laid, on the fake and in a guest alike.
const home = 'HOME=$WORKDIR';

// value: one run of a case: the words after the program, what it is handed on its input, its exit and its streams.
export interface Run {
    readonly command: string;
    readonly exit: number;
    readonly stderr: string;
    readonly stdin: string;
    readonly stdout: string;
}

// value: one behaviour of one program, as a spec document of the shared test framework: the ground it lays as the
// home, and its runs, each the words after the program, with its exit and its streams byte for byte. The real run
// writes what a run says; a model is held to it. The reader takes a subset of the grammar, and reads one thing more
// from the name: the kernel a case needs, for a behaviour only a system of that kernel has, as
// `data-on-darwin.spec.yaml` says, none for every system.
export interface Case {
    readonly description: string;
    readonly env: readonly string[];
    readonly fixture: string;
    readonly kernel: string;
    readonly runs: readonly Run[];
    readonly serve: readonly Readonly<Record<string, Readonly<Record<string, string>>>>[];
}

const caseFields = ['description', 'fixture', 'env', 'serve', 'runs'];
const runFields = ['command', 'stdin', 'exit', 'stdout', 'stderr'];

function record(value: unknown, where: string): Record<string, unknown> {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        throw new Refused(`${where}: not a mapping`);
    }
    return value as Record<string, unknown>;
}

function known(value: Record<string, unknown>, fields: readonly string[], where: string): void {
    for (const key of Object.keys(value)) {
        if (!fields.includes(key)) {
            throw new Refused(`${where}: field ${key} not found in the grammar of a case`);
        }
    }
}

function text(value: unknown): string {
    return value === undefined || value === null ? '' : String(value);
}

function runOf(value: unknown, where: string): Run {
    const run = record(value, where);
    known(run, runFields, where);
    return {
        command: text(run.command),
        exit: Number(run.exit ?? 0),
        stderr: text(run.stderr),
        stdin: text(run.stdin),
        stdout: text(run.stdout),
    };
}

function served(value: unknown, where: string): Record<string, Record<string, string>> {
    const entry = record(value, where);
    return Object.fromEntries(
        Object.entries(entry).map(([word, env]) => [
            word,
            Object.fromEntries(
                Object.entries(record(env ?? {}, where)).map(([key, said]) => [key, text(said)]),
            ),
        ]),
    );
}

// value: one case, read from its bytes as the framework's reader reads it: a field the grammar does not hold is an
// error.
function parsed(name: string, raw: string): Case {
    const document = record(Bun.YAML.parse(raw), name);
    known(document, caseFields, name);
    const kernel = all().find((system) =>
        posix
            .basename(name)
            .endsWith(`-on-${system.ground.hardware.kernel.toLowerCase()}.spec.yaml`),
    );
    return {
        description: text(document.description),
        env: ((document.env ?? []) as unknown[]).map(text),
        fixture: text(document.fixture),
        kernel: kernel?.ground.hardware.kernel ?? '',
        runs: ((document.runs ?? []) as unknown[]).map((run) => runOf(run, name)),
        serve: ((document.serve ?? []) as unknown[]).map((entry) => served(entry, name)),
    };
}

// value: every case of every program, by its path from the folder of the fake systems.
export function read(tree: Tree): Record<string, Case> {
    const found: Record<string, Case> = {};
    for (const name of tree.files.filter((file) => matches(file, cases))) {
        found[name] = parsed(name, tree.read(name) ?? '');
    }
    return found;
}

// value: the environment a case of the program runs in: the home, then what its model sets beside it.
function envOf(program: string): string[] {
    return [
        home,
        ...models().flatMap((found) => (found.program === program ? (found.env ?? []) : [])),
    ];
}

// value: the program a case calls, named by the folder it is in.
export function programOf(name: string): string {
    return posix.basename(posix.dirname(posix.dirname(name)));
}

// value: what the checks of the cases found, the claims their runs answered by, and those claims case by case and
// system by system, which is what a real run's row attests.
export interface Verified {
    readonly byCase: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;
    readonly findings: string[];
    readonly ran: string[];
}

// invariant: a case runs on every system that has its program, from a fresh machine with its fixture laid as the
// home; each run is the program and the words of its command split on spaces, and what it answers is the case's,
// exact. A case no system can run is refused, and so is one that does not run in its home.
export function verify(tree: Tree): Verified {
    let found: Record<string, Case>;
    try {
        found = read(tree);
    } catch (error) {
        return {
            byCase: {},
            findings: [error instanceof Error ? error.message : String(error)],
            ran: [],
        };
    }
    const findings: string[] = [];
    const ran: string[] = [];
    const byCase: Record<string, Record<string, string[]>> = {};
    for (const name of Object.keys(found).toSorted()) {
        const checked = checkCase(tree, name, found[name] as Case);
        findings.push(...checked.findings);
        byCase[name] = checked.ran;
        ran.push(...Object.values(checked.ran).flat());
    }
    return { byCase, findings: findings.toSorted(), ran: [...new Set(ran)].toSorted() };
}

function checkCase(
    tree: Tree,
    name: string,
    c: Case,
): { findings: string[]; ran: Record<string, string[]> } {
    const program = programOf(name);
    const runnable = all().filter((system) => system.runs(program, c.kernel));
    if (runnable.length === 0) {
        return {
            findings: [
                `${name}: runs ${program}, which no system has: a case runs on a system that has its program and its kernel`,
            ],
            ran: {},
        };
    }
    const env = envOf(program);
    if (c.env.length !== env.length || c.env.some((said, at) => said !== env[at])) {
        return {
            findings: [
                `${name}: env [${c.env.join(' ')}]: a case runs with its working directory as the home, \`env: [${env.join(', ')}]\`, and nothing else`,
            ],
            ran: {},
        };
    }
    let ground: Record<string, string>;
    try {
        ground = fixture(tree, posix.dirname(name), c.fixture);
    } catch (error) {
        return {
            findings: [`${name}: ${error instanceof Error ? error.message : String(error)}`],
            ran: {},
        };
    }
    const findings: string[] = [];
    const ran: Record<string, string[]> = {};
    for (const system of runnable) {
        const machine = system.bootUnheld(ground);
        findings.push(...runsOf(machine, name, program, c));
        ran[system.name] = [...machine.ran];
    }
    return { findings, ran };
}

function runsOf(machine: Machine, name: string, program: string, c: Case): string[] {
    const { system } = machine;
    try {
        for (const entry of c.serve) {
            const words = Object.entries(entry);
            if (words.length !== 1) {
                return [
                    `${name} on ${system.name}: serve: an entry is one word and its variables, \`- <word>: { KEY: value }\``,
                ];
            }
            for (const [word, env] of words) {
                machine.serve(program, word, env);
            }
        }
    } catch (error) {
        return [
            `${name} on ${system.name}: ${error instanceof Error ? error.message : String(error)}`,
        ];
    }
    const findings: string[] = [];
    for (const [at, run] of c.runs.entries()) {
        const where = `${name} on ${system.name}, run ${at + 1} \`${run.command}\``;
        let answer: ReturnType<Machine['run']>;
        try {
            answer = machine.run(
                [program, ...run.command.split(/\s+/u).filter((word) => word !== '')],
                run.stdin,
            );
        } catch (error) {
            findings.push(`${where}: ${error instanceof Error ? error.message : String(error)}`);
            break;
        }
        findings.push(...differences(where, run, answer, system));
    }
    return findings;
}

function differences(
    where: string,
    run: Run,
    answer: { exit: number; stderr: string; stdout: string },
    system: System,
): string[] {
    const found: string[] = [];
    if (answer.exit !== run.exit) {
        found.push(`${where}: exits ${answer.exit}, the case says ${run.exit}`);
    }
    if (!same(homed(run.stdout, system), answer.stdout)) {
        found.push(
            `${where}: prints ${quote(answer.stdout)} on stdout, the case says ${quote(run.stdout)}`,
        );
    }
    if (!same(homed(run.stderr, system), answer.stderr)) {
        found.push(
            `${where}: prints ${quote(answer.stderr)} on stderr, the case says ${quote(run.stderr)}`,
        );
    }
    return found;
}

// value: the word a stream of a case says the home by, as its environment does: the folder the run made its home,
// which the guest writes back as this word and a fake system reads as the home of its user.
export const workdir = '$WORKDIR';

function homed(text: string, system: System): string {
    return text.replaceAll(workdir, system.ground.home);
}

// value: the one token of the shared framework a case of a fake system may hold: a moment, as the program prints the
// time it read from the disk.
const moment = '{{iso8601}}';

const momentWritten = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z/u;

// invariant: a stream is what the case says, byte for byte, but where the case says `{{iso8601}}`, which stands for
// one moment written in UTC to the second.
export function same(said: string, printed: string): boolean {
    const [first = '', ...rest] = said.split(moment);
    if (!printed.startsWith(first)) {
        return false;
    }
    let left = printed.slice(first.length);
    for (const part of rest) {
        const at = momentWritten.exec(left);
        if (at === null || !left.slice(at[0].length).startsWith(part)) {
            return false;
        }
        left = left.slice(at[0].length + part.length);
    }
    return left === '';
}

// value: the files of a fixture, a folder named with its trailing `/` under the `__fixtures__/` beside the case, by
// their path inside it; none for a case that lays nothing.
function fixture(tree: Tree, dir: string, named: string): Record<string, string> {
    if (named === '') {
        return {};
    }
    if (!named.startsWith('./__fixtures__/') || !named.endsWith('/')) {
        throw new Refused(
            `fixture ${quote(named)}: a ground is a folder under the \`__fixtures__/\` beside the case, written \`./__fixtures__/<name>/\``,
        );
    }
    const root = posix.join(dir, named.slice(0, -1));
    const files: Record<string, string> = {};
    for (const file of tree.files.filter((path) => path.startsWith(`${root}/`))) {
        files[file.slice(root.length + 1)] = tree.read(file) ?? '';
    }
    return files;
}

// value: the claims of the models that no case ran, each in the words a person reads.
export function unexercised(ran: readonly string[]): string[] {
    return models()
        .flatMap((found) => found.claims.map((claim) => name(claim, found.program)))
        .filter((claim) => !ran.includes(claim))
        .map((claim) => `a claim nobody proved: \`${claim}\`: add a case that runs it`)
        .toSorted();
}

// value: where the models are, from the folder of the fake systems.
const modelFiles = '__setup__/programs/*/*.ts';

// invariant: a model imports no other model: two programs meet in the state alone.
export function apart(tree: Tree): string[] {
    const findings: string[] = [];
    for (const file of tree.files.filter((path) => matches(path, modelFiles))) {
        const own = posix.dirname(file);
        for (const imported of imports(tree.read(file) ?? '')) {
            const reached = posix.normalize(posix.join(own, imported));
            const other = /^__setup__\/programs\/([^/]+)/u.exec(reached)?.[1];
            if (other !== undefined && `__setup__/programs/${other}` !== own) {
                findings.push(
                    `${file}: imports specs/systems/programs/${other}: a model imports no other model; two programs meet in the state`,
                );
            }
        }
    }
    return findings.toSorted();
}

function imports(source: string): string[] {
    return [...source.matchAll(/(?:^|\n)\s*(?:import|export)\b[^'"]*['"]([^'"]+)['"]/gu)]
        .map((found) => found[1] ?? '')
        .filter((path) => path.startsWith('.'));
}
