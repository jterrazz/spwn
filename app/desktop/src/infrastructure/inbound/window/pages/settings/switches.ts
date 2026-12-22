import { useCallback, useEffect, useState } from 'react';

import type { Choice, Chosen, Shell } from '../../../../../application/gateway/shell.ts';
import type { Begin } from '../../../../../application/gateway/work.ts';

// value: a switch of the page: the login item, which macOS holds, or a choice the process keeps.
export type Switched = 'login' | Choice;

export type Row = {
    readonly detail?: string;
    readonly id: Switched;
    readonly title: string;
};

export const GENERAL: readonly Row[] = [
    { detail: 'Starts without a window.', id: 'login', title: 'Open at login' },
    { detail: 'Hidden, Spwn stays in the Dock.', id: 'menu-bar', title: 'Menu bar icon' },
];

export const NOTICES: readonly Row[] = [
    { id: 'need', title: 'Something needs you' },
    { id: 'act-ended', title: 'A long action ends' },
];

const UNKEPT = 'This choice was not kept. Try again.';
const ALL: Chosen = { 'act-ended': true, 'menu-bar': true, need: true };

export type Switches = {
    readonly flip: (id: Switched) => void;
    readonly measured: (id: Switched) => boolean;
    readonly on: (id: Switched) => boolean;
};

// invariant: where a process holds the login item, Open at login says what macOS holds of it, read once and again after
// invariant: each press, and a refusal is said in the process's words with the switch left where it was; without a
// invariant: process it is held by the page alone.
function useLogin(
    shell: Shell | undefined,
    say: (said: string) => void,
    begin: Begin,
    engine: boolean,
): { readonly flip: () => void; readonly measured: boolean; readonly on: boolean } {
    const [on, setOn] = useState(shell?.login === undefined);
    const [answered, setAnswered] = useState(false);
    useEffect(() => {
        if (shell?.login === undefined || shell.permissions === undefined) {
            return;
        }
        let live = true;
        const read = shell.permissions;
        begin(async () => {
            const granted = await read();
            if (live && granted !== undefined) {
                setOn(granted.login === 'granted');
                setAnswered(true);
            }
        });
        return () => {
            live = false;
        };
    }, [begin, shell]);
    const flip = useCallback((): void => {
        const login = shell?.login;
        if (login === undefined) {
            setOn(!on);
            return;
        }
        begin(async () => {
            const switched = await login(!on);
            if (switched.state === 'refused') {
                say(switched.why);
            } else {
                setOn(switched.login === 'granted');
            }
        });
    }, [begin, on, say, shell]);
    return { flip, measured: shell?.login === undefined ? !engine : answered, on };
}

// invariant: where a process keeps the choices, each switch says what is kept, read once and again after each press,
// invariant: and a choice not kept is said with its switch left where it was.
function useChosen(
    shell: Shell | undefined,
    say: (said: string) => void,
    begin: Begin,
    engine: boolean,
): {
    readonly chosen: Chosen;
    readonly flip: (choice: Choice) => void;
    readonly measured: boolean;
} {
    const [read, setRead] = useState<Chosen>();
    const choices = shell?.choices;
    const chosen = read ?? ALL;
    useEffect(() => {
        if (choices === undefined) {
            return;
        }
        let live = true;
        begin(async () => {
            const kept = await choices.read();
            if (live) {
                setRead(kept);
            }
        });
        return () => {
            live = false;
        };
    }, [begin, choices]);
    const flip = useCallback(
        (choice: Choice): void => {
            const next = !chosen[choice];
            if (choices === undefined) {
                setRead({ ...chosen, [choice]: next });
                return;
            }
            begin(async () => {
                const kept = await choices.choose(choice, next);
                if (kept?.[choice] !== next) {
                    say(UNKEPT);
                }
                if (kept !== undefined) {
                    setRead(kept);
                }
            });
        },
        [begin, choices, chosen, say],
    );
    return { chosen, flip, measured: choices === undefined ? !engine : read !== undefined };
}

// invariant: a switch is measured only once its store answered, and on the engine source one with no store never is; an
// invariant: unmeasured switch is drawn mixed, never from the demo.
export function useSwitches(
    shell: Shell | undefined,
    say: (said: string) => void,
    begin: Begin,
    engine: boolean,
): Switches {
    const login = useLogin(shell, say, begin, engine);
    const choices = useChosen(shell, say, begin, engine);
    return {
        flip: (id) => {
            if (id === 'login') {
                login.flip();
            } else {
                choices.flip(id);
            }
        },
        measured: (id) => (id === 'login' ? login.measured : choices.measured),
        on: (id) => (id === 'login' ? login.on : choices.chosen[id]),
    };
}
