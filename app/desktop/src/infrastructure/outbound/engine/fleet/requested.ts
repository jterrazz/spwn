import { PLANNED } from '../../../../application/fleet/commands.ts';
import type { Answer } from '../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../application/fleet/model.ts';
import { serviceName } from '../../../../application/fleet/said.ts';
import { UPDATE } from '../../../../application/fleet/updated.ts';
import { text } from '../../../../application/fleet/viewed.ts';
import type { Request } from '../transport.ts';
import type { Word } from '../watched.ts';
import type { Asking } from './asking.ts';

// invariant: the text typed leaves as it is, beside the name its target is shown by when it is not the target.
function typedOf(typed: string, target: string, shown: string | undefined): Word {
    return { ...(typed === target || shown === undefined ? {} : { shown }), typed };
}

// invariant: the engine takes no yes for an update, only its names again: they stand for a yes to a plan that was drawn.
const named = ({ name, shown }: Call, answer: Answer): boolean =>
    name === UPDATE && answer.kind === 'yes' && shown?.mark !== undefined;

// invariant: a contract that names what it destroys takes that name typed, and the yes when the owner typed none, which
// the engine then refuses; every other contract takes the yes, whichever way the owner gave his word.
const wordOf = (call: Call, answer: Answer, asking: Asking, shown: string | undefined): Word =>
    asking.word === 'none'
        ? {}
        : named(call, answer)
          ? { target: asking.target, typed: asking.target }
          : {
                ...(asking.word === 'typed' && answer.kind === 'typed'
                    ? typedOf(answer.name, asking.target, shown)
                    : { confirmed: true as const }),
                ...(asking.checked === true && answer.kind === 'typed'
                    ? { typed: answer.name }
                    : {}),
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

// invariant: the mark of what a question showed leaves with the name typed for it, or with the yes given to a plan.
// invariant: That of a machine leaves with the word given for an act on it.
function seenOf({ marks, name, shown }: Call, asking: Asking, answer: Answer): Word {
    const own = answer.kind === 'typed' || PLANNED.has(name) ? shown?.mark : undefined;
    const seen =
        own ?? marks?.[asking.target === '' ? (asking.input.machine ?? '') : asking.target];
    return seen === undefined ? {} : { seen };
}

// value: what the owner answered, the name the target was shown by, and who is told when an act that lasts is left.
type Given = {
    readonly answer: Answer;
    readonly away: (() => void) | undefined;
    readonly shown: string | undefined;
};

export const requestOf = (call: Call, asking: Asking, { answer, away, shown }: Given): Request => ({
    call: asking.call,
    input: asking.input,
    word: {
        ...wordOf(call, answer, asking, call.shown?.name ?? shown),
        ...seenOf(call, asking, answer),
    },
    ...stuckOf(call, asking, away),
});
