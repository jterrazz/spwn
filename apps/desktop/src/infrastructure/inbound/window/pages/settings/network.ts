import type { Tone } from '@spwn/components/graphite';
import { useCallback, useEffect, useState } from 'react';

import type { Known, Network, Reached } from '../../../../../application/gateway/shell.ts';
import type { Begin } from '../../../../../application/gateway/work.ts';

// value: the row of the permissions the app learns by asking, by the name the engine and the demo each say it under.
export const LOCAL_NETWORK = 'local network';

// value: Local Network as its row draws it: what the last ask found, whether one waits for the owner's answer, the
// value: ask and the pane of System Settings, and what an earlier launch found, until this one has its own answer.
export type Asking = {
    readonly ask: () => void;
    readonly busy: boolean;
    readonly found: Reached;
    readonly known?: Known | undefined;
    readonly open: () => void;
};

// value: what the row says of an ask, by what it found: its tone, its word, and what to do in place of the reason.
export const FOUND: Readonly<
    Record<Exclude<Reached, 'untried'>, readonly [tone: Tone, word: string, does?: string]>
> = {
    allowed: ['ok', 'Allowed'],
    'not-yet': ['warn', 'Not allowed yet', 'Choose Allow in the prompt of macOS, then try again.'],
    'refused-or-unreachable': [
        'bad',
        'Not allowed',
        'Turn Spwn on in System Settings, under Privacy & Security, Local Network.',
    ],
    unread: ['off', 'Not read'],
};

// value: the presses of the row, by what the last ask found: the ask first while the prompt may still be up, System
// value: Settings first once macOS refused, since it asks once; none once it let the app through.
export const PRESSES: Readonly<Record<Reached, readonly ('ask' | 'open')[]>> = {
    allowed: [],
    'not-yet': ['ask', 'open'],
    'refused-or-unreachable': ['open', 'ask'],
    unread: ['ask'],
    untried: ['ask'],
};

export const LABELS: Readonly<Record<Reached, string>> = {
    allowed: '',
    'not-yet': 'Try again',
    'refused-or-unreachable': 'Try again',
    unread: 'Ask again',
    untried: 'Ask',
};

// invariant: the row asks by the call the Guide's step asks by, the shell's, and starts from what the last ask of this
// invariant: launch found: nothing is sent before the owner's press, since the first datagram has macOS show its
// invariant: prompt; once an ask was held, the page asks again as it opens, which raises no second prompt. None where
// invariant: no process asks.
export function useNetwork(network: Network | undefined, begin: Begin): Asking | undefined {
    const [found, setFound] = useState<Reached>(() => network?.last() ?? 'untried');
    const [known, setKnown] = useState(() => network?.known?.());
    const [busy, setBusy] = useState(false);
    const reach = useCallback(
        (pressed: boolean): void => {
            if (network === undefined) {
                return;
            }
            setBusy(pressed);
            begin(async () => {
                try {
                    setFound(await network.reach());
                    setKnown(network.known?.());
                } finally {
                    setBusy(false);
                }
            });
        },
        [begin, network],
    );
    useEffect(() => {
        const last = network?.last();
        if (last === 'not-yet' || last === 'refused-or-unreachable') {
            reach(false);
        }
    }, [network, reach]);
    const ask = useCallback((): void => {
        reach(true);
    }, [reach]);
    return network === undefined ? undefined : { ask, busy, found, known, open: network.open };
}
