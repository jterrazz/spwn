import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { spoken } from '../../../packages/core/engine/specs/extensiontest/__setup__/spoken.ts';
import { inC, saidInC } from '../../../packages/core/machine/plugin/internal/domain/spoken.ts';

const guest = join(import.meta.dir, '../../../apps/engine/specs/whole/fleet/__fixtures__/guest.ts');
const question = ['apt-cache', 'show', '--no-all-versions', 'tool'] as const;

const homes: string[] = [];

afterEach(() => {
    for (const home of homes.splice(0)) {
        rmSync(home, { force: true, recursive: true });
    }
});

// value: what the emulated guest of the fleet's proofs answers of a run, as it is made.
function answered(words: readonly string[]): readonly [number, string] {
    const home = mkdtempSync(join(tmpdir(), 'english-'));
    homes.push(home);
    const state = join(home, 'guest.json');
    writeFileSync(state, JSON.stringify({ held: [], ran: [], refused: [], system: 'linux' }));
    const ran = Bun.spawnSync([process.execPath, guest, state, ...words]);
    return [ran.exitCode ?? -1, ran.stdout.toString()];
}

describe('english', () => {
    // invariant: a manager is asked for English in one form for a read and one for an install, and every machine the
    // proofs emulate knows both: words the product alone changes would leave its proofs reading another machine.
    test.each([
        ['a read', inC],
        ['an install', saidInC],
    ] as const)(
        'the words that ask %s in English are known to each emulated machine',
        (_what, asks) => {
            // Given - the words the product puts before a question
            const words = asks(question);

            // Then - the machines read past them, and answer the question as it is asked bare
            expect(spoken(words)).toStrictEqual({ argv: [...question], english: true });
            const [exit, output] = answered(words);
            const bare = answered(question);
            expect([exit, output]).toStrictEqual([...bare]);
            expect(output).toContain('Package: tool');
        },
    );
});
