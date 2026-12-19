import { bracketed, quoted, sortedByKey, wired } from './fields.ts';
import type { Init } from './fields.ts';
import { asked, weights } from './words.ts';

// value: what a call asks of the owner before it is made, as its command line does: nothing; a yes or a no; or the
// name of what it is made on, typed, and then which input of the call is typed. The question and what is lost are
// the declaration of the call's: a document repeats neither.
export type Asks = { readonly input?: string | undefined; readonly kind: string };

export function asks(given: Init<Asks> = {}): Asks {
    return wired({ kind: 'none', ...given }, ['input']);
}

// value: a button a document declares, of two kinds: it asks a call of the program, named as the command line names
// it, or it opens a page. What a call takes is given by the names its declaration gives its inputs, and the thing it
// is made on is the value of the input its declaration marks as its subject. A call may say what it `waits` for
// before it can be made, a sheet or a command not built yet: every face draws it, and takes no press on it.
export type Button = Ask | Open;

export type Ask = {
    readonly arguments?: Readonly<Record<string, string>> | undefined;
    readonly asks: Asks;
    readonly call: string;
    readonly kind: 'call';
    readonly label: string;
    readonly target?: string | undefined;
    readonly waits?: string | undefined;
    readonly weight: string;
};

export type Open = {
    readonly kind: 'open';
    readonly label: string;
    readonly page: string;
    readonly weight: string;
};

function settled(held: Asks | undefined): Asks {
    const given = held ?? asks();
    return given.kind === '' ? asks({ ...given, kind: 'none' }) : given;
}

export function ask(given: Init<Ask> = {}): Ask {
    const sorted = given.arguments === undefined ? undefined : sortedByKey(given.arguments);
    return wired(
        {
            call: '',
            kind: 'call',
            label: '',
            weight: '',
            ...given,
            arguments: sorted,
            asks: settled(given.asks),
        },
        ['arguments', 'target', 'waits'],
    );
}

export function open(given: Init<Open> = {}): Open {
    return wired({ kind: 'open', label: '', page: '', weight: '', ...given });
}

function soundAsks(held: Asks): string {
    if (held.kind === '') {
        return '';
    }
    if (!asked.includes(held.kind)) {
        return `an action asks ${quoted(held.kind)} of the owner, which is none of ${bracketed(asked)}`;
    }
    if (held.kind === 'name' && (held.input ?? '') === '') {
        return 'an action asks for a name typed, and does not say which input of its call is typed';
    }
    return held.kind !== 'name' && (held.input ?? '') !== ''
        ? `an action names the input ${quoted(held.input ?? '')} as typed, and asks for no name`
        : '';
}

function soundAsk(held: Ask): string {
    if (held.call === '' || held.label === '' || !weights.includes(held.weight)) {
        return `an action names no call, has no label or has a weight that is none of ${bracketed(weights)}`;
    }
    return soundAsks(held.asks);
}

function soundOpen(held: Open): string {
    return held.page === '' || held.label === '' || !weights.includes(held.weight)
        ? `an action opens no page, has no label or has a weight that is none of ${bracketed(weights)}`
        : '';
}

export function soundButton(held: Button): string {
    return held.kind === 'call' ? soundAsk(held) : soundOpen(held);
}
