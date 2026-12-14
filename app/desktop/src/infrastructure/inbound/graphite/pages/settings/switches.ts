import { useCallback, useEffect, useState } from 'react';

import type { Shell } from '../../../../../application/gateway/shell.ts';
import type { Begin } from '../../../../../application/gateway/work.ts';

// value: the switches of the Spwn section, in the order the page draws them; the first is the one the app's login item
// value: answers, the others are the app's own.
export const SWITCHES = [
    ['Open at login', 'Starts in the menu bar, without a window.'],
    ['Show in the menu bar', 'The mark, with a dot when something needs you.'],
    ['Tell me when a long action ends', 'Longer than 30 s.'],
    ['Tell me when something needs me', 'One notice per new need.'],
] as const;

export type Switches = {
    readonly flip: (at: number) => void;
    readonly measured: (at: number) => boolean;
    readonly on: readonly boolean[];
};

// invariant: where a process holds the login item, Open at login says what macOS holds of it, read once and again after
// invariant: each press, and a refusal is said in the process's words with the switch left where it was; the other
// invariant: switches, and the login without a process, are held by the page alone.
export function useSwitches(
    shell: Shell | undefined,
    say: (said: string) => void,
    begin: Begin,
    engine: boolean,
): Switches {
    const [on, setOn] = useState<readonly boolean[]>(
        SWITCHES.map((_, at) => at !== 0 || shell?.login === undefined),
    );
    const [answered, setAnswered] = useState(false);
    const set = useCallback((at: number, value: boolean): void => {
        setOn((was) => was.map((one, each) => (each === at ? value : one)));
    }, []);
    useEffect(() => {
        if (shell?.login === undefined || shell.permissions === undefined) {
            return;
        }
        let live = true;
        const read = shell.permissions;
        begin(async () => {
            const granted = await read();
            if (live && granted !== undefined) {
                set(0, granted.login === 'granted');
                setAnswered(true);
            }
        });
        return () => {
            live = false;
        };
    }, [begin, shell, set]);
    const flip = useCallback(
        (at: number): void => {
            const next = on[at] !== true;
            const login = shell?.login;
            if (at !== 0 || login === undefined) {
                set(at, next);
                return;
            }
            begin(async () => {
                const switched = await login(next);
                if (switched.state === 'refused') {
                    say(switched.why);
                } else {
                    set(0, switched.login === 'granted');
                }
            });
        },
        [begin, on, say, set, shell],
    );
    // invariant: Open at login is measured only once the shell's permissions answered, and on the engine source no store
    // invariant: answers the three app switches; an unmeasured switch is drawn mixed, never from the demo.
    const measured = useCallback(
        (at: number): boolean => (at === 0 && shell?.login !== undefined ? answered : !engine),
        [answered, engine, shell],
    );
    return { flip, measured, on };
}
