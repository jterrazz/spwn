import type { Answer } from '../../../application/gateway/engine.ts';
import type { Message, Output, Refusal, Writer } from '../../../application/gateway/output.ts';

// value: who reads a stream: a person, who reads tones, or a pipe, which reads the same words with no escape.
export type Reader = 'person' | 'pipe';
export const person: Reader = 'person';
export const pipe: Reader = 'pipe';

// value: the escapes of the two tones the command line says by itself: a refusal, and where a command runs.
export const error = '\u001B[31m';
export const accent = '\u001B[34m';
export const reset = '\u001B[0m';

// value: the sentence of a refusal, then what it is about, then why: a cause that is a refusal itself is told by its
// own sentence, and never by its code.
function sentence(refusal: Refusal): string {
    let said = refusal.when;
    if (refusal.subject !== '') {
        said += `: ${refusal.subject}`;
    }
    if (refusal.because !== undefined) {
        said += `: ${sentence(refusal.because)}`;
    } else if (refusal.cause !== '') {
        said += `: ${refusal.cause}`;
    }
    return said;
}

// value: the output drawn for whoever reads each stream: answers on one, refusals on the other. A document with no
// drawing of its own is written as the data it is, and no drawing is invented for it (the presenters are T5-CLI-2's).
// The words the command line says by itself are the sentences of `messages.yaml`, by their id.
export class Drawn implements Output {
    readonly answers: Reader;
    readonly data: Output;
    readonly err: Writer;
    readonly out: Writer;
    readonly refusals: Reader;
    readonly said: Readonly<Record<string, Message>>;
    private seen = 0;

    constructor(drawn: {
        readonly answers: Reader;
        readonly data: Output;
        readonly err: Writer;
        readonly out: Writer;
        readonly refusals: Reader;
        readonly said: Readonly<Record<string, Message>>;
    }) {
        this.answers = drawn.answers;
        this.data = drawn.data;
        this.err = drawn.err;
        this.out = drawn.out;
        this.refusals = drawn.refusals;
        this.said = drawn.said;
    }

    // invariant: a watch draws its whole document again at each change, a blank line between two.
    answer(answer: Answer): void {
        if (answer.call === '') {
            this.out.write(answer.words);
            return;
        }
        this.seen += 1;
        if (this.seen > 1) {
            this.out.write('\n');
        }
        this.data.answer(answer);
    }

    // invariant: a refusal is told by its sentence, then what it is about, then why, then its repair, led by the word
    // of the list: a person reads it in the tone of an error and never reads a code, which `--json` alone carries.
    refuse(refusal: Refusal): void {
        const says = sentence(refusal);
        const head = this.refusals === person ? `${error}${says}${reset}` : says;
        const leads = this.said.repair?.says ?? 'repair';
        this.err.write(
            refusal.repair === '' ? `${head}\n` : `${head}\n  ${leads}: ${refusal.repair}\n`,
        );
    }
}
