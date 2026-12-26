import type { Picture } from '../../../src/application/gateway/shell.ts';
import type { Heard, Transport } from '../../../src/infrastructure/outbound/engine/watched.ts';

// value: what a story has the engine do, each an event of the page: list its machines, end an act, end, come back, and
// value: feed the start of Books, labelled as the engine labels an act it has no words for, then its end.
type Doing = 'acted' | 'back' | 'began' | 'cut' | 'ended' | 'listed';

const SERVED = new Set(['facts.watch', 'machines.list', 'machines.start', 'operations.watch']);
const AWAY: Heard = { at: '/example/engine.sock', kind: 'absent', said: 'no' };
const HOUR = 3_600_000;
const line = (said: unknown): Heard => ({ kind: 'line', line: JSON.stringify(said) });

// value: the list this Mac kept an hour ago: three machines, of which Books is stopped.
const LISTED = {
    machines: [
        { id: 'This Mac', kind: 'this-mac', name: 'This Mac', state: 'running', title: 'Mac Mini' },
        { disk: 24, id: 'dev', name: 'dev', state: 'running', system: 'linux' },
        { disk: 48, id: 'ios-build', name: 'ios-build', state: 'running', system: 'macos' },
        { disk: 12, id: 'books', name: 'books', state: 'stopped', system: 'linux' },
    ],
};

const STARTING = {
    by: 'owner',
    call: 'machines.start',
    cancellable: true,
    id: 'start-books',
    label: 'machines.start books',
    started: Date.now(),
    state: 'running',
    steps: [{ name: 'wait for another act: Stopping dev', state: 'running' }],
    target: { kind: 'machine', name: 'books' },
};

// value: the picture kept by the build that opens now, or by another one.
function pictureOf(other: boolean): Picture {
    const text = JSON.stringify({
        at: Date.now() - HOUR,
        build: other ? 'before' : 'now',
        ...LISTED,
    });
    return {
        build: 'now',
        closing: () => () => undefined,
        keep: () => undefined,
        kept: () => text,
    };
}

function heed(does: Readonly<Record<Doing, () => void>>): void {
    for (const [name, act] of Object.entries(does)) {
        globalThis.addEventListener(`engine-${name}`, act);
    }
}

type Asked = {
    readonly call: string;
    readonly heard: (heard: Heard) => void;
    readonly input: unknown;
};

// value: the reads a watch names, each under a key that is itself, and the one of the machines among them.
function keysOf(input: unknown): { readonly keys: readonly string[]; readonly machines: string } {
    const want: unknown =
        typeof input === 'object' && input !== null && 'want' in input ? input.want : [];
    const keys = Array.isArray(want) ? want.map(String) : [];
    return { keys, machines: keys.find((one) => one.includes('"machines.list"')) ?? 'machines' };
}

// value: the first message of a watch that tells the machines alone.
function toldOf(input: unknown, listed: { answer: unknown; at: number; rev: number }): unknown {
    const { keys, machines } = keysOf(input);
    const fact = { ...listed, key: machines, stale: false };
    return { each: { epoch: 'e1', facts: [fact], gone: [], keys, whole: false } };
}

// value: no engine answers a call.
function absent(heard: Asked['heard']): () => void {
    queueMicrotask(() => {
        heard(AWAY);
    });
    return () => undefined;
}

// value: what the feed of acts tells when the start of Books begins and when it ends.
const fed = (tell: (call: string, said: () => unknown, ends: boolean) => void) => ({
    began: () => {
        tell('operations.watch', () => ({ each: STARTING }), false);
    },
    ended: () => {
        const ended = { ...STARTING, ended: Date.now(), state: 'done', steps: [] };
        tell('operations.watch', () => ({ each: ended }), false);
    },
});

// value: an engine that lists its machines when the story says so, with no Books on it when it is `gone`.
function watched(gone: boolean): (transport: Transport) => Transport {
    const open = new Set<Asked>();
    let books = gone ? undefined : 'stopped';
    let away = false;
    let rev = 0;
    const list = () => ({
        machines: LISTED.machines.flatMap((one) =>
            one.id === 'books' ? (books === undefined ? [] : [{ ...one, state: books }]) : [one],
        ),
    });
    const tell = (call: string, said: (asked: Asked) => unknown, ends = true): void => {
        for (const one of [...open].filter((asked) => asked.call === call)) {
            if (ends) {
                open.delete(one);
            }
            one.heard(line(said(one)));
        }
    };
    heed({
        ...fed(tell),
        acted: () => {
            books = 'running';
            tell('machines.start', () => ({ answer: {} }));
        },
        back: () => {
            away = false;
        },
        cut: () => {
            away = true;
            delete document.documentElement.dataset.asked;
            const all = [...open];
            open.clear();
            for (const one of all) {
                one.heard(AWAY);
            }
        },
        listed: () => {
            rev += 1;
            tell('machines.list', () => ({ answer: list() }));
            const now = { answer: list(), at: Date.now(), rev };
            tell('facts.watch', ({ input }) => toldOf(input, now), false);
        },
    });
    return (transport) => (call, input, heard, word) => {
        if (away) {
            return absent(heard);
        }
        if (!SERVED.has(call)) {
            return transport(call, input, heard, word);
        }
        const asked = { call, heard, input };
        open.add(asked);
        if (call === 'facts.watch') {
            document.documentElement.dataset.asked = '';
        }
        return () => {
            open.delete(asked);
        };
    };
}

/** What an address that names a kept list has the window draw first, and the engine that answers it after. */
export const keptBy = (kept: null | string) =>
    kept === null ? {} : { picture: pictureOf(kept === 'other'), wrap: watched(kept === 'gone') };
