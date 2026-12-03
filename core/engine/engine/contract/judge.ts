import type { Reads } from '../../../kernel/call/call.ts';
import { refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import { wire } from '../../../kernel/schema/schema.ts';

// value: the extension API a face speaks, as the number `extensions list` answers under `api`.
const speaks = {
    api: { help: 'the extension API the face speaks, a whole number', how: 'flag' },
} as const;

// value: whether a face that speaks an extension API can read this engine; when it cannot, the engine's own sentence
// says which side is older and what to do.
export type Verdict = { readonly compatible: boolean; readonly says?: string };

const verdict = wire.document('Verdict', {
    compatible: wire.bool(),
    says: wire.sometimes(wire.text()),
});

export const badAPI = new Mode({
    code: 'engine.bad-api',
    repair: 'give the number of the extension API the face speaks, as `extensions list` says it under api',
    type: refused,
    when: 'the extension API given is not a whole number',
});

export const judgeOf: Reads<typeof speaks, Verdict> = {
    answers: verdict,
    errors: [badAPI],
    example: 'engine judge --api 19',
    inputs: speaks,
    mark: 'reads',
    name: 'engine.judge',
    summary:
        'Judge whether a face that speaks an extension API can read this engine, and say what to do when it cannot.',
};
