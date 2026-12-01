import { describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';

import { attestation } from './__setup__/attested.ts';
import { dirTree, mapTree } from './__setup__/case.ts';
import { macOS, ubuntu } from './__setup__/systems.ts';

const kit = dirTree(import.meta.dir);

function refusal(act: () => unknown): string {
    try {
        act();
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
    return 'answered';
}

const answers =
    'description: true answers\nenv:\n    - HOME=$WORKDIR\nruns:\n    - command: ""\n      exit: 0\n';

function row(file: string, bytes: string): string {
    const hash = createHash('sha256').update(bytes).digest('hex');
    return `- case: ${file}\n  hash: sha256:${hash}\n  host: bench\n  runner: 0000000\n  at: '2026-12-01T00:00:00Z'\n`;
}

describe('a fake answers only what a real run attested or a line declares', () => {
    test('the attested files are read unchanged: each row its case, host, runner and moment', () => {
        const read = attestation(kit);
        expect(read.rows).toHaveLength(38);
        for (const found of read.rows) {
            expect(found.system).toBe('ubuntu-24.04');
            expect(found.host).not.toBe('');
            expect(found.runner).toMatch(/^[0-9a-f]{40}$/u);
            expect(found.at).toMatch(/^2026-12-01T/u);
        }
        expect(read.pending).toEqual(read.waiting);
    });

    test('an answer no real run attested is marked so and counted', () => {
        const linux = ubuntu().boot({});
        expect(linux.run(['true']).attested).toBe(true);
        expect(linux.unattested).toEqual([]);
        const mac = macOS().boot({});
        expect(mac.run(['true']).attested).toBe(false);
        expect(mac.unattested).toEqual(['true']);
    });

    test('every answer no real run attested is a line of unattested.txt, and an attested one is none', () => {
        const read = attestation(kit);
        expect(read.listed).toEqual(read.unattested);
    });

    test('an answer beyond its attested row, which no line declares, is refused', () => {
        const bare = macOS().attestedBy(attestation(mapTree({})));
        expect(refusal(() => bare.boot({}).run(['true']))).toBe(
            'nobody attested what `true` answers on macos, and no line of specs/systems/unattested.txt waits for it: attest it on macos, or list it there',
        );
    });

    test('a row whose case changed since its run attests it no more', () => {
        const file = 'programs/true/cases/answers.spec.yaml';
        const held = macOS().attestedBy(
            attestation(mapTree({ [file]: answers, 'attested/macos.yaml': row(file, answers) })),
        );
        expect(held.boot({}).run(['true']).attested).toBe(true);
        const stale = macOS().attestedBy(
            attestation(
                mapTree({ [file]: answers, 'attested/macos.yaml': row(file, `${answers}\n`) }),
            ),
        );
        expect(refusal(() => stale.boot({}).run(['true']))).toContain(
            'nobody attested what `true` answers on macos',
        );
    });

    test('a run refused inside a proof fails it, though the code that ran it caught the refusal', () => {
        const machine = ubuntu().boot({});
        try {
            machine.run(['frobnicate']);
        } catch {
            expect(machine.refused).toHaveLength(1);
        }
        expect(refusal(() => machine.settle())).toBe(
            'a fake system refused 1 run: nobody has proven what `frobnicate` answers on ubuntu-24.04: add a case',
        );
    });
});
