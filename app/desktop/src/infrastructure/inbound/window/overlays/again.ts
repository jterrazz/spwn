import { useEffect, useRef, useState } from 'react';

import type { Machine } from '../../../../application/fleet/model.ts';
import { unreadAgain } from '../../../../application/fleet/setup.ts';
import { lookedAgain } from '../../../../application/fleet/stage.ts';
import type { Setup } from '../../../../application/fleet/stage.ts';
import { usePage } from '../shell/context.tsx';
import { checking } from './next.ts';
import type { Again } from './signins.tsx';
import type { Turns } from './turns.ts';

export type Looking = {
    readonly machine: Machine;
    readonly setup: Setup;
    readonly step: (value: Setup) => void;
    readonly turns: Turns;
};

// invariant: a return is looked at once: the window back in front while a sign-in is awaited, or the page opened again
// invariant: while one is, or while something else needed its owner. Nothing looks by itself.
function useReturns({ awaited = [], other }: Setup, run: () => void): void {
    const { shell } = usePage();
    const latest = useRef(run);
    const reopened = useRef(awaited.length > 0 || other !== undefined);
    useEffect(() => {
        latest.current = run;
    });
    useEffect(() => {
        if (reopened.current) {
            latest.current();
        }
    }, []);
    const focused = shell?.focused;
    const waiting = awaited.length > 0;
    useEffect(
        () =>
            waiting
                ? focused?.(() => {
                      latest.current();
                  })
                : undefined,
        [focused, waiting],
    );
}

// invariant: a page looks once at a time. A look asked for meanwhile is taken once, after the one that runs, unless the
// invariant: page is closed by then.
export function useAgain(props: Looking): Again & { readonly leave: () => void } {
    const { begin, fleet } = usePage();
    const [busy, setBusy] = useState(false);
    const [tried, setTried] = useState(false);
    const [lost, setLost] = useState(false);
    const latest = useRef(props);
    const looks = useRef({ closed: false, more: false, runs: false });
    useEffect(() => {
        latest.current = props;
    });
    useEffect(() => {
        const { current } = looks;
        current.closed = false;
        return () => {
            current.closed = true;
        };
    }, []);
    const read = async (): Promise<void> => {
        const { machine, turns } = latest.current;
        const { id } = machine;
        const turn = turns.next(id);
        const old = await unreadAgain(fleet);
        const ran = old
            ? undefined
            : await fleet.run(checking(id), { kind: 'yes' }, undefined, () => undefined);
        if (!turns.last(id, turn)) {
            return;
        }
        const { setup, step } = latest.current;
        const next = ran && lookedAgain(ran, id, setup);
        setLost(next === undefined);
        setTried(next !== undefined);
        if (next !== undefined) {
            step(next);
        }
    };
    const run = (): void => {
        const { current } = looks;
        current.more = current.runs;
        if (current.runs) {
            return;
        }
        current.runs = true;
        setBusy(true);
        begin(async () => {
            try {
                do {
                    current.more = false;
                    await read();
                } while (current.more && !current.closed);
            } finally {
                current.runs = false;
                setBusy(false);
            }
        });
    };
    useReturns(props.setup, run);
    const write = (change: Pick<Setup, 'awaited' | 'left'>): number => {
        const { machine, setup, step, turns } = latest.current;
        const turn = turns.next(machine.id);
        step({ ...setup, ...change });
        return turn;
    };
    // invariant: a sign-in that did not open is awaited no more, unless something was asked since.
    const awaits = (name: string): (() => void) => {
        const { awaited = [] } = latest.current.setup;
        const turn = write({ awaited: [...new Set([...awaited, name])] });
        return () => {
            const { machine, turns } = latest.current;
            if (turns.last(machine.id, turn)) {
                write({ awaited: awaited.filter((one) => one !== name) });
            }
        };
    };
    const leave = (): void => {
        write({ left: true });
    };
    return { awaits, busy, leave, lost, run, tried };
}
