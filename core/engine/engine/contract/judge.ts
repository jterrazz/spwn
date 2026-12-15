import type { Reads } from '../../../kernel/call/call.ts';
import { refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import { wire } from '../../../kernel/schema/schema.ts';

// value: the mark of the extension surface a face is built against, as its build carries it.
const built = {
    mark: { help: 'the mark of the extension surface the face is built against', how: 'flag' },
} as const;

// value: whether a face can read this engine; when it cannot, the engine's own sentence says so.
export type Verdict = { readonly compatible: boolean; readonly says?: string };

const verdict = wire.document('Verdict', {
    compatible: wire.bool(),
    says: wire.sometimes(wire.text()),
});

export const noMark = new Mode({
    code: 'engine.no-mark',
    repair: 'give --mark the mark of the extension surface the face is built against, as `engine judge --mark sha256:9f2c`',
    type: refused,
    when: 'a face is judged by the mark of its build, and none was given',
});

export const judgeOf: Reads<typeof built, Verdict> = {
    answers: verdict,
    errors: [noMark],
    example: 'engine judge --mark sha256:9f2c',
    inputs: built,
    mark: 'reads',
    name: 'engine.judge',
    summary:
        'Judge whether a face is of the build of this engine, by the mark of the extension surface each is built against.',
};
