import { readFileSync } from 'node:fs';

import { answeredOf, assertRow } from '../../../__tests__/device/answers.ts';
import { code, newMac, pair } from '../../../__tests__/device/mac.ts';

// value: a key made by `ssh-keygen -t ed25519` for the proofs alone, and the fingerprint `ssh-keygen -l` printed for it.
const vector =
    'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAICPvVbJFsgd9/YoR5xekLF66Etmz+QbEg9bW03ycfl2m phone';
const fingerprint = 'SHA256:8AmOA7BN4SjyldY1YXK+fmy7q9smp0DheCHqJOHnKOY';

// value: every line and what each reader answered of it on a marked guest, frozen: what the line is, the
// fingerprint the real `ssh-keygen -lf` printed (empty when it refused the line), and what Spwn answers, the
// fingerprint of the row it pairs or the code it refuses by.
const answered = answeredOf(
    readFileSync(new URL('__fixtures__/answers.json', import.meta.url), 'utf8'),
);

// value: what is answered of a line: the fingerprint of the row it pairs, or the code it refuses by.
async function pairedBy(line: string): Promise<string> {
    const { error, out } = await pair(newMac(), 'phone', line, '');
    if (error !== undefined) {
        return code(error);
    }
    assertRow(out);
    return out.fingerprint;
}

describe('fingerprint', () => {
    test('testTheFingerprintIsTheOneSshPrintsForTheKey', async () => {
        // Given - a key made by ssh-keygen, and the fingerprint it printed

        // When - the key is paired
        const { error, out } = await pair(newMac(), 'phone', vector, '');

        // Then - the row holds the fingerprint ssh printed
        assertRow(out);
        expect([error, out.fingerprint]).toStrictEqual([undefined, fingerprint]);
    });

    test('testTheFingerprintIsTheOneSshPrintsForTheKey: every frozen line, as ssh-keygen read it', async () => {
        // Given - the lines the real ssh-keygen made and read on a marked guest, and the hostile ones made from them

        // When - each is paired
        const ours = await Promise.all(
            answered.map(async (one) => [one.why, await pairedBy(one.line)] as const),
        );

        // Then - it answers each, and a fingerprint answered where ssh printed one is the same
        expect(ours).toStrictEqual(answered.map((one) => [one.why, one.answer]));
        expect(
            answered.filter(
                (one) =>
                    one.ssh !== '' && one.answer.startsWith('SHA256:') && one.ssh !== one.answer,
            ),
        ).toStrictEqual([]);
        expect(
            answered.filter((one) => one.ssh !== '' && one.answer.startsWith('SHA256:')),
        ).toHaveLength(19);
    });
});
