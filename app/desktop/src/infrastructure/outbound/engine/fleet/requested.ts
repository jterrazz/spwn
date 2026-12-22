import type { Answer } from '../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../application/fleet/model.ts';
import { serviceName } from '../../../../application/fleet/said.ts';
import { text } from '../../../../application/fleet/viewed.ts';
import type { Request } from '../transport.ts';
import type { Word } from '../watched.ts';
import type { Asking } from './asking.ts';

// invariant: the text typed leaves as it is, beside the name its target is shown by when it is not the target.
function typedOf(typed: string, target: string, shown: string | undefined): Word {
    return { ...(typed === target || shown === undefined ? {} : { shown }), typed };
}

// invariant: a contract that names what it destroys takes that name typed, and the yes when the owner typed none, which
// the engine then refuses; every other contract takes the yes, whichever way the owner gave his word.
const wordOf = (answer: Answer, asking: Asking, shown: string | undefined): Word =>
    asking.word === 'none'
        ? {}
        : {
              ...(asking.word === 'typed' && answer.kind === 'typed'
                  ? typedOf(answer.name, asking.target, shown)
                  : { confirmed: true as const }),
              ...(asking.target === '' ? {} : { target: asking.target }),
          };

export const serviceOf = (call: Call): string =>
    serviceName(text(call, 'account'), call.windowService);

// invariant: a service that waits for an answer typed in a terminal never ends here: the owner is told where to go, and
// invariant: may stop waiting, which is never said to stop the sign-in.
function stuckOf(call: Call, { said }: Asking, away?: () => void): Pick<Request, 'stuck'> {
    return call.name === 'accounts.sign-in'
        ? {
              stuck: {
                  away,
                  left: `Spwn no longer waits for the sign-in to ${serviceOf(call)} on ${said}. It may still be running there.`,
                  said: `${serviceOf(call)} may be waiting for an answer. Sign in from a terminal on ${said}.`,
              },
          }
        : {};
}

// invariant: `unproved` is the name typed under the sentence of the doubt, and is sent for no other question.
const provenOf = (call: Call, answer: Answer): Asking['input'] =>
    ['images.delete', 'images.update'].includes(call.name) &&
    call.unproved &&
    answer.kind === 'typed' &&
    answer.name === text(call, 'image')
        ? { unproved: answer.name }
        : {};

// value: what the owner answered, the name the target was shown by, and who is told when an act that lasts is left.
type Given = {
    readonly answer: Answer;
    readonly away: (() => void) | undefined;
    readonly shown: string | undefined;
};

export const requestOf = (call: Call, asking: Asking, { answer, away, shown }: Given): Request => ({
    call: asking.call,
    input: { ...asking.input, ...provenOf(call, answer) },
    word: wordOf(answer, asking, shown),
    ...stuckOf(call, asking, away),
});
