import type { Heard, Transport } from '../../../src/infrastructure/outbound/engine/watched.ts';

const line = (said: unknown): Heard => ({ kind: 'line', line: JSON.stringify(said) });

// value: a sign-in of dev to GitHub that waits at its page, as the engine feeds it.
const WAITING = {
    by: 'owner',
    call: 'accounts.sign-in',
    cancellable: true,
    id: 'sign-in-dev',
    label: 'Signing in to GitHub on dev',
    started: Date.now(),
    state: 'running',
    steps: [
        {
            name: 'wait',
            shown: { address: 'https://github.com/login/device', code: 'WDJB-MJHT' },
            state: 'running',
        },
    ],
    target: { kind: 'machine', name: 'dev' },
};

const ENDED = { ...WAITING, said: 'dev was stopped', state: 'failed', steps: [] };

// value: an act on another machine, which the feed tells when the story says so.
const NEWS = {
    ...WAITING,
    call: 'machines.start',
    id: 'start-books',
    label: 'machines.start books',
    steps: [{ name: 'start', state: 'running' }],
    target: { kind: 'machine', name: 'books' },
};

const FAILURE = {
    code: 'accounts.machine-failed',
    repair: 'check that the program of the service is installed there and answers, then run it again',
    when: "the provider's program did not answer as its entry says it does",
};

type Said = (heard: Heard) => void;

const accounts = {
    machine: 'dev',
    signins: [{ label: 'GitHub', provider: 'gh', state: 'signed-out', who: '' }],
};

const machinesOf = (dev: string) => ({
    machines: [
        { id: 'This Mac', kind: 'this-mac', name: 'This Mac', state: 'running', title: 'Mac Mini' },
        { disk: 24, id: 'dev', name: 'dev', state: dev, system: 'linux' },
    ],
});

// value: an engine whose sign-ins wait for ever at their page, until dev is stopped: a stop ends them, as the real one does.
function signing(transport: Transport): Transport {
    const feed = new Set<Said>();
    const asked = new Set<Said>();
    let dev = 'running';
    const told = (operation: unknown): void => {
        for (const one of feed) {
            one(line({ each: operation }));
        }
    };
    globalThis.addEventListener('engine-news', () => {
        told(NEWS);
    });
    globalThis.addEventListener('engine-dies', () => {
        for (const one of asked) {
            one({ kind: 'ended' });
        }
        asked.clear();
    });
    const kept = (among: Set<Said>, heard: Said) => {
        among.add(heard);
        return () => {
            among.delete(heard);
        };
    };
    const answers: Readonly<Record<string, () => unknown>> = {
        'accounts.list': () => accounts,
        'machines.list': () => machinesOf(dev),
        'machines.stop': () => {
            dev = 'stopped';
            for (const one of asked) {
                one(line({ failure: FAILURE }));
            }
            asked.clear();
            told({ ...ENDED, ended: Date.now() });
            return {};
        },
        'operations.cancel': () => ({}),
        'operations.list': () => ({ operations: asked.size > 0 ? [WAITING] : [] }),
    };
    return (call, input, heard, word) => {
        if (call === 'operations.watch') {
            return kept(feed, heard);
        }
        if (call === 'accounts.sign-in') {
            const gone = kept(asked, heard);
            heard(line({ operation: WAITING }));
            told(WAITING);
            return gone;
        }
        const answer = answers[call];
        if (answer === undefined) {
            return transport(call, input, heard, word);
        }
        heard(line({ answer: answer() }));
        return () => undefined;
    };
}

// value: nothing was kept at the last opening, so the first list is the engine's.
const picture = {
    build: 'now',
    closing: () => () => undefined,
    keep: () => undefined,
    kept: () => undefined,
};

/** What an address that asks for a sign-in has the window drawn on, its acts reaching the engine above. */
export const signingBy = (asks: boolean) => (asks ? { picture, wrap: signing } : {});
