import type {
    Composed,
    Composing,
    Fault,
    Foretold,
    Granted,
    PackIn,
    Part,
    Piece,
    Written,
} from '../../../../application/fleet/composed.ts';
import type { Call } from '../../../../application/fleet/model.ts';
import type { Follow } from '../../../../application/fleet/read.ts';
import { once } from '../deadline.ts';
import type { Store } from '../store.ts';
import { unreadOf } from '../unread.ts';
import type { Link, Told } from '../watched.ts';
import { boolOf, everyOf, isObject, listOf, numberOf, textOf } from './asked.ts';
import { rewritingOf, unforetold } from './rewritten.ts';
import { wiredOf } from './wired.ts';

const word = (one: unknown): string | undefined => (typeof one === 'string' ? one : undefined);

type Word = 'disk' | 'door' | 'memory' | 'path' | 'problem' | 'sum' | 'via';

// value: a word of the answer under its own name, left out when it has none.
function maybe(one: unknown, key: Word): Partial<Record<Word, string>> {
    const held = textOf(one, key);
    return held === undefined ? {} : { [key]: held };
}

const fromOf = (one: unknown): string => textOf(one, 'from') ?? '';

function pieceOf(one: unknown): Piece | undefined {
    const [name, source, title] = [
        textOf(one, 'name'),
        textOf(one, 'source'),
        textOf(one, 'title'),
    ];
    return name === undefined || source === undefined || title === undefined
        ? undefined
        : { name, source, title };
}

function partOf(one: unknown): Part | undefined {
    const [piece, from] = [pieceOf(one), textOf(one, 'from')];
    return piece === undefined || from === undefined
        ? undefined
        : { ...piece, from, ...maybe(one, 'problem'), ...maybe(one, 'via') };
}

function packOf(one: unknown): PackIn | undefined {
    const [part, plugins] = [partOf(one), everyOf(listOf(one, 'plugins'), pieceOf)];
    return part === undefined || plugins === undefined ? undefined : { ...part, plugins };
}

function faultOf(one: unknown): Fault | undefined {
    const [place, says, write] = [textOf(one, 'place'), textOf(one, 'says'), textOf(one, 'write')];
    return place === undefined || says === undefined || write === undefined
        ? undefined
        : { place, says, write };
}

function otherOf(one: unknown): Composed['others'][number] | undefined {
    const [from, key] = [textOf(one, 'from'), textOf(one, 'key')];
    return from === undefined || key === undefined ? undefined : { from, key };
}

function sizeOf(one: unknown): Pick<Composed, 'size'> {
    const [cpus, from] = [numberOf(one, 'cpus'), textOf(one, 'from')];
    return from === undefined
        ? {}
        : {
              size: {
                  from,
                  ...(cpus === undefined ? {} : { cpus }),
                  ...maybe(one, 'disk'),
                  ...maybe(one, 'memory'),
              },
          };
}

// value: the parts of a file that are one value each beside the file it comes from, each left out when it has none.
function singlesOf(answer: unknown): Pick<Composed, 'image' | 'protection' | 'scopes' | 'size'> {
    const [image, guarded, scopes] = ['image', 'protected', 'scopes'].map((key) =>
        listOf(answer, key),
    );
    const [name, held, names] = [
        textOf(image, 'name'),
        boolOf(guarded, 'value'),
        everyOf(listOf(scopes, 'names'), word),
    ];
    return {
        ...(name === undefined ? {} : { image: { from: fromOf(image), name } }),
        ...(held === undefined ? {} : { protection: { from: fromOf(guarded), held } }),
        ...(names === undefined ? {} : { scopes: { from: fromOf(scopes), names } }),
        ...sizeOf(listOf(answer, 'size')),
    };
}

// invariant: a file is drawn from a whole answer or not at all: a list that is not one is no empty list.
function composedOf(answer: unknown): Composed | undefined {
    const [file, writable] = [textOf(answer, 'file'), boolOf(answer, 'writable')];
    const [parents, packs, plugins] = [
        everyOf(listOf(answer, 'extends'), word),
        everyOf(listOf(answer, 'packs'), packOf),
        everyOf(listOf(answer, 'plugins'), partOf),
    ];
    const [others, faults] = [
        everyOf(listOf(answer, 'others'), otherOf),
        everyOf(listOf(answer, 'refused'), faultOf),
    ];
    if (file === undefined || writable === undefined || parents === undefined) {
        return undefined;
    }
    return packs === undefined ||
        plugins === undefined ||
        others === undefined ||
        faults === undefined
        ? undefined
        : {
              faults,
              file,
              others,
              packs,
              parents,
              plugins,
              writable,
              ...singlesOf(answer),
              ...maybe(answer, 'path'),
              ...maybe(answer, 'sum'),
          };
}

function writtenOf(answer: unknown): undefined | Written {
    const [path, text] = [textOf(answer, 'path'), textOf(answer, 'text')];
    return path === undefined || text === undefined ? undefined : { path, text };
}

const SCOPES = ['machines:manage', 'machines:use', 'unknown'] as const;

function grantedOf(answer: unknown): Granted | undefined {
    if (!isObject(answer)) {
        return undefined;
    }
    const scope = SCOPES.find((one) => one === answer.scope);
    return {
        protection: answer.protected === true,
        ...(scope === undefined ? {} : { scope }),
        ...maybe(answer, 'door'),
    };
}

// value: how long after a door was found shut it is asked about again.
const SHUT = 60_000;

// invariant: no act tells that Spwn opened the door of a machine again: while one is shut its page asks each minute, and a
// invariant: read that failed since is no proof that it opened.
function whileShut(link: Link, follow: Follow<Granted>): Follow<Granted> {
    return (heard) => {
        let wait: (() => void) | undefined;
        let shut = false;
        let stop: (() => void) | undefined;
        const ask = (): void => {
            stop?.();
            stop = follow((read) => {
                heard(read);
                if (read.kind === 'waiting' || (read.kind === 'read' && read.kept)) {
                    return;
                }
                wait?.();
                shut = read.kind === 'read' ? read.value.door !== undefined : shut;
                wait = shut ? link.timer.after(SHUT, ask) : undefined;
            });
        };
        ask();
        return () => {
            wait?.();
            stop?.();
        };
    };
}

function foretoldOf(told: Told): Foretold {
    if (told.kind === 'failure') {
        return unforetold(told.failure);
    }
    const steps = told.kind === 'answer' ? everyOf(listOf(told.answer, 'steps'), word) : undefined;
    if (told.kind !== 'answer' || steps === undefined) {
        return {
            kind: 'refused',
            said:
                told.kind === 'answer'
                    ? 'What this would do could not be read whole. Nothing was written.'
                    : unreadOf(told, 'what it would do'),
        };
    }
    const rewriting = rewritingOf(steps);
    return rewriting === undefined ? { kind: 'same' } : { kind: 'foretold', rewriting };
}

// invariant: a change is foretold with the very input it is made with, and the engine writes nothing for it.
const foretelling =
    (link: Link): Composing['foretell'] =>
    async (call: Call) => {
        const [asking] = wiredOf(call, { devices: undefined }) ?? [];
        if (asking === undefined) {
            return { kind: 'refused', said: 'This change is not complete. Nothing was written.' };
        }
        const input = { ...asking.input, ...asking.lists };
        return foretoldOf(await once(link, { call: call.name, input, word: { planned: true } }));
    };

/** The files of the Library by what they are made of, from `machinefile.show`, `library.show` and `machines.show`. */
export function composingOf({
    link,
    store,
}: {
    readonly link: Link;
    readonly store: Store;
}): Composing {
    return {
        foretell: foretelling(link),
        granted: (machine) =>
            whileShut(
                link,
                store.follow({
                    after: new Set(['machinefile.apply', 'machines.restart', 'machines.start']),
                    call: 'machines.show',
                    input: { name: machine },
                    read: grantedOf,
                    what: 'what a machine may ask of Spwn',
                }),
            ),
        of: (file) =>
            store.follow({
                call: 'machinefile.show',
                input: { machinefile: file },
                read: composedOf,
                what: 'what a Machinefile is made of',
            }),
        text: (file) =>
            store.follow({
                call: 'library.show',
                input: { name: file },
                read: writtenOf,
                what: 'the text of a file',
            }),
    };
}
