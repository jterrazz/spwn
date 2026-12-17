import { useCallback, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';

import type { Act, Ask } from '../../../../application/fleet/acts.ts';
import type { Answer, Fleet } from '../../../../application/fleet/gateway.ts';
import type { Call, LibraryEntry } from '../../../../application/fleet/model.ts';
import { reviewed } from '../../../../application/fleet/reviewed.ts';
import type { Begin } from '../../../../application/gateway/work.ts';
import { working } from '../../../../application/gateway/work.ts';
import type { Changing } from './change.tsx';
import { opened, openerNow, returned } from './focus.ts';
import type { Doing } from './items.ts';
import { MENU_WIDTH } from './menu.tsx';
import type { Around } from './read.ts';
import type { Spawn } from './spawning.ts';
import { fitOf, reachable, spawnable } from './spawning.ts';
import type { Upkeeping } from './upkeep.tsx';

// value: what a page or the shell opens through the overlays: the ⋯ menu of a machine or a device under its trigger,
// value: the spawn sheet (on a Machinefile, a device), the pairing sheet, the
// value: Machinefile change of a machine, the upkeep time, the palette, and a toast; the question of a quit that waits
// value: is a layer too, which only the shell's Quit opens. A sheet is handed the element
// value: that opened it when there is one, to give the focus back there; else the one focused when it opened.
export type Overlays = {
    readonly machinefile: (machine: string, trigger?: HTMLElement) => void;
    readonly menu: (target: string, trigger: HTMLElement) => void;
    readonly pair: () => void;
    readonly palette: () => void;
    readonly spawn: (from?: Opening, trigger?: HTMLElement) => void;
    readonly toast: (said: string) => void;
    readonly upkeep: (trigger?: HTMLElement) => void;
};

export type Opening = { readonly machinefile?: string; readonly on?: string };

export type Layer =
    | {
          readonly act: Act;
          readonly kind: 'confirm';
          readonly settle: (answer: Answer | undefined) => void;
      }
    | { readonly changing: Changing; readonly kind: 'machinefile' }
    | { readonly kind: 'pair' }
    | { readonly kind: 'quit'; readonly running: readonly string[] }
    | { readonly kind: 'spawn'; readonly spawn: Spawn }
    | { readonly kind: 'upkeep'; readonly upkeep: Upkeeping };

export type MenuAt = { readonly target: string; readonly x: number; readonly y: number };

export type Layering = {
    readonly close: () => void;
    readonly layer: Layer | null;
    readonly menued: MenuAt | null;
    readonly opener: RefObject<HTMLElement | null>;
    readonly remember: (trigger?: HTMLElement) => void;
    readonly setMenued: (menued: MenuAt | null) => void;
    readonly shown: (next: Layer | null) => void;
};

// invariant: one sheet is open at a time; a sheet that replaces a confirmation answers that one as cancelled, and a
// invariant: closed sheet gives the focus back to what opened it.
export function useLayering(): Layering {
    const [layer, setLayer] = useState<Layer | null>(null);
    const [menued, setMenued] = useState<MenuAt | null>(null);
    const opener = useRef<HTMLElement | null>(null);
    const showing = useRef<Layer | null>(null);
    const remember = useCallback((trigger?: HTMLElement): void => {
        const now = trigger ?? openerNow();
        if (now !== null) {
            opener.current = now;
        }
    }, []);
    const shown = useCallback((next: Layer | null): void => {
        const before = showing.current;
        if (before?.kind === 'confirm' && before !== next) {
            before.settle(undefined);
        }
        showing.current = next;
        setLayer(next);
        setMenued(null);
    }, []);
    const close = useCallback((): void => {
        shown(null);
        returned(opener.current);
    }, [shown]);
    return { close, layer, menued, opener, remember, setMenued, shown };
}

export type Acting = {
    readonly ask: Ask;
    readonly begin: Begin;
    readonly perform: (call: Call) => void;
};

// invariant: the overlays are the window's Ask: an act runs only on the owner's yes, and what it became is said in
// invariant: the live region, a refusal included.
export function useActing(
    fleet: Fleet,
    around: RefObject<Around>,
    layering: Layering,
    announce: (said: string) => void,
): Acting {
    const { remember, shown } = layering;
    const ask = useCallback<Ask>(
        async (act) =>
            await new Promise<Answer | undefined>((resolve) => {
                remember();
                shown({ act, kind: 'confirm', settle: resolve });
            }),
        [remember, shown],
    );
    const { begin } = useMemo(
        () =>
            working((error) => {
                announce(error instanceof Error ? error.message : String(error));
            }),
        [announce],
    );
    const perform = useCallback(
        (call: Call): void => {
            begin(async () => {
                const act = await reviewed(call, around.current.view, fleet);
                if (act === undefined) {
                    announce('Nothing to apply');
                    return;
                }
                const answer = await ask(act);
                if (answer !== undefined) {
                    const ran = await fleet.run(act.call, answer);
                    announce(ran.said);
                }
            });
        },
        [ask, begin, fleet, announce, around],
    );
    return { ask, begin, perform };
}

// value: the spawn sheet as it opens: on the Machinefile asked or the first that fits, on the device asked or the one
// value: it fits on; a Machinefile or a device left empty while nothing can be spawned or no device answers, which the
// value: sheet says in words.
function entryOf(view: Around['view'], asked: string | undefined): LibraryEntry | undefined {
    const files = spawnable(view);
    return (
        files.find((one) => one.id === asked) ??
        files.find((one) => fitOf(view, one)?.fits === true) ??
        files[0]
    );
}

function deviceOf(
    view: Around['view'],
    entry: LibraryEntry | undefined,
    asked: string | undefined,
): string {
    const fit = entry === undefined ? undefined : fitOf(view, entry);
    const devices = reachable(view);
    return (
        devices.find((one) => one.id === asked)?.id ??
        (fit?.fits === true ? fit.device : undefined) ??
        devices[0]?.id ??
        ''
    );
}

export function spawnOf(around: Pick<Around, 'view'>, from?: Opening): Spawn {
    const { view } = around;
    const entry = entryOf(view, from?.machinefile);
    return {
        count: 1,
        device: deviceOf(view, entry, from?.on),
        going: false,
        machinefile: entry?.id ?? '',
        name: '',
        who: 'you',
    };
}

export type Opener = { readonly doing: (what: Doing) => void; readonly overlays: Overlays };

export function useOpener(
    around: RefObject<Around>,
    layering: Layering,
    acting: Acting,
    loose: {
        readonly again: () => void;
        readonly palette: () => void;
        readonly toast: (said: string) => void;
    },
): Opener {
    const { remember, setMenued, shown } = layering;
    const overlays = useMemo<Overlays>(
        () => ({
            machinefile: (machine, trigger) => {
                remember(trigger);
                shown({ changing: { machine }, kind: 'machinefile' });
            },
            menu: (target, trigger) => {
                remember(trigger);
                const box = trigger.getBoundingClientRect();
                setMenued({ target, x: Math.max(8, box.right - MENU_WIDTH), y: box.bottom + 4 });
            },
            pair: () => {
                remember();
                shown({ kind: 'pair' });
            },
            palette: loose.palette,
            spawn: (from, trigger) => {
                if (around.current.view.library.length === 0) {
                    loose.again();
                }
                remember(trigger);
                shown({ kind: 'spawn', spawn: spawnOf(around.current, from) });
            },
            toast: loose.toast,
            upkeep: (trigger) => {
                remember(trigger);
                const now = around.current.rules?.upkeep;
                shown({ kind: 'upkeep', upkeep: now === undefined ? {} : { at: now, now } });
            },
        }),
        [remember, shown, setMenued, around, loose.again, loose.palette, loose.toast],
    );
    const doing = useCallback(
        (what: Doing): void => {
            if (what.kind === 'act') {
                acting.perform(what.call);
            } else if (what.kind === 'go') {
                shown(null);
                opened(what.route);
            } else if (what.kind === 'pair') {
                overlays.pair();
            } else {
                overlays.spawn(what);
            }
        },
        [acting, overlays, shown],
    );
    return { doing, overlays };
}
