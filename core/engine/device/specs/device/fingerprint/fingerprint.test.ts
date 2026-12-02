import { readFileSync } from 'node:fs';

import type { Row } from '../../../contract/device.ts';
import { code, newMac, pair } from '../__setup__/mac.ts';

// value: a key made by `ssh-keygen -t ed25519` for the proofs alone, and the fingerprint `ssh-keygen -l` printed for it.
const vector =
    'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAICPvVbJFsgd9/YoR5xekLF66Etmz+QbEg9bW03ycfl2m phone';
const fingerprint = 'SHA256:8AmOA7BN4SjyldY1YXK+fmy7q9smp0DheCHqJOHnKOY';

// value: one line and what each reader answered of it on a marked guest, frozen so the proof outlives the Go: what the
// line is, the fingerprint the real `ssh-keygen -lf` printed (empty when it refused the line), and what the oracle
// answered, the fingerprint of the row it paired or the code it refused by. Made by
// `__legacy__/go/specs/port/device/driver` on tmp-bench4.
type Answered = {
    readonly line: string;
    readonly oracle: string;
    readonly ssh: string;
    readonly why: string;
};

const answered = JSON.parse(
    readFileSync(new URL('__fixtures__/oracle.json', import.meta.url), 'utf8'),
) as readonly Answered[];

// value: what the port answers of a line: the fingerprint of the row it pairs, or the code it refuses by.
async function ported(line: string): Promise<string> {
    const { error, out } = await pair(newMac(), 'phone', line, '');
    return error === undefined ? (out as Row).fingerprint : code(error);
}

describe('fingerprint', () => {
    test('testTheFingerprintIsTheOneSshPrintsForTheKey', async () => {
        // Given - a key made by ssh-keygen, and the fingerprint it printed

        // When - the key is paired
        const { error, out } = await pair(newMac(), 'phone', vector, '');

        // Then - the row holds the fingerprint ssh printed
        expect([error, (out as Row).fingerprint]).toStrictEqual([undefined, fingerprint]);
    });

    test('testTheFingerprintIsTheOneSshPrintsForTheKey: every line the oracle and ssh-keygen answered', async () => {
        // Given - the lines the real ssh-keygen made and read on a marked guest, and the hostile ones made from them

        // When - the port pairs each
        const ours = await Promise.all(
            answered.map(async (one) => [one.why, await ported(one.line)] as const),
        );

        // Then - it answers each as the oracle did, and a fingerprint both ssh and the oracle printed is the same
        expect(ours).toStrictEqual(answered.map((one) => [one.why, one.oracle]));
        expect(
            answered.filter(
                (one) =>
                    one.ssh !== '' && one.oracle.startsWith('SHA256:') && one.ssh !== one.oracle,
            ),
        ).toStrictEqual([]);
        expect(
            answered.filter((one) => one.ssh !== '' && one.oracle.startsWith('SHA256:')),
        ).toHaveLength(19);
    });
});
