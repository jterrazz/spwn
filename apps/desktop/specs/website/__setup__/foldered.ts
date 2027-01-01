import type { Picture, Shell } from '../../../src/application/gateway/shell.ts';
import type { Heard, Transport } from '../../../src/infrastructure/outbound/engine/watched.ts';
import { openedOf } from '../../../src/infrastructure/outbound/shell/folders.ts';

// value: the folders an address asks for, each a state of the page a person can meet.
type Asked = 'busy' | 'macos' | 'missing' | 'own' | 'rights' | 'two';

type Source = {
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

const RELEASES: readonly (readonly [string, string, string])[] = [
    ['release-runner', 'Release runner', 'Build, sign and publish a release on a clean machine.'],
    ['review', 'Review', 'Read a change, run its tests and say what could break.'],
];
const LATE = ['nightly', 'Nightly', 'Run the long tests while nobody works.'] as const;

const OWN: Source = { kinds: [], path: `${HOME}/.spwn/library`, source: 'yours' };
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
const closed = (cause: string): Source => ({
    kinds: [],
    path: `${HOME}/Documents/lab`,
    source: 'lab',
    unread: `library.unreadable: lab: ${cause}`,
});

const FOLDERS: Readonly<Record<Asked, readonly Source[]>> = {
    busy: [MINE, TEAM],
    macos: [MINE, TEAM, closed(`macOS does not let Spwn read ${HOME}/Documents/lab`)],
    missing: [MINE, TEAM, closed(`${HOME}/Documents/lab is not there`)],
    own: [OWN],
    rights: [MINE, closed(`your own rights do not let you read ${HOME}/Documents/lab`)],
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
    globalThis.addEventListener('engine-edited', () => {
        changed(
            sources.map((one) =>
                one.source === 'machines'
                    ? { ...one, kinds: holding('machines', [LATE, ...RELEASES]) }
                    : one,
            ),
        );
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
            if (call === 'sources.remove') {
                changed(sources.filter(({ source }) => source !== input.name));
                heard(line({ answer: {} }));
                return () => undefined;
            }
            return transport(call, input, heard, word);
        };
    const openFolder = (): string => {
        if (asked === 'busy') {
            const failure = {
                code: 'library.taken',
                subject: `${HOME}/work/machines is open as machines`,
                when: '',
            };
            return JSON.stringify({ failure });
        }
        changed([...sources.filter(({ source }) => source !== TEAM.source), TEAM]);
        return JSON.stringify({ answer: { name: TEAM.source } });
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
export function folderedBy(asked: null | string) {
    if (asked === null) {
        return { app: {}, engine: {} };
    }
    if (!isAsked(asked)) {
        throw new TypeError(`no folders are staged as ${asked}`);
    }
    const { openFolder, wrap } = engineOf(asked);
    return { app: { shell: appOf(openFolder) }, engine: { picture, wrap } };
}
