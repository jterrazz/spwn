import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Fake } from '../../../src/machine.ts';
import { messageOf } from '../../../src/refused.ts';
import { settled } from '../../../src/settle.ts';
import { grounds, macOS, ubuntu } from '../../../src/systems.ts';
import { packageData } from '../../__setup__/data.ts';

// value: the Go driver of the fuzz, in the port's folder of the oracle under `__legacy__/go`, which writes seeded
// sequences and the Go kit's answers; the kit it embeds is the root's, copied there by `make oracle-shared`.

const root = join(import.meta.dir, '..', '..', '..', '..');
const driver = join(root, '__legacy__', 'go', 'specs', 'port', 'kit-fuzz', 'driver');

interface Step {
    readonly argv?: string[];
    readonly env?: Record<string, string>;
    readonly error: string;
    readonly exit: number;
    readonly serve?: string[];
    readonly stderr: string;
    readonly stdin?: string;
    readonly stdout: string;
}

interface Sequence {
    readonly ground: string;
    readonly observe: null | Record<string, null | string[]>;
    readonly seed: number;
    readonly steps: Step[];
    readonly system: string;
}

function asked(machine: Fake, step: Step): Pick<Step, 'error' | 'exit' | 'stderr' | 'stdout'> {
    try {
        if (step.serve !== undefined) {
            machine.serve(step.serve[0] ?? '', step.serve[1] ?? '', step.env ?? {});
            return { error: '', exit: 0, stderr: '', stdout: '' };
        }
        const answer = machine.run(step.argv ?? [], step.stdin ?? '');
        return { error: '', exit: answer.exit, stderr: answer.stderr, stdout: answer.stdout };
    } catch (error) {
        return { error: messageOf(error), exit: 0, stderr: '', stdout: '' };
    }
}

function sorted(seen: null | Readonly<Record<string, null | readonly string[]>>): string {
    return JSON.stringify(
        Object.entries(seen ?? {})
            .map(([key, lines]) => [key, lines ?? []])
            .toSorted(([a], [b]) => (String(a) < String(b) ? -1 : 1)),
    );
}

function written(value: unknown): value is Sequence {
    return (
        typeof value === 'object' &&
        value !== null &&
        'steps' in value &&
        'system' in value &&
        'seed' in value
    );
}

function parsed(line: string): Sequence {
    const read: unknown = JSON.parse(line);
    return written(read) ? read : { ground: '', observe: null, seed: -1, steps: [], system: '' };
}

// invariant: every sequence the Go kit answered is asked again of the TypeScript kit, from the same system and
// ground, held to no attestation as the Go kit is; each step's exit, streams and refusal, and what the machine reads
// at the end, are the Go's, byte for byte. A difference is said with its seed and its step.

function replay(file: string): { readonly differences: string[]; readonly sequences: number } {
    const all = grounds(packageData());
    const differences: string[] = [];
    const read = readFileSync(file, 'utf8')
        .split('\n')
        .filter((each) => each !== '')
        .map(parsed);
    for (const said of read) {
        const system = said.system === 'macos' ? macOS() : ubuntu();
        const machine = new Fake(system, system.laid(all[said.ground] ?? {}), false);
        for (const [at, step] of said.steps.entries()) {
            const got = JSON.stringify(asked(machine, step));
            const want = JSON.stringify({
                error: step.error,
                exit: step.exit,
                stderr: step.stderr,
                stdout: step.stdout,
            });
            if (got !== want) {
                differences.push(
                    `seed ${said.seed} step ${at + 1} ${JSON.stringify(step.argv ?? step.serve)}: Go ${want}, TypeScript ${got}`,
                );
            }
        }
        if (sorted(machine.observe()) !== sorted(said.observe)) {
            differences.push(
                `seed ${said.seed} observe: Go ${sorted(said.observe)}, TypeScript ${sorted(machine.observe())}`,
            );
        }
    }
    return { differences, sequences: read.length };
}

// value: where `make kit-fuzz-long` leaves the sequences of a long run, replayed by the second test; none outside it.

const long = join(root, '.artifacts', 'kit-fuzz');

describe('fuzz', () => {
    afterEach(settled);

    test('the TypeScript kit answers every sequence a long run left, exactly as the Go kit did', () => {
        // Given - the sequences make kit-fuzz-long wrote, none in the default run
        const files = existsSync(long)
            ? readdirSync(long).filter((name) => name.endsWith('.jsonl'))
            : [];
        const replayed = files.map((name) => replay(join(long, name)));
        const differences = replayed.flatMap((each) => each.differences);
        const sequences = replayed.reduce((sum, each) => sum + each.sequences, 0);

        // Then - a long run replayed at least one file of at least one sequence, and the TypeScript kit says the same, step by step
        expect(existsSync(long) ? [files.length > 0, sequences > 0] : [true, true]).toStrictEqual([
            true,
            true,
        ]);
        expect(differences.slice(0, 10)).toStrictEqual([]);
    }, 3_600_000);

    test('the TypeScript kit answers 2,000 seeded sequences exactly as the Go kit does', () => {
        // Given - the Go driver's sequences from seed 1, hostile words among their words, and the Go kit's answers
        const folder = mkdtempSync(join(tmpdir(), 'kit-fuzz-'));
        const out = join(folder, 'sequences.jsonl');
        const shared = Bun.spawnSync(['make', '-s', 'oracle-shared'], { cwd: root });
        const driven = Bun.spawnSync(
            [
                'env',
                'GOWORK=off',
                'go',
                'run',
                '-mod=mod',
                '.',
                '-seed',
                '1',
                '-n',
                '2000',
                '-kit',
                join(root, packageData().path),
                '-out',
                out,
            ],
            { cwd: driver },
        );
        const differences =
            shared.exitCode === 0 && driven.exitCode === 0
                ? replay(out).differences
                : [shared.stderr.toString() + driven.stderr.toString()];
        rmSync(folder, { force: true, recursive: true });

        // Then - the TypeScript kit says the same, step by step
        expect(differences.slice(0, 10)).toStrictEqual([]);
    }, 300_000);
});
