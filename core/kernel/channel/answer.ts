import { marshal, Raw } from '../call/json.ts';
import { strict, within } from './link.ts';
import { fieldsOf, kept, text } from './strict.ts';

export type Failure = { readonly code: string; readonly says: string };

// value: what a call asked over a link answers: its document, or the code and the words of the failure that refused
// it, never both.
export class Answer {
    readonly document: string;
    readonly failure: Failure | undefined;

    constructor(answer: { readonly document: string; readonly failure?: Failure }) {
        this.document = answer.document;
        this.failure = answer.failure;
    }

    written(): string {
        return marshal({
            document: this.document === '' ? undefined : new Raw(this.document),
            failure:
                this.failure === undefined
                    ? undefined
                    : { code: this.failure.code, says: this.failure.says },
        });
    }
}

// invariant: an answer is read as strictly as a frame, and holds a document or a failure, never both or neither.
export function readAnswer(written: string): Answer {
    const fields = strict(written, ['document', 'failure'], 'answer');
    const read = within('answer', () => {
        const failed = fields.get('failure');
        const failure =
            failed === undefined || (failed.kind === 'scalar' && failed.raw === 'null')
                ? undefined
                : fieldsOf(failed, ['code', 'says'], 'failure');
        return new Answer({
            document: kept(fields.get('document')),
            ...(failure === undefined
                ? {}
                : {
                      failure: {
                          code: text(failure.get('code'), 'code'),
                          says: text(failure.get('says'), 'says'),
                      },
                  }),
        });
    });
    if ((read.failure === undefined) === (read.document === '')) {
        throw new Error(
            `its answer holds a document or a failure, and holds ${read.failure === undefined ? 'neither' : 'both'}`,
        );
    }
    return read;
}
