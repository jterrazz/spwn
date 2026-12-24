import { createHash } from 'node:crypto';

import type { Machine } from '../../../../extension/machine.ts';
import type { Plan as Foretold } from '../../../../kernel/call/call.ts';
import { byBytes, Raw } from '../../../../kernel/call/json.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import { fitsEcho } from '../../../../kernel/failure/failure.ts';
import { Restated } from '../../../../kernel/failure/restated.ts';
import { ending } from '../../../../kernel/secret/value.ts';
import { changed, present } from '../../contract/documents.ts';
import type { Given, Notice, Plan, Row, Step as Shown, Value } from '../../contract/documents.ts';
import {
    planChanged,
    planUnread,
    previewTooLarge,
    unseen,
    updateChanged,
    updateUnread,
} from '../../contract/modes.ts';
import { digested, phaseOf, under } from '../domain/machinefile.ts';
import { told } from '../domain/telling.ts';
import type { Pin } from './chain.ts';
import type { Selection } from './picking.ts';
import { flat, noticesOf, shown } from './planning.ts';
import type { Keyed, Planned } from './planning.ts';
import { summed } from './summing.ts';
import { takingBack } from './taking.ts';
import type { Typed } from './taking.ts';

// value: the machine a digest names, which marks the inputs its steps are handed.
export type Marking = Pick<Machine, 'mark' | 'name'>;

// invariant: the digest names one plan: the first 8 bytes of the SHA-256 of the machine, whether it is a plan or an
// update, the file and every step in its order with its command as a list of words, written as JSON, so two plans that
// differ in any word or in where a word ends never share it, and an apply's digest is never an update's. Each shared
// source the chain read is summed by the commit it was read at.
export function digest(
    of: {
        readonly machine: Marking;
        readonly file: string;
        readonly selection?: Selection | undefined;
        readonly phase?: string | undefined;
    },
    steps: readonly Planned[],
    what: 'plan' | 'update',
    pins: readonly Pin[] = [],
): string {
    const { machine, file, selection } = of;
    const raw = digested(
        { machine: machine.name(), file, what },
        summed(steps, (input) => machine.mark(input)),
        pins,
    );
    const phase = phaseOf(of.phase ?? '');
    const bytes = phase === 'apply' ? raw : JSON.stringify([phase, raw]);
    const hash = createHash('sha256');
    if (selection === undefined) {
        return hash.update(bytes).digest('hex').slice(0, 16);
    }
    const picked = JSON.stringify([selection.total, selection.only, bytes]);
    return `${String(selection.total)}-${hash.update(picked).digest('hex').slice(0, 16)}`;
}

export function planDocument(
    machine: Marking,
    file: string,
    phase: string,
    read: {
        readonly keys: readonly Keyed[];
        readonly outside?: readonly Notice[];
        readonly selection?: Selection;
        readonly pins: readonly Pin[];
    },
): Plan {
    const steps = flat(read.keys);
    const notices = [...(read.outside ?? []), ...(noticesOf(read.keys).notices ?? [])];
    return {
        machine: machine.name(),
        file,
        steps: shown(steps),
        digest: digest(
            { machine, file, phase, selection: read.selection },
            steps,
            'plan',
            read.pins,
        ),
        ...(phaseOf(phase) === 'apply' ? {} : { phase: phaseOf(phase) }),
        ...(notices.length === 0 ? {} : { notices }),
    };
}

// value: what an apply or an update shows, digests and runs: the file, its keys in the order of the plan, and the
// digest of the steps they hold.
export type Read = {
    readonly digest: string;
    readonly file: string;
    readonly keys: readonly Keyed[];
    readonly said: readonly Shown[];
};

// value: the steps of a preview, and for a removal what it would leave and why.
function stepsAndLeft(
    read: Pick<Read, 'keys'> & { readonly remove?: boolean },
    said: readonly Shown[],
): string {
    const notices = read.remove === true ? (noticesOf(read.keys).notices ?? []) : [];
    return [told(said), ...notices.map((one) => one.says)].join('; ');
}

// value: what an apply or an update read, before its digest is known.
type Unseen = Pick<Read, 'file' | 'keys'> & {
    readonly remove?: boolean;
    readonly phase?: string;
    readonly pins: readonly Pin[];
    readonly selection?: Selection;
    readonly typed?: Typed;
};

function namedOf(machine: Machine, read: Unseen, what: 'plan' | 'update'): string {
    const { file, keys, phase, pins, selection } = read;
    return digest({ file, machine, phase, selection }, flat(keys), what, pins);
}

const refusals = {
    plan: { changed: planChanged, unread: planUnread },
    update: { changed: updateChanged, unread: updateUnread },
} as const;

function refusedAs(read: Unseen, what: 'plan' | 'update', seen: string): FailureError {
    const again = ending(flat(read.keys).map(({ step }) => step.input()));
    return refusals[what][again ? 'unread' : 'changed'].of(seen);
}

// invariant: the plan of an apply or of an update says the very steps it runs, in their order, and the digest it is
// given back with; one asked with a digest that is no longer its own is refused as the act is.
export function foretold(
    machine: Machine,
    read: Unseen,
    seen: null | string,
    what: 'plan' | 'update',
): Foretold {
    const named = namedOf(machine, read, what);
    if (seen !== null && seen !== named) {
        throw refusedAs(read, what, seen);
    }
    const steps = flat(read.keys);
    const says = steps.map(({ key, removes, step }) => {
        const [why, unknown] = step.unknown();
        const root = step.root() ? ', as root' : '';
        const kind = removes ? `${key}, taken back` : key;
        return `${kind}: ${step.does()}${root}${unknown ? ` (${why})` : ''}`;
    });
    return {
        digest: named,
        steps: [
            ...says,
            ...(noticesOf(read.keys).notices ?? []).map((one) => `${one.key}: ${one.says}`),
            ...(says.length === 0 ? [] : [`Run these steps alone with --seen ${named}`]),
        ],
        writes: [...new Set(steps.flatMap(({ step }) => step.files()))],
    };
}

// invariant: what runs is the plan of the digest given, or nothing: none given shows the plan with its digest, and a
// digest that is no longer the plan's is refused, before any step and before the rights are asked. An update with
// nothing to move needs no digest: it runs nothing either way, and answers so.
export function seenOf(
    machine: Machine,
    read: Unseen,
    seen: null | string,
    what: 'plan' | 'update',
): Read {
    const every = flat(read.keys);
    const said = shown(every);
    const named = namedOf(machine, read, what);
    if (read.remove === true || (seen === null && (what === 'plan' || every.length > 0))) {
        const asks =
            read.remove === true && read.typed !== undefined
                ? new Restated(unseen, { repair: takingBack(machine, read.typed, named) })
                : unseen;
        const preview = asks.of(
            `${named}, the ${what} of ${read.file} on ${machine.name()}: ${stepsAndLeft(read, said)}`,
        );
        if (read.remove === true && !fitsEcho(preview.subject)) {
            throw previewTooLarge.of('');
        }
        if (seen === null) {
            throw preview;
        }
    }
    if (seen !== null && seen !== named) {
        throw refusedAs(read, what, seen);
    }
    return { ...read, digest: named, said };
}

// invariant: a key whose owner plans nothing is present; one it plans a step for is changed, with its steps, and asked
// with the files, each file those steps would write, or why a step cannot say them. Its notices ride beside, whatever
// its state, and never make it changed.
export function rowOf(k: Keyed, files: boolean): Row {
    const notices = k.notices === undefined || k.notices.length === 0 ? {} : { notices: k.notices };
    const actions = flat([k]);
    if (actions.length === 0) {
        return { key: k.key, state: present, ...notices };
    }
    const steps = shown(actions);
    if (!files) {
        return { key: k.key, state: changed, steps, ...notices };
    }
    const writes = actions.map(({ step }) => {
        const [why] = step.unknown();
        const written = step.files();
        return {
            does: step.does(),
            ...(written.length > 0 ? { files: written } : {}),
            ...(why === '' ? {} : { unknown: why }),
        };
    });
    return { key: k.key, state: changed, steps, writes, ...notices };
}

function sourceOf(given: Given): string {
    const sources = new Set(given.leaves?.values());
    const [source] = sources;
    return sources.size > 1 ? 'mixed' : (source ?? given.file);
}

// invariant: a key is said with its document and the file that gives it; a key named with a path below it
// (`plugins.git`) is said at that path alone, from the file that gave that leaf when the key is read by its leaves
// (`managers.prefer` inherited from a base names the base), and a path its document does not hold says nothing.
export function valuesOf(resolved: ReadonlyMap<string, Given>, key: string): readonly Value[] {
    const dot = key.indexOf('.');
    const [named, below] = dot === -1 ? [key, ''] : [key.slice(0, dot), key.slice(dot + 1)];
    const values: Value[] = [];
    for (const [one, given] of [...resolved].toSorted(([left], [right]) => byBytes(left, right))) {
        const reached = one === named && below !== '' ? under(given.document, below) : undefined;
        if (key === '' || (one === named && below === '')) {
            values.push({ key: one, value: new Raw(given.document), from: sourceOf(given) });
        } else if (reached !== undefined) {
            const leaf = below.split('.')[0] ?? '';
            values.push({
                key,
                value: new Raw(reached),
                from: given.leaves?.get(leaf) ?? given.file,
            });
        }
    }
    return values;
}
