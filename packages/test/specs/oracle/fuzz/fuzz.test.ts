import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { packageData } from '../../../case/own.ts';
import { Computer } from '../../../double/src/machine.ts';
import { messageOf } from '../../../double/src/refused.ts';
import { settled } from '../../../double/src/settle.ts';
import { grounds, macOS, ubuntu } from '../../../double/src/systems.ts';

// value: what the Go driver of the fuzz wrote, frozen when the Go was deleted (tag `legacy-go`, at
// `__legacy__/go/specs/port/kit-fuzz/driver`, run `-seed 1 -n 2000` on the systems' data of the same commit): 2,000
// seeded sequences, hostile words among their words, and the Go kit's answers to each step, gzipped.
const frozen = join(import.meta.dir, '__fixtures__/sequences.jsonl.gz');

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

function asked(machine: Computer, step: Step): Pick<Step, 'error' | 'exit' | 'stderr' | 'stdout'> {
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

// value: the steps whose answer the TypeScript system gives otherwise than the Go kit on purpose, each named
// here (plan amendment 42): what a Mac answers is what a real
// Mac answered, and the Go kit's double is not. A real `df` of Ubuntu makes the column of what is used as wide as its
// number, which `linux.guest.test.ts` holds the model to, where the Go kit's was nine wide whatever the number.

const goHead = 'Filesystem     1024-blocks      Used Available Capacity Mounted on\n';

const divergent: readonly {
    readonly applies: (system: string, step: Pick<Step, 'argv' | 'error' | 'stdout'>) => boolean;
    readonly row: string;
}[] = [
    {
        applies: (system, step) =>
            system === 'macos' && step.argv?.[0] === 'df' && step.stdout.startsWith(goHead),
        row: 'df on a Mac',
    },
    {
        applies: (system, step) =>
            system === 'ubuntu-24.04' && step.argv?.[0] === 'df' && step.stdout.startsWith(goHead),
        row: 'the columns of df on Ubuntu',
    },
    {
        applies: (system, step) =>
            system === 'macos' &&
            step.argv?.[0] === 'launchctl' &&
            step.argv[1] === 'bootout' &&
            step.error !== '',
        row: 'launchctl bootout on a Mac',
    },
    {
        applies: (system, step) =>
            system === 'ubuntu-24.04' &&
            step.argv?.[0] === 'ss' &&
            step.stdout.startsWith('LISTEN '),
        row: 'the columns of ss on Ubuntu',
    },
];

function excusedBy(
    system: string,
    step: Pick<Step, 'argv' | 'error' | 'stdout'>,
): string | undefined {
    return divergent.find((each) => each.applies(system, step))?.row;
}

// invariant: every sequence the Go kit answered is asked again of the TypeScript system, from the same system and
// ground, held to no attestation as the Go kit is; each step's exit, streams and refusal, and what the machine reads
// at the end, are the Go's, byte for byte, but for the steps `divergences` names, which are counted by row.
// A difference is said with its seed and its step.

function replay(text: string): {
    readonly differences: string[];
    readonly divergences: Record<string, number>;
    readonly sequences: number;
} {
    const all = grounds(packageData());
    const differences: string[] = [];
    const divergences: Record<string, number> = {};
    const read = text
        .split('\n')
        .filter((each) => each !== '')
        .map(parsed);
    for (const said of read) {
        const system = said.system === 'macos' ? macOS() : ubuntu();
        const machine = new Computer(system, system.laid(all[said.ground] ?? {}), false);
        for (const [at, step] of said.steps.entries()) {
            const got = JSON.stringify(asked(machine, step));
            const want = JSON.stringify({
                error: step.error,
                exit: step.exit,
                stderr: step.stderr,
                stdout: step.stdout,
            });
            const row = excusedBy(said.system, step);
            if (got !== want && row !== undefined) {
                divergences[row] = (divergences[row] ?? 0) + 1;
            } else if (got !== want) {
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
    return { differences, divergences, sequences: read.length };
}

describe('fuzz', () => {
    afterEach(settled);

    test('only a df the Go kit printed in its own head, a bootout it left refused, and a listing of ss, are excused', () => {
        // Given - a Mac df the Go kit printed otherwise, one it printed in its head, a bootout it answered, and a listing
        const gnu = {
            argv: ['df', '-Pk', '/'],
            error: '',
            stdout: `${goHead}/dev/root 1 1 1 1% /\n`,
        };
        const other = { argv: ['df', '-Pk', '/'], error: '', stdout: 'Filesystem Size\n' };
        const answered = { argv: ['launchctl', 'bootout', 'gui/501/x'], error: '', stdout: '' };
        const refused = { ...answered, error: 'refused' };
        const listing = { argv: ['ss', '-Hltn'], error: '', stdout: 'LISTEN 0 4096 *:80 *:*\n' };

        // Then - only the head of the Go kit, the refused bootout, and the listing of Ubuntu, are rows
        expect([
            excusedBy('macos', gnu),
            excusedBy('macos', other),
            excusedBy('ubuntu-24.04', gnu),
            excusedBy('ubuntu-24.04', other),
            excusedBy('macos', answered),
            excusedBy('macos', refused),
            excusedBy('macos', listing),
            excusedBy('ubuntu-24.04', listing),
        ]).toStrictEqual([
            'df on a Mac',
            undefined,
            'the columns of df on Ubuntu',
            undefined,
            undefined,
            'launchctl bootout on a Mac',
            undefined,
            'the columns of ss on Ubuntu',
        ]);
    });

    test('the TypeScript system answers 2,000 seeded sequences exactly as the Go kit does', () => {
        // Given - the Go driver's sequences from seed 1, hostile words among their words, and the Go kit's answers
        const zipped = readFileSync(frozen);
        const replayed = replay(new TextDecoder().decode(Bun.gunzipSync(zipped)));

        // Then - the TypeScript system says the same, step by step, and differs by the named divergences alone
        expect(replayed.differences.slice(0, 10)).toStrictEqual([]);
        expect(replayed.divergences).toStrictEqual({
            'df on a Mac': 55,
            'the columns of df on Ubuntu': 22,
            'the columns of ss on Ubuntu': 7,
        });
        expect(replayed.sequences).toBe(2000);
    }, 300_000);
});
