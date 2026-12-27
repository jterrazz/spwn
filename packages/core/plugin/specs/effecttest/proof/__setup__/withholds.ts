import { issued, screen } from '../../../../../kernel/secret/screen.ts';
import type { Effect } from '../../../../plugin.ts';
import { quoted } from '../../../../quote.ts';
import { taken } from './taken.ts';

// value: one secret of each family the screen of `packages/core/kernel/secret` withholds, as the proof of the screen at the
// failure boundary draws them, each issuer prefix built by join so no file holds a string a push protection reads as a
// token.
const secrets = [
    ['g', 'hp_', 'A1b2C3d4'.repeat(5).slice(0, 36)].join(''),
    ['github', '_pat_', 'Q7r8S9t0'.repeat(5)].join(''),
    ['sk-', 'ant-api03-', 'Zx9Yw8'.repeat(7).slice(0, 40)].join(''),
    ['AK', 'IA', 'ABCDEFGH23456789'].join(''),
    [
        '-----BEGIN OPENSSH ',
        'PRIVATE KEY-----',
        '\nb3BlbnNzaC1rZXktdjEAAAAA\n-----END OPENSSH ',
        'PRIVATE KEY-----',
    ].join(''),
    'https://bot:Hunter2Q9xPa55@git.example/o/r',
    'Authorization: Bearer Hunter2Q9xPa55',
];

const keys = ['.ssh/id_', 'PRIVATE KEY', 'cp ', 'cat '];

function answered(given: Effect, value: string): Error | readonly unknown[] | undefined {
    if (given.blocks !== undefined) {
        return taken(given.blocks, value);
    }
    return given.set === undefined ? undefined : taken(given.set, value);
}

function refusing(given: Effect, value: string, error: Error): Error {
    return new Error(`${given.name}: ${quoted(value)} is refused: ${error.message}`);
}

function secretsTaken(given: Effect): string[] {
    return secrets.flatMap((held) => {
        const answer = answered(given, held);
        if (!(answer instanceof Error)) {
            return [`${given.name}: a secret is taken as a value`];
        }
        return answer.message.includes(held) || issued(answer.message)
            ? [`${given.name}: its refusal of a secret repeats it`]
            : [];
    });
}

// invariant: what the screen promises, held at the outputs of an effect: whatever secret it is handed as a value, it is
// refused in a sentence that holds no byte of it; and no step of a value it takes, nor of its undo, nor a line of a
// block, names a private key, reads one or copies one, or holds a shape the screen withholds.
export function withholds(given: Effect, ...values: readonly string[]): Error | undefined {
    const findings = secretsTaken(given);
    const words: string[] = [];
    const steps = [...given.undo];
    for (const value of values) {
        const set = given.set === undefined ? [] : taken(given.set, value);
        const blocks = given.blocks === undefined ? [] : taken(given.blocks, value);
        if (set instanceof Error) {
            return refusing(given, value, set);
        }
        if (blocks instanceof Error) {
            return refusing(given, value, blocks);
        }
        steps.push(...set);
        words.push(...blocks.flatMap((block) => [block.file, block.lines.join('\n')]));
    }
    for (const step of steps) {
        const input = new TextDecoder().decode(step.input()?.reveal());
        words.push(step.does(), step.run().join(' '), input, step.files().join(' '));
    }
    const said = words.join('\n');
    if (screen(said)[1] || issued(said)) {
        findings.push(`${given.name}: its steps hold a shape the screen withholds`);
    }
    for (const named of keys.filter((one) => said.includes(one))) {
        findings.push(`${given.name}: its steps name or move a private key: ${named}`);
    }
    return findings.length > 0 ? new Error(findings.join('; ')) : undefined;
}
