import { api } from '@spwn/core/extension/display';
import type { ListedPage, Navigation, PageRead } from '@spwn/core/extension/display';

import type { Engine, Space } from '../../../src/application/gateway/engine.ts';
import type {
    Heard,
    Transport,
    Word,
} from '../../../src/infrastructure/outbound/engine/watched.ts';

// value: the recording of the engine of this tree, written by `app/specs` from what the program answers on its wire:
// each call the desktop asks, its input, and the line the engine wrote back.
const LOADED = import.meta.glob<unknown>('../../pages/engine.json', {
    eager: true,
    import: 'default',
});

type Asking = {
    readonly call: string;
    readonly confirmed?: boolean;
    readonly input: unknown;
    readonly target?: string;
    readonly told: unknown;
    readonly typed?: string;
};

function isAsking(value: unknown): value is Asking {
    return (
        typeof value === 'object' &&
        value !== null &&
        'call' in value &&
        'input' in value &&
        'told' in value
    );
}

const ASKINGS: readonly Asking[] = Object.values(LOADED).flatMap((file) =>
    Array.isArray(file) ? file.filter(isAsking) : [],
);

// value: what the socket writes for a call the recording does not hold, as the engine refuses a call it does not know.
const UNKNOWN = {
    failure: { code: 'call.unknown', when: 'the recording holds no answer to this call' },
};

const JUDGE = 'engine.judge';

function apiOf(input: unknown): number {
    return typeof input === 'object' && input !== null && 'api' in input
        ? Number(input.api)
        : Number.NaN;
}

/** The extension API the engine of the recording spoke: the one it judged compatible. */
export const recordedAPI: number = apiOf(
    ASKINGS.find((asking) => {
        const verdict =
            typeof asking.told === 'object' && asking.told !== null && 'answer' in asking.told
                ? asking.told.answer
                : undefined;
        return (
            asking.call === JUDGE &&
            typeof verdict === 'object' &&
            verdict !== null &&
            'compatible' in verdict &&
            verdict.compatible === true
        );
    })?.input,
);

function judged(input: unknown): unknown {
    return { api: String(apiOf(input) - api + recordedAPI) };
}

// invariant: a call is answered by the line the engine wrote for the same call, input and word: what it is made on,
// invariant: the yes and the name typed; a word the recording does not hold is a call it holds no line for. The
// invariant: recording plays an engine of the API this desktop speaks: a face is judged as far from the recording's
// invariant: own API as it is from this desktop's, in the recording's own words.
function told(call: string, input: unknown, word: Word = {}): unknown {
    const asked = JSON.stringify(call === JUDGE ? judged(input) : input);
    return (
        ASKINGS.find(
            (asking) =>
                asking.call === call &&
                JSON.stringify(asking.input) === asked &&
                asking.target === word.target &&
                (asking.confirmed === true) === (word.confirmed === true) &&
                asking.typed === word.typed,
        )?.told ?? UNKNOWN
    );
}

// value: a socket that tells one thing of each call, on a turn of its own, unless the call was hung up first.
function playing(tell: (call: string, input: unknown, word?: Word) => Heard): Transport {
    return (call, input, heard, word) => {
        let hung = false;
        const said = tell(call, input, word);
        queueMicrotask(() => {
            if (!hung) {
                heard(said);
            }
        });
        return () => {
            hung = true;
        };
    };
}

function written(line: unknown): Heard {
    return { kind: 'line', line: JSON.stringify(line) };
}

/**
 * The socket of the engine of this tree, played back from its recording: each call is answered on a turn of its own
 * by the line the engine wrote for the same call and input, and a call it holds no line for is refused.
 */
export const recordedTransport: Transport = playing((call, input, word) =>
    written(told(call, input, word)),
);

/**
 * The socket of the recording, with the engine lost in the middle of every read of a page: it closes the connection
 * before it answers, while its status and its tree are answered as recorded.
 */
export const lostTransport: Transport = playing((call, input) =>
    call === 'pages.read' ? { kind: 'ended' } : written(told(call, input)),
);

/** The socket of an engine that does not run: nobody answers any call there. */
export const absentTransport: Transport = playing(() => ({
    at: '/Users/you/.local/state/spwn-next/engine.sock',
    kind: 'absent',
    said: 'No such file or directory (os error 2)',
}));

/**
 * The socket of an engine one extension API older than the desktop: its verdict is the one the engine of this tree
 * recorded for a desktop that speaks the API after its own, and it answers a page in a state this desktop does not
 * know; its status and its tree are answered as recorded.
 */
export const olderTransport: Transport = playing((call, input) => {
    if (call === JUDGE) {
        return written(told(call, { api: String(api + 1) }));
    }
    return call === 'pages.read'
        ? written({ answer: { blocks: [], state: 'drawn' } })
        : written(told(call, input));
});

// value: the button the engine hands with a tree it could not list the machines of for want of the owner's marker.
const OWNING = {
    asks: { kind: 'yes' },
    call: 'setup.own',
    kind: 'call',
    label: 'Set up this Mac',
    weight: 'primary',
} as const;

// value: the tree of the recording as the engine of a home with no marker answers it: its machines a group that says
// why, with the button that makes the marker.
function unmarkedTree(): unknown {
    const line = told('navigation.read', {});
    const tree =
        typeof line === 'object' && line !== null && 'answer' in line ? line.answer : undefined;
    return {
        answer: {
            ...(typeof tree === 'object' && tree !== null ? tree : {}),
            machine: [
                {
                    entries: [],
                    title: 'Machines',
                    unread: {
                        remedy: OWNING,
                        why: 'the machines of this account are run only in an account whose owner made the file ~/.config/spwn-next/own-machines',
                    },
                },
            ],
            places: [],
        },
    };
}

/**
 * The socket of the recording in a home with no marker: its tree says why no machine is listed, with the engine's
 * button `setup.own`, which makes the marker once the owner said yes; everything else is answered as recorded.
 */
export const unmarkedTransport: Transport = playing((call, input, word) => {
    if (call === 'navigation.read') {
        return written(unmarkedTree());
    }
    if (call === OWNING.call && word?.confirmed === true) {
        return written({ answer: { made: true, marker: '.config/spwn-next/own-machines' } });
    }
    return written(told(call, input, word));
});

// value: what stops a read of the recording: nothing, since it is given once.
const none = (): undefined => undefined;

function answered(call: string, input: unknown): unknown {
    const line = told(call, input);
    return typeof line === 'object' && line !== null && 'answer' in line ? line.answer : undefined;
}

function isNavigation(value: unknown): value is Navigation<Space> {
    return typeof value === 'object' && value !== null && 'machine' in value && 'places' in value;
}

function isListed(value: unknown): value is readonly ListedPage[] {
    return Array.isArray(value);
}

function isRead(value: unknown): value is PageRead {
    return typeof value === 'object' && value !== null && 'state' in value;
}

/**
 * The recording itself, drawn with no socket and no adapter: the engine runs, its tree, its pages and each page are
 * the answers the recording holds, given as they are. A page it holds no answer for is absent, and no call is made.
 */
export function recordingEngine(): Engine {
    return {
        act: async () =>
            await Promise.resolve({ state: 'refused', why: 'A recording makes no call.' }),
        follow: (heard) => {
            heard({ state: 'running' });
            return none;
        },
        list: (heard) => {
            const list = answered('pages.list', {});
            const pages =
                typeof list === 'object' && list !== null && 'pages' in list ? list.pages : [];
            if (isListed(pages)) {
                heard(pages);
            }
            return none;
        },
        navigate: (heard) => {
            const navigation = answered('navigation.read', {});
            if (isNavigation(navigation)) {
                heard(navigation);
            }
            return none;
        },
        plan: async () =>
            await Promise.resolve({ state: 'refused', why: 'A recording reads no plan.' }),
        read: (page, asked, heard) => {
            const read = answered('pages.read', {
                page,
                ...(asked.span === undefined ? {} : { span: asked.span }),
                ...(asked.scope === undefined ? {} : { scope: asked.scope }),
            });
            heard(isRead(read) ? read : { state: 'absent' });
            return none;
        },
    };
}
