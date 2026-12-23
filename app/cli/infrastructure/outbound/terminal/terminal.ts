import type { Answer } from '../../../application/gateway/engine.ts';
import type { Message, Output, Refusal, Writer } from '../../../application/gateway/output.ts';
import type { View } from '../../../presentation/ui/view.ts';
import { human, plain } from './forms.ts';

// value: who reads a stream: a person, who reads tones, or a pipe, which reads the same words with no escape.
export type Reader = 'person' | 'pipe';
export const person: Reader = 'person';
export const pipe: Reader = 'pipe';

// value: a view for the reader it has.
export function write(reader: Reader, view: View): string {
    return reader === person ? human(view) : plain(view);
}

// value: what draws a document of a call as a view, none for a document it has no drawing of.
export type Present = (call: string, document: unknown) => undefined | View;

// value: the escapes of the two tones the command line says by itself: a refusal, and where a command runs.
export const error = '\u001B[31m';
export const accent = '\u001B[34m';
export const reset = '\u001B[0m';

// value: the sentence of a refusal, then what it is about, then why: a cause that is a refusal itself is told by its
// own sentence, and never by its code. Each is said as it came: whoever declared a sentence filled the commands it shows.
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

// value: the output drawn for whoever reads each stream: answers on one, refusals on the other. A document is drawn by
// the presenter its call has, and an answer that is no document is written as the data it is. No word is
// rewritten here, a help, a refusal or a document: each holds names a person wrote, and its commands were filled where
// they are declared. The words the command line says by itself are the sentences of `messages.yaml`, by their id.
export class Drawn implements Output {
    readonly answers: Reader;
    readonly data: Output;
    readonly err: Writer;
    readonly out: Writer;
    readonly present: Present;
    readonly refusals: Reader;
    readonly said: Readonly<Record<string, Message>>;
    private seen = 0;

    constructor(drawn: {
        readonly answers: Reader;
        readonly data: Output;
        readonly err: Writer;
        readonly out: Writer;
        readonly present: Present;
        readonly refusals: Reader;
        readonly said: Readonly<Record<string, Message>>;
    }) {
        this.answers = drawn.answers;
        this.data = drawn.data;
        this.err = drawn.err;
        this.out = drawn.out;
        this.present = drawn.present;
        this.refusals = drawn.refusals;
        this.said = drawn.said;
    }

    // invariant: a watch draws its whole document again at each change, a blank line between two. A drawing says itself
    // which machines were not done.
    answer(answer: Answer, undone?: Refusal): void {
        if (answer.call === '') {
            this.out.write(answer.words);
            return;
        }
        this.seen += 1;
        if (this.seen > 1) {
            this.out.write('\n');
        }
        const view = this.present(answer.call, answer.document);
        if (view === undefined) {
            this.data.answer(answer, undone);
            return;
        }
        this.out.write(write(this.answers, view));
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
