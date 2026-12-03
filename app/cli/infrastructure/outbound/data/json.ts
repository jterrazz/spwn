import type { Answer } from '../../../application/gateway/engine.ts';
import type { Output, Refusal, Writer } from '../../../application/gateway/output.ts';

// invariant: `--json` answers one envelope: the document the call answered under `data`, then `citation`, which is
// null until a citation is printed, then `machine`, the machine the command line named for a command that acts on
// one, by `--on` or by `use`, null when none was named. The three keys are always written, so a reader of the wire
// meets the same three keys whatever the answer. A refusal is one document there too; the words of the machinery, a
// help or the list of commands, are no document and are written as they are.
export class Json implements Output {
    readonly out: Writer;

    constructor(out: Writer) {
        this.out = out;
    }

    answer(answer: Answer): void {
        if (answer.call === '') {
            this.out.write(answer.words);
            return;
        }
        const machine =
            answer.machine === undefined || answer.machine === '' ? null : answer.machine;
        this.out.write(`${JSON.stringify({ data: answer.document, citation: null, machine })}\n`);
    }

    // value: the one document a refusal is under `--json`: its code, its type, what it is about, its sentence, its
    // repair, and its cause when it has one.
    refuse(refusal: Refusal): void {
        const error = {
            code: refusal.code,
            type: refusal.type,
            subject: refusal.subject,
            when: refusal.when,
            repair: refusal.repair,
            ...(refusal.cause === '' ? {} : { cause: refusal.cause }),
        };
        this.out.write(`${JSON.stringify({ error })}\n`);
    }
}
