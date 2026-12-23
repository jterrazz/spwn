import { useCallback, useEffect, useRef, useState } from 'react';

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
    readonly on: (id: Switched) => boolean;
    readonly unread: (id: Switched) => string | undefined;
};

// value: why a switch says no state: its store is being read, answered nothing that can be read, or is not there.
const READING = 'Reading its state.';
const SILENT = 'Its state could not be read. Open Settings again.';
const NO_STORE = 'Only the Spwn app can change it.';

// invariant: where a process holds the login item, Open at login says what macOS holds of it, read at the open, each time
// invariant: the window comes back to the front and after each press, and a refusal is said in the process's words with
// invariant: the switch left where it was; a read a press overtook is dropped; without a process it is held by the page
// invariant: alone.
function useLogin(
    shell: Shell | undefined,
    say: (said: string) => void,
    begin: Begin,
    engine: boolean,
): { readonly flip: () => void; readonly on: boolean; readonly unread: string | undefined } {
    const [on, setOn] = useState(shell?.login === undefined);
    const [unread, setUnread] = useState<string | undefined>(READING);
    const turn = useRef(0);
    useEffect(() => {
        const permissions = shell?.permissions;
        if (shell?.login === undefined || permissions === undefined) {
            return;
        }
        const read = (): void => {
            turn.current += 1;
            const mine = turn.current;
            begin(async () => {
                const granted = await permissions();
                const login = granted?.login ?? 'unread';
                if (mine === turn.current) {
                    setOn(login === 'granted');
                    setUnread(login === 'unread' ? SILENT : undefined);
                }
            });
        };
        read();
        const stop = shell.focused?.(read);
        return () => {
            stop?.();
            turn.current += 1;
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
            turn.current += 1;
            if (switched.state === 'refused') {
                say(switched.why);
            } else {
                setOn(switched.login === 'granted');
            }
        });
    }, [begin, on, say, shell]);
    if (shell?.login === undefined) {
        return { flip, on, unread: engine ? NO_STORE : undefined };
    }
    return { flip, on, unread: shell.permissions === undefined ? SILENT : unread };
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
    readonly unread: string | undefined;
} {
    const [read, setRead] = useState<Chosen>();
    const [unread, setUnread] = useState<string | undefined>(READING);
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
                setUnread(kept === undefined ? SILENT : undefined);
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
    if (choices === undefined) {
        return { chosen, flip, unread: engine ? NO_STORE : undefined };
    }
    return { chosen, flip, unread };
}

// invariant: a switch says a state only once its store answered, and on the engine source one with no store never does;
// invariant: one that says none is drawn mixed, never from the demo, and says why.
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
        on: (id) => (id === 'login' ? login.on : choices.chosen[id]),
        unread: (id) => (id === 'login' ? login.unread : choices.unread),
    };
}
