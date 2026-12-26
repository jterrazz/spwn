import type {
    Heard,
    Timer,
    Transport,
} from '../../../src/infrastructure/outbound/engine/watched.ts';

type Wrap = (transport: Transport) => Transport;

const LINES = 1000;
const MINUTE = 60_000;

// value: what an engine in use wrote down: long runs of one act, among them others, on a few machines.
const RUN = [
    ...Array.from({ length: 9 }, () => 'operations.cancel'),
    'machines.start',
    'machines.start',
    'machinefile.apply',
    'machines.stop',
    'accounts.sign-in',
    'machines.delete',
    'machines.create',
];

const lines = (now: number) =>
    Array.from({ length: LINES }, (_, at) => {
        const call = RUN[at % RUN.length] ?? 'machines.start';
        return {
            actor: 'you',
            at: new Date(now - at * 7 * MINUTE).toISOString(),
            call,
            outcome: 'done',
            output: `the act ${String(at)} ended as asked`,
            took: 900 + at,
            ...(call === 'operations.cancel' ? {} : { target: at % 3 === 0 ? 'books' : 'dev' }),
        };
    });

// value: an engine in use for months: its journal holds a thousand lines.
const long: Wrap = (transport) => (call, input, heard, word) => {
    if (call !== 'journal.show') {
        return transport(call, input, heard, word);
    }
    const answer = { lines: lines(Date.now()) };
    heard({ kind: 'line', line: JSON.stringify({ answer }) });
    return () => undefined;
};

// value: an engine whose every word comes `ms` later, as one asked over a socket on a busy Mac.
const late =
    (ms: number, timer: Timer): Wrap =>
    (transport) =>
    (call, input, heard, word) => {
        const waits = new Set<() => void>();
        const stop = transport(
            call,
            input,
            (said: Heard) => {
                const over = timer.after(ms, () => {
                    waits.delete(over);
                    heard(said);
                });
                waits.add(over);
            },
            word,
        );
        return () => {
            for (const one of waits) {
                one();
            }
            stop();
        };
    };

/** The engine of a story as an address loads it: `long`, a journal of a thousand lines, and `late=<ms>`, slow words. */
export function loadedBy(asked: URLSearchParams, timer: Timer, inner: Wrap): Wrap {
    const ms = Number(asked.get('late') ?? 0);
    return (transport) => {
        const told = inner(transport);
        const full = asked.has('long') ? long(told) : told;
        return ms > 0 ? late(ms, timer)(full) : full;
    };
}
