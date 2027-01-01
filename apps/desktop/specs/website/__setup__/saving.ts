import { documents } from '../../../src/composition/documents.ts';
import {
    everyOf,
    isObject,
    listOf,
    numberOf,
    textOf,
} from '../../../src/infrastructure/outbound/engine/fleet/asked.ts';
import refusals from '../../../src/infrastructure/outbound/engine/fleet/refusals.generated.json' with { type: 'json' };
import type { Heard, Transport } from '../../../src/infrastructure/outbound/engine/watched.ts';
import { failure, line } from './machinefile.ts';

// value: how an engine an address asks for takes a new file, each a state of the question a person can meet.
const ASKED = {
    full: 'newDiskFull',
    gone: 'newFolderGone',
    invalid: 'textInvalid',
    locked: 'newFolderLocked',
    moved: 'planMoved',
    ok: undefined,
    slow: undefined,
    taken: 'exists',
    unfound: undefined,
} as const;
type Asked = keyof typeof ASKED;
const isAsked = (one: string): one is Asked => Object.hasOwn(ASKED, one);

type Input = Readonly<Record<string, unknown>>;
type Made = { readonly name: string; readonly path: string; readonly text: string };

const HOME = '/Users/you';
const LIBRARY = `${HOME}/.local/share/spwn/library/machinefiles`;

const pathOf = (name: string): string =>
    name.startsWith('@')
        ? `${HOME}/Projects/machines/machinefiles/${name.slice(name.indexOf('/') + 1)}.yaml`
        : `${LIBRARY}/${name}.yaml`;

const listed = (doc: unknown, key: string): string =>
    (everyOf(listOf(doc, key), (one) => textOf(one, 'name') ?? String(one)) ?? []).join('; ') ||
    'none';

// value: what a text comes to, in the sentences of the engine.
function comesTo(text: string, moved: boolean): readonly string[] {
    const doc = documents.read(text);
    const size: Input = isObject(doc) && isObject(doc.size) ? doc.size : {};
    const sized = [
        `${numberOf(size, 'cpus') ?? 0} processors`,
        `${textOf(size, 'memory') ?? ''} of memory`,
        `a disk of ${textOf(size, 'disk') ?? ''}`,
    ].filter((one) => one !== '');
    return [
        `Base: ${textOf(doc, 'extends') ?? 'none'}`,
        `Image: ${textOf(doc, 'image') ?? 'none'}`,
        `Size: ${sized.join('; ') || 'none'}`,
        `What it may ask of Spwn: it looks at the machines${moved ? '; it also starts and stops them, and runs commands in them' : ''}`,
        `Protected from deletion: ${moved ? 'yes' : 'none'}`,
        `Packs: ${listed(doc, 'packs')}`,
        `Plugins: ${listed(doc, 'plugins')}`,
    ];
}

// value: the reads of the page of a file that was just made.
const readsOf = ({ name, path, text }: Made): Readonly<Record<string, unknown>> => {
    const file = name.startsWith('@') ? name : `@yours/${name}`;
    const doc = documents.read(text);
    const size = isObject(doc) && isObject(doc.size) ? { ...doc.size, from: file } : undefined;
    return {
        'library.show': { path, text },
        'machinefile.list': { files: [] },
        'machinefile.preview': {
            coverable: true,
            digest: '0123456789abcdef',
            file,
            plugins: [],
            steps: [],
            unknown: [],
            values: [],
        },
        'machinefile.show': {
            extends: [],
            file,
            image: { from: file, name: textOf(doc, 'image') ?? '' },
            others: [],
            packs: [],
            path,
            plugins: [],
            refused: [],
            size,
            sum: 'sum-1',
            summary: textOf(doc, 'summary') ?? '',
            writable: true,
        },
    };
};

// value: which asks each engine refuses, by the name asked for, whether it is a plan, and whether it refused before.
type Ask = { readonly isPlan: boolean; readonly isShared: boolean; readonly name: string };
type Refuses = (ask: Ask, first: Ask | undefined) => boolean;
const REFUSES: Readonly<Partial<Record<Asked, Refuses>>> = {
    full: ({ isPlan }) => !isPlan,
    gone: ({ isShared }) => isShared,
    invalid: () => true,
    locked: ({ isShared }) => isShared,
    moved: ({ isPlan }, first) => !isPlan && first === undefined,
    taken: ({ name }, first) => name === (first?.name ?? name),
};

// value: an engine that plans a new file and writes it, or refuses it as its address asks.
function newBy(asked: Asked, add: (made: Made) => void) {
    let first: Ask | undefined;
    const why = ASKED[asked];
    return (input: Input, isPlan: boolean): Heard => {
        const [name, text] = [String(input.name), String(input.text)];
        const ask = { isPlan, isShared: name.startsWith('@'), name };
        const page = document.documentElement.dataset;
        page.asked = `${page.asked ?? ''}${isPlan ? 'plan' : 'write'} ${name};`;
        if (why !== undefined && REFUSES[asked]?.(ask, first) === true) {
            first ??= ask;
            const subject =
                why === 'textInvalid' ? `${name}: line 3: image: it is no name of an image` : name;
            return failure(refusals.unmade[why], subject);
        }
        const moved = asked === 'moved' && first !== undefined;
        const path = pathOf(name);
        if (!isPlan) {
            add({ name, path, text });
            return line({ answer: { path } });
        }
        const lines = text.replace(/\n$/u, '').split('\n');
        const steps = [
            ...lines.map((one, at) => `Add line ${String(at + 1)}: ${one}`),
            ...comesTo(text, moved),
            ...(asked === 'unfound'
                ? ['Not found: it names `@lab/base`, and this Mac follows no source `lab`']
                : []),
        ];
        return line({ answer: { digest: `mark-${String(moved)}`, steps, writes: [path] } });
    };
}

// value: a file this engine made, told to the folders as an edit from elsewhere is.
class Edited extends CustomEvent<Made> {}

/** The file an edit of the folders made, in the folder its name says or in the person's own. */
export function madeBy(
    event: Event,
): undefined | { readonly kind: unknown; readonly source: string } {
    if (!(event instanceof Edited)) {
        return undefined;
    }
    const { name, text } = event.detail;
    const isShared = name.startsWith('@');
    const summary = textOf(documents.read(text), 'summary') ?? '';
    return {
        kind: {
            files: [{ name: isShared ? name : `@yours/${name}`, summary }],
            kind: 'machinefile',
        },
        source: isShared ? name.slice(1, name.indexOf('/')) : 'yours',
    };
}

/** An engine that takes new files as an address asks, and has the page of each. */
export function savingBy(asked: null | string): (transport: Transport) => Transport {
    if (asked === null) {
        return (transport) => transport;
    }
    if (!isAsked(asked)) {
        throw new TypeError(`no saving is staged as ${asked}`);
    }
    let reads: Readonly<Record<string, unknown>> = {};
    const taken = newBy(asked, (made) => {
        reads = readsOf(made);
        globalThis.dispatchEvent(new Edited('engine-edited', { detail: made }));
    });
    return (transport) => (call, input, heard, word) => {
        if (call !== 'library.new') {
            const answer = reads[call];
            if (answer === undefined) {
                return transport(call, input, heard, word);
            }
            heard(line({ answer }));
            return () => undefined;
        }
        // value: a slow engine answers in the next second, so what waits for it can be seen.
        const wait = setTimeout(
            () => {
                heard(taken(input, word?.planned === true));
            },
            asked === 'slow' ? 900 : 0,
        );
        return () => {
            clearTimeout(wait);
        };
    };
}
