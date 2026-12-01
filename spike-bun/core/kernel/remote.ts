import type { Handler, Meta } from './call.js';
import { Lost } from './command.js';
import type { Carried } from './command.js';
import type { Asked } from './confirmation.js';
import { because, Failure } from './failure.js';

// value: what opens the way to the program that answers: it is handed the one line asked and answers the one line
// told.
export type Dial = (line: string) => Promise<string>;

function failed(carried: Carried): Failure {
    const mode = {
        code: carried.code,
        repair: carried.repair,
        type: carried.type,
        when: carried.when,
    };
    if (carried.said === undefined) {
        return new Failure(mode, carried.subject ?? '');
    }
    return new Failure(
        mode,
        carried.subject ?? '',
        carried.holds === undefined ? new Error(carried.said) : failed(carried.holds),
    );
}

// invariant: a call answered by a program in another process carries the name typed and never the match: that
// process matches it again. A failure that crossed is told on this side word for word as it would be there, and a
// program that stops answering in the middle is `Lost`.
export function remote(meta: Meta, dial: Dial): Handler {
    return {
        invoke: async (asked: Asked, raw: string): Promise<unknown> => {
            const typed = asked.named ?? asked.typed ?? '';
            const line =
                `{"call":${JSON.stringify(meta.name)},"input":${raw === '' ? '{}' : raw}` +
                `${asked.given ? ',"confirmed":true' : ''}${typed === '' ? '' : `,"typed":${JSON.stringify(typed)}`}` +
                `${asked.planning ? ',"planned":true' : ''}}`;
            let told: unknown;
            try {
                told = JSON.parse(await dial(line));
            } catch (error) {
                throw because(Lost, meta.name, error);
            }
            if (typeof told !== 'object' || told === null) {
                throw because(Lost, meta.name, new Error('no line'));
            }
            if ('failure' in told) {
                throw failed(told.failure as Carried);
            }
            return 'answer' in told ? told.answer : undefined;
        },
        meta,
    };
}
