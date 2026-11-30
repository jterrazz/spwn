import { api } from '@spwn/extension';
import type { ListedPage, Navigation, PageRead } from '@spwn/extension';

import type { Engine } from '../../../src/application/gateway/engine.ts';
import type {
    Form,
    Heard,
    Transport,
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

// value: what an act carries on the wire beyond its input, as the recording holds it: the thing it was made on, a yes
// value: as `confirmed`, a name as `typed`; a read carries none of them.
function carried(form: Form | undefined): string {
    const confirmed = form?.confirmed;
    return JSON.stringify([
        form?.target,
        confirmed?.kind === 'yes' ? true : undefined,
        confirmed?.kind === 'name' ? confirmed.name : undefined,
    ]);
}

function told(call: string, input: unknown, form?: Form): unknown {
    const asked = JSON.stringify(input);
    const wording = carried(form);
    return (
        ASKINGS.find(
            (asking) =>
                asking.call === call &&
                JSON.stringify(asking.input) === asked &&
                JSON.stringify([asking.target, asking.confirmed, asking.typed]) === wording,
        )?.told ?? UNKNOWN
    );
}

// value: a socket that tells one thing of each call, on a turn of its own, unless the call was hung up first.
function playing(tell: (call: string, input: unknown, form?: Form) => Heard): Transport {
    return (call, input, heard, form) => {
        let hung = false;
        const said = tell(call, input, form);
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
export const recordedTransport: Transport = playing((call, input, form) =>
    written(told(call, input, form)),
);

/**
 * The socket of the recording, with the engine lost in the middle of every read of a page: it closes the connection
 * before it answers, while its status and its tree are answered as recorded.
 */
export const lostTransport: Transport = playing((call, input) =>
    call === 'pages.read' ? { kind: 'ended' } : written(told(call, input)),
);

/**
 * The socket of an engine one extension API older than the desktop: its verdict is the one the engine of this tree
 * recorded for a desktop that speaks the API after its own, and it answers a page in a state this desktop does not
 * know; its status and its tree are answered as recorded.
 */
export const olderTransport: Transport = playing((call, input) => {
    if (call === 'engine.judge') {
        return written(told(call, { api: String(api + 1) }));
    }
    return call === 'pages.read'
        ? written({ answer: { blocks: [], state: 'drawn' } })
        : written(told(call, input));
});

// value: what stops a read of the recording: nothing, since it is given once.
const none = (): undefined => undefined;

function answered(call: string, input: unknown): unknown {
    const line = told(call, input);
    return typeof line === 'object' && line !== null && 'answer' in line ? line.answer : undefined;
}

function isNavigation(value: unknown): value is Navigation {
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
