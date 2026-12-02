import { posix } from 'node:path';

import { cases, fixture, programOf, read } from './case.ts';
import type { Case, Run, Tree } from './case.ts';
import { Computer } from './machine.ts';
import { quote, name as scenarioName } from './program.ts';
import type { Double } from './program.ts';
import { messageOf, RefusedError } from './refused.ts';
import { all, doubles } from './systems.ts';
import type { System } from './systems.ts';

const home = 'HOME=$WORKDIR';

// value: a machine held to no attestation, which only the checks of the cases boot, since what is attested is read
// from them.

function bootUnheld(system: System, ground: Readonly<Record<string, string>>): Computer {
    return new Computer(system, system.laid(ground), false);
}

function envOf(program: string, systems: readonly System[]): string[] {
    const double = systems
        .flatMap((system) => system.doubles())
        .find((found) => found.program === program);
    return [home, ...(double?.env ?? [])];
}

// value: what the checks of the cases found, the scenarios their runs answered by, and those scenarios case by case and
// system by system, which is what a real run's row attests.

export interface Verified {
    readonly byCase: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;
    readonly findings: string[];
    readonly ran: string[];
}

// value: the word a stream of a case says the home by, which an emulated system reads as the home of its user.

export const workdir = '$WORKDIR';

// value: what a placeholder of a case stands for, one value on one line and never nothing: a moment in UTC, a whole
// number (`integer`, and `bytes`, a count of bytes), a device of `/dev/` and a share from 0 to 100 and `%`.

const shapes: Readonly<Record<string, { aligned: 'left' | 'none' | 'right'; source: string }>> = {
    bytes: { aligned: 'right', source: String.raw`\d+` },
    device: { aligned: 'left', source: String.raw`/dev/[A-Za-z0-9]+` },
    decimal: { aligned: 'right', source: String.raw`\d+\.\d+` },
    integer: { aligned: 'right', source: String.raw`\d+` },
    iso8601: { aligned: 'none', source: String.raw`\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z` },
    percent: { aligned: 'right', source: String.raw`(?:100|[1-9]?\d)%` },
};

function fieldOf(name: string, width: string): undefined | { check: RegExp; take: string } {
    const shape = shapes[name];
    if (shape === undefined) {
        return undefined;
    }
    const pad = shape.aligned === 'right' ? ' *' : '';
    const tail = shape.aligned === 'left' ? ' *' : '';
    return {
        check: new RegExp(`^${pad}${shape.source}${tail}$`, 'u'),
        take: width === '' ? `(${shape.source})` : `(.{${width.replace('-', ',')}})`,
    };
}

const placeholder = /\{\{(?<name>[a-z0-9]+)(?::(?<width>\d+(?:-\d+)?))?\}\}/gu;

function escaped(text: string): string {
    return text.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);
}

interface Pattern {
    readonly checks: readonly RegExp[];
    readonly expression: RegExp;
}

// invariant: a stream is what the case says, byte for byte, but where it says a placeholder: `{{iso8601}}`, one moment
// in UTC; `{{integer}}`, `{{bytes}}`, `{{device}}` or `{{percent}}`, one value of that shape on its line. A placeholder
// written `{{name:N}}` holds exactly N characters, or `{{name:N-M}}` from N to M, its column's padding included: spaces
// before a number, after a device; the toolchain's own lint refuses a widthless `{{name}}` it does not know. Nothing outside a placeholder is free, and no placeholder matches nothing or a line break.

function patternOf(said: string): Pattern {
    let source = '';
    let at = 0;
    const checks: RegExp[] = [];
    for (const found of said.matchAll(placeholder)) {
        const field = fieldOf(found.groups?.name ?? '', found.groups?.width ?? '');
        if (field === undefined) {
            continue;
        }
        source += `${escaped(said.slice(at, found.index))}${field.take}`;
        checks.push(field.check);
        at = found.index + found[0].length;
    }
    return {
        checks,
        expression: new RegExp(`^${source}${escaped(said.slice(at))}$`, 'u'),
    };
}

export function same(said: string, printed: string): boolean {
    const pattern = patternOf(said);
    const matched = pattern.expression.exec(printed);
    return (
        matched !== null && pattern.checks.every((check, at) => check.test(matched[at + 1] ?? ''))
    );
}

function differences(where: string, run: Run, answer: Run, system: System): string[] {
    const homed = (said: string): string => said.replaceAll(workdir, system.ground.home);
    return [
        answer.exit === run.exit ? '' : `${where}: exits ${answer.exit}, the case says ${run.exit}`,
        same(homed(run.stdout), answer.stdout)
            ? ''
            : `${where}: prints ${quote(answer.stdout)} on stdout, the case says ${quote(run.stdout)}`,
        same(homed(run.stderr), answer.stderr)
            ? ''
            : `${where}: prints ${quote(answer.stderr)} on stderr, the case says ${quote(run.stderr)}`,
    ].filter((finding) => finding !== '');
}

// value: the word of `serve:` whose variables are states a case starts from, each named by the state and valued in
// JSON: the grammar of a case is the shared test framework's, closed, and `serve:` is where a case lays a state.

const givenWord = 'given';

// invariant: a state a case gives is one the machine holds, its value JSON that a write of the state takes.

function given(machine: Computer, system: System, states: Readonly<Record<string, string>>): void {
    for (const [name, written] of Object.entries(states)) {
        const state = system.states.find((each) => each.name === name);
        if (state === undefined) {
            throw new RefusedError(`given ${name}: no state of the machine is named so`);
        }
        let value: unknown;
        try {
            value = JSON.parse(written);
        } catch {
            throw new RefusedError(`given ${name}: its value is no JSON`);
        }
        try {
            machine.state.write(state, value);
        } catch (error) {
            throw new RefusedError(`given ${name}: ${messageOf(error)}`);
        }
    }
}

function started(machine: Computer, system: System, path: string, c: Case): string | undefined {
    const program = programOf(path);
    const where = `${path} on ${system.name}`;
    try {
        for (const entry of c.serve) {
            const words = Object.entries(entry);
            if (words.length !== 1) {
                return `${where}: serve: an entry is one word and its variables`;
            }
            for (const [word, env] of words) {
                if (word === givenWord) {
                    given(machine, system, env);
                } else {
                    machine.serve(program, word, env);
                }
            }
        }
    } catch (error) {
        return `${where}: ${messageOf(error)}`;
    }
    return undefined;
}

function runsOf(machine: Computer, system: System, path: string, c: Case): string[] {
    const program = programOf(path);
    const refused = started(machine, system, path, c);
    if (refused !== undefined) {
        return [refused];
    }
    const findings: string[] = [];
    for (const [at, run] of c.runs.entries()) {
        const where = `${path} on ${system.name}, run ${at + 1} \`${run.command}\``;
        try {
            const argv = [program, ...run.command.split(/\s+/u).filter((word) => word !== '')];
            findings.push(
                ...differences(where, run, { ...run, ...machine.run(argv, run.stdin) }, system),
            );
        } catch (error) {
            findings.push(`${where}: ${messageOf(error)}`);
            break;
        }
    }
    return findings;
}

function refusal(
    tree: Tree,
    path: string,
    c: Case,
    runnable: readonly System[],
): string | undefined {
    const program = programOf(path);
    const env = envOf(program, runnable);
    if (runnable.length === 0) {
        return `${path}: runs ${program}, which no system has: a case runs on a system that has its program and its kernel`;
    }
    if (c.env.join('\n') !== env.join('\n')) {
        return `${path}: env [${c.env.join(' ')}]: a case runs with its working directory as the home, \`env: [${env.join(', ')}]\`, and nothing else`;
    }
    try {
        fixture(tree, posix.dirname(path), c.fixture);
    } catch (error) {
        return `${path}: ${messageOf(error)}`;
    }
    return undefined;
}

function checked(
    tree: Tree,
    path: string,
    c: Case,
    systems: readonly System[],
): { findings: string[]; ran: Record<string, string[]> } {
    const runnable = systems.filter((system) => system.runs(programOf(path), c.kernel));
    const refused = refusal(tree, path, c, runnable);
    if (refused !== undefined) {
        return { findings: [refused], ran: {} };
    }
    const ground = fixture(tree, posix.dirname(path), c.fixture);
    const findings: string[] = [];
    const ran: Record<string, string[]> = {};
    for (const system of runnable) {
        const machine = bootUnheld(system, ground);
        findings.push(...runsOf(machine, system, path, c));
        ran[system.name] = [...machine.ran];
    }
    return { findings, ran };
}

// invariant: a case runs on every system that has its program, from a fresh machine with its fixture laid as the
// home; each run is the program and the words of its command, and what it answers is the case's, exact.

export function verify(tree: Tree, systems: readonly System[] = all(), pattern = cases): Verified {
    let found: Record<string, Case>;
    try {
        found = read(tree, pattern);
    } catch (error) {
        return { byCase: {}, findings: [messageOf(error)], ran: [] };
    }
    const results = Object.entries(found)
        .toSorted(([a], [b]) => (a < b ? -1 : 1))
        .map(([path, c]) => [path, checked(tree, path, c, systems)] as const);
    return {
        byCase: Object.fromEntries(results.map(([path, result]) => [path, result.ran])),
        findings: results.flatMap(([, result]) => result.findings).toSorted(),
        ran: [
            ...new Set(results.flatMap(([, result]) => Object.values(result.ran).flat())),
        ].toSorted(),
    };
}

export function unexercised(
    ran: readonly string[],
    programs: readonly Double[] = doubles(),
): string[] {
    return programs
        .flatMap((found) =>
            found.scenarios.map((scenario) => scenarioName(scenario, found.program)),
        )
        .filter((scenario) => !ran.includes(scenario))
        .map((scenario) => `a scenario nobody proved: \`${scenario}\`: add a case that runs it`)
        .toSorted();
}

const doubleFiles = /^programs\/(?<own>[^/]+)\/[^/]+\.ts$/u;
const reaching = /^programs\/(?<other>[^/]+)/u;
const importing = /(?:^|\n)\s*(?:import|export)\b[^'"]*['"](?<path>\.[^'"]+)['"]/gu;

// invariant: a double imports no other double: two programs meet in the state alone.

export function apart(tree: Tree): string[] {
    return tree.files
        .flatMap((path) => {
            const own = doubleFiles.exec(path)?.groups?.own;
            if (own === undefined) {
                return [];
            }
            const folder = posix.dirname(path);
            return [...(tree.read(path) ?? '').matchAll(importing)]
                .map((found) => posix.join(folder, found.groups?.path ?? ''))
                .map((reached) => reaching.exec(reached)?.groups?.other)
                .filter((other) => other !== undefined && other !== own)
                .map(
                    (other) =>
                        `${path}: imports packages/test/systems/programs/${other ?? ''}: a double imports no other double; two programs meet in the state`,
                );
        })
        .toSorted();
}
