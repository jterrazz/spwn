import type { Picture, Shell } from '../../../src/application/gateway/shell.ts';
import type { Heard, Transport } from '../../../src/infrastructure/outbound/engine/watched.ts';
import { openedOf } from '../../../src/infrastructure/outbound/shell/folders.ts';
import { madeBy, savingBy } from './saving.ts';

// value: the folders an address asks for, each a state of the page a person can meet.
type Asked =
    | 'accents'
    | 'busy'
    | 'copies'
    | 'faults'
    | 'inside'
    | 'kept'
    | 'macos'
    | 'missing'
    | 'others'
    | 'own'
    | 'refusing'
    | 'rights'
    | 'shared'
    | 'two';

type Source = {
    readonly expects?: string;
    readonly faults?: readonly string[];
    readonly kinds: readonly unknown[];
    readonly path?: string;
    readonly source: string;
    readonly unread?: string;
};

const HOME = '/Users/you';
const line = (said: unknown): Heard => ({ kind: 'line', line: JSON.stringify(said) });

const holding = (source: string, files: readonly (readonly [string, string, string])[]) => [
    {
        files: files.map(([name, title, summary]) => ({
            name: `@${source}/${name}`,
            summary,
            title,
        })),
        kind: 'machinefile',
    },
    { files: [{ name: `@${source}/tools`, summary: 'The tools of the team.' }], kind: 'pack' },
];

const RELEASES = [
    ['release-runner', 'Release runner', 'Build, sign and publish a release on a clean machine.'],
    ['review', 'Review', 'Read a change, run its tests and say what could break.'],
] as const;
const LATE = ['nightly', 'Nightly', 'Run the long tests while nobody works.'] as const;

const OWN: Source = { kinds: [], path: `${HOME}/.local/share/spwn/library`, source: 'yours' };
const MINE: Source = {
    ...OWN,
    kinds: holding('yours', [
        ['notes', 'Notes', 'Write and search notes with an agent, offline.'],
        ['ios-app', 'iPhone app', 'Build and test the iPhone app in Xcode.'],
    ]),
};
const TEAM: Source = {
    kinds: holding('machines', RELEASES),
    path: `${HOME}/Projects/machines`,
    source: 'machines',
};
const SUMMER: Source = {
    kinds: holding('ete-de-jean', [
        ['valise', 'Valise', 'Plan a trip and keep its papers together.'],
    ]),
    path: `${HOME}/Documents/Été de Jean`,
    source: 'ete-de-jean',
};
const TORN: Source = {
    ...TEAM,
    kinds: [
        {
            files: [
                { name: '@machines/review', summary: RELEASES[1][2], title: 'Review' },
                {
                    faults: [
                        `it cannot be read: your own rights do not let you read ${HOME}/Projects/machines/machinefiles/release-runner.yaml`,
                    ],
                    name: '@machines/release-runner',
                    summary: '',
                },
            ],
            kind: 'machinefile',
        },
    ],
};
const closed = (cause: string): Source => ({
    kinds: [],
    path: `${HOME}/Documents/lab`,
    source: 'lab',
    unread: `library.unreadable: lab: ${cause}`,
});

const INSIDE: Source = {
    faults: [
        `machinefiles/: the folder cannot be read: your own rights do not let you read ${HOME}/Projects/machines/machinefiles`,
    ],
    kinds: [],
    path: `${HOME}/Projects/machines`,
    source: 'machines',
};
const SECOND: Source = {
    expects: 'machines',
    kinds: holding('machines-2', RELEASES),
    path: `${HOME}/Documents/machines`,
    source: 'machines-2',
};

// value: what the engine writes for a refusal, line for line: specs/architecture/contracts/folders.test.ts holds its shape.
const TAKEN = JSON.stringify({
    failure: {
        code: 'library.taken',
        repair: 'give another name, or remove the source you have first with `spwn-next sources remove`',
        subject: `${HOME}/Projects/machines is open as machines`,
        type: 'refused',
        when: 'that name, or that folder, already belongs to a source of this Mac, and a source is never written over',
    },
});
const SHUT = JSON.stringify({
    failure: {
        code: 'library.unreadable',
        repair: 'check that the path exists and that you have permission to access it',
        said: `macOS does not let Spwn read ${HOME}/Documents/lab`,
        subject: `${HOME}/Documents/lab`,
        type: 'failed',
        when: 'the files of a source could not be read or written',
    },
});
const UNKEPT = JSON.stringify({
    failure: {
        code: 'library.unkept',
        repair: 'read the cause above: when the disk is full, free some space and run it again',
        said: 'the disk is full',
        subject: 'machines',
        type: 'failed',
        when: 'the memory could not keep or read the sources this Mac follows',
    },
});
const FOLDERS: Readonly<Record<Asked, readonly Source[]>> = {
    accents: [MINE, SUMMER],
    busy: [MINE, TEAM],
    copies: [MINE, TEAM, SECOND],
    inside: [MINE, INSIDE],
    faults: [MINE, TORN],
    kept: [MINE, TEAM],
    macos: [MINE, TEAM, closed(`macOS does not let Spwn read ${HOME}/Documents/lab`)],
    missing: [MINE, TEAM, closed(`${HOME}/Documents/lab is not there`)],
    others: [
        MINE,
        {
            ...closed(''),
            unread: `library.folder-foreign: lab: others can write ${HOME}/Documents/lab: run \`chmod -R go-w ${HOME}/Documents/lab\``,
        },
    ],
    own: [OWN],
    refusing: [MINE, TEAM],
    rights: [MINE, closed(`your own rights do not let you read ${HOME}/Documents/lab`)],
    shared: [MINE, { kinds: holding('machines', RELEASES), source: 'machines' }, SECOND],
    two: [MINE, TEAM],
};

const isAsked = (asked: string): asked is Asked => asked in FOLDERS;

// value: nothing was kept at the last opening, so the acts of the page reach the engine below.
const picture: Picture = {
    build: 'now',
    closing: () => () => undefined,
    keep: () => undefined,
    kept: () => undefined,
};

// value: the watch as it is asked: the reads it names, each under a key that is itself.
function keysOf(input: unknown): readonly string[] {
    const want: unknown =
        typeof input === 'object' && input !== null && 'want' in input ? input.want : [];
    return Array.isArray(want) ? want.map(String) : [];
}

type Watch = { readonly heard: (heard: Heard) => void; readonly input: unknown };

function keptIn(watches: Set<Watch>, watch: Watch): () => void {
    watches.add(watch);
    return () => {
        watches.delete(watch);
    };
}

// value: the folders once one of them gained a file: the one this window just made, or that of another editor.
function gained(sources: readonly Source[], event: Event): readonly Source[] {
    const made = madeBy(event);
    return sources.map((one) => {
        if (made === undefined) {
            return one.source === 'machines'
                ? { ...one, kinds: holding('machines', [LATE, ...RELEASES]) }
                : one;
        }
        return one.source === made.source ? { ...one, kinds: [...one.kinds, made.kind] } : one;
    });
}

// value: an engine with the folders an address asks for, which opens the folder a press of the panel chose, closes one,
// value: and tells its watch each change, as it does an edit saved in another editor (`engine-edited`).
function engineOf(asked: Asked) {
    const watches = new Set<Watch>();
    let sources = FOLDERS[asked];
    let rev = 0;
    const listed = () => ({ sources });
    const changed = (now: readonly Source[]): void => {
        sources = now;
        rev += 1;
        const told = { answer: listed(), at: Date.now(), rev, stale: false };
        for (const { heard, input } of watches) {
            const keys = keysOf(input);
            const facts = keys
                .filter((key) => key.includes('"library.list"'))
                .map((key) => ({ ...told, key }));
            heard(line({ each: { epoch: 'e1', facts, gone: [], keys, whole: false } }));
        }
    };
    globalThis.addEventListener('engine-edited', (event) => {
        changed(gained(sources, event));
    });
    const wrap =
        (transport: Transport): Transport =>
        (call, input, heard, word) => {
            if (call === 'facts.watch') {
                return keptIn(watches, { heard, input });
            }
            if (call === 'library.list') {
                heard(line({ answer: listed() }));
                return () => undefined;
            }
            if (call === 'sources.remove' && asked === 'kept') {
                heard({ kind: 'line', line: UNKEPT });
                return () => undefined;
            }
            if (call === 'sources.remove') {
                changed(sources.filter(({ source }) => source !== input.name));
                heard(line({ answer: {} }));
                return () => undefined;
            }
            return transport(call, input, heard, word);
        };
    const openFolder = (): string => {
        if (asked === 'busy') {
            return TAKEN;
        }
        if (asked === 'refusing') {
            return SHUT;
        }
        changed([...sources.filter(({ source }) => source !== TEAM.source), TEAM]);
        return JSON.stringify({ answer: { name: TEAM.source, path: TEAM.path } });
    };
    return { openFolder, wrap };
}

// value: the app of a process that holds a panel, and none of the rest a page of folders asks.
function appOf(openFolder: () => string): Shell {
    return {
        allow: () => undefined,
        app: 'Spwn',
        drawn: () => undefined,
        keep: () => undefined,
        kept: () => undefined,
        openFolder: async () => openedOf(openFolder(), 'Spwn'),
        system: 'macos',
    };
}

/** What an address that names folders has the window drawn on: the engine that reads them, and an app with a panel. */
export function folderedBy(asked: null | string, saving: null | string = null) {
    if (asked === null) {
        return { app: {}, engine: {} };
    }
    if (!isAsked(asked)) {
        throw new TypeError(`no folders are staged as ${asked}`);
    }
    const { openFolder, wrap } = engineOf(asked);
    const saved = savingBy(saving);
    return {
        app: { shell: appOf(openFolder) },
        engine: { picture, wrap: (transport: Transport) => saved(wrap(transport)) },
    };
}
