import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';

import type { Act, Ask, Opens } from '../../../../application/fleet/acts.ts';
import type { Answer, Fleet } from '../../../../application/fleet/gateway.ts';
import { knowing } from '../../../../application/fleet/known.ts';
import type { Call, LibraryEntry } from '../../../../application/fleet/model.ts';
import type { Begin } from '../../../../application/gateway/work.ts';
import { working } from '../../../../application/gateway/work.ts';
import { usePerform } from '../parts/review.ts';
import { returned } from '../shell/holding.ts';
import type { Changing } from './change.tsx';
import { opened, openerNow, pressing } from './focus.ts';
import type { Doing } from './items.ts';
import { MENU_WIDTH } from './menu.tsx';
import { useQuestions } from './questions.ts';
import type { Around } from './read.ts';
import type { SignInAt } from './signin.ts';
import type { Spawn } from './spawning.ts';
import { fitOf, hereIn, reachable, spawnable } from './spawning.ts';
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

export type Opening = {
    readonly machinefile?: string;
    readonly name?: string;
    readonly on?: string;
};

export type Layer =
    | {
          readonly act: Act;
          readonly kind: 'confirm';
          // value: what it asks is still read, and cannot be answered yet.
          readonly reading?: boolean;
          readonly settle: (answer: Answer | undefined) => void;
          // value: the question it is, kept from its reading to its answer.
          readonly turn?: number;
      }
    | { readonly at: SignInAt; readonly kind: 'signin' }
    | { readonly changing: Changing; readonly kind: 'machinefile' }
    | { readonly kind: 'pair' }
    | { readonly kind: 'quit'; readonly running: readonly string[] }
    | { readonly kind: 'rename'; readonly machine: string }
    | { readonly kind: 'spawn'; readonly spawn: Spawn }
    | { readonly kind: 'upkeep'; readonly upkeep: Upkeeping };

export type MenuAt = { readonly target: string; readonly x: number; readonly y: number };

export type Layering = {
    readonly blocked: () => boolean;
    readonly close: () => void;
    readonly layer: Layer | null;
    readonly menued: MenuAt | null;
    readonly now: () => Layer | null;
    readonly opener: RefObject<HTMLElement | null>;
    readonly remember: (trigger?: HTMLElement) => void;
    readonly setMenued: (menued: MenuAt | null) => void;
    readonly shown: (next: Layer | null, owner?: symbol) => boolean;
};

function ownerOf(layer: Layer | null): symbol | undefined {
    return layer?.kind === 'spawn' ? layer.spawn.request : undefined;
}

// invariant: the pending request alone may replace or close its sheet, even before React renders the change.
export function useLayering(): Layering {
    const pressed = useRef<HTMLElement | null>(null);
    useEffect(() => pressing(pressed), []);
    const [layer, setLayer] = useState<Layer | null>(null);
    const [menued, setMenu] = useState<MenuAt | null>(null);
    const opener = useRef<HTMLElement | null>(null);
    const showing = useRef<Layer | null>(null);
    const now = useCallback(() => showing.current, []);
    const blocked = useCallback(() => ownerOf(showing.current) !== undefined, []);
    const setMenued = useCallback(
        (menu: MenuAt | null) => {
            if (!blocked()) {
                setMenu(menu);
            }
        },
        [blocked],
    );
    const remember = useCallback(
        (trigger?: HTMLElement): void => {
            if (blocked()) {
                return;
            }
            const from = trigger ?? openerNow(pressed.current);
            // invariant: opened from nowhere, it owes the focus to the title, not to what opened the last one.
            const nowhere = showing.current === null && document.activeElement === document.body;
            if (from !== null || nowhere) {
                opener.current = from;
            }
        },
        [blocked],
    );
    const shown = useCallback((next: Layer | null, owner?: symbol): boolean => {
        const before = showing.current;
        if (ownerOf(before) !== owner) {
            if (next?.kind === 'confirm') {
                next.settle(undefined);
            }
            return false;
        }
        if (before?.kind === 'confirm' && before !== next) {
            before.settle(undefined);
        }
        showing.current = next;
        setLayer(next);
        setMenu(null);
        return true;
    }, []);
    const close = useCallback((): void => {
        if (shown(null)) {
            returned(opener.current);
        }
    }, [shown]);
    return { blocked, close, layer, menued, now, opener, remember, setMenued, shown };
}

export type Acting = {
    readonly ask: Ask;
    readonly begin: Begin;
    readonly opens: Opens;
    readonly perform: (call: Call) => void;
};

// value: what an act became, read aloud, or drawn until it is dismissed.
type Saying = {
    readonly announce: (said: string) => void;
    readonly report: (said: string) => void;
};

// invariant: the overlays are the window's Ask: an act that changes something runs only on the owner's yes, and what it
// invariant: became is said in the live region, a refusal included.
export function useActing(
    fleet: Fleet,
    around: RefObject<Around>,
    layering: Layering,
    { announce, report }: Saying,
): Acting & { readonly fleet: Fleet } {
    const { opens, shows } = useQuestions(layering);
    const { ask, run } = useMemo(
        () =>
            knowing({
                ask: shows,
                opens,
                source: fleet,
                tell: report,
                view: () => around.current.view,
            }),
        [around, fleet, opens, report, shows],
    );
    const { begin } = useMemo(
        () =>
            working((error) => {
                announce(error instanceof Error ? error.message : String(error));
            }),
        [announce],
    );
    const asking = useMemo(() => ({ ...fleet, run }), [fleet, run]);
    const perform = usePerform({ announce, ask, begin, fleet: asking, opens }, around);
    return { ask, begin, fleet: asking, opens, perform };
}

// value: the spawn sheet as it opens: on the entry asked, else the first image on this Mac that fits, which downloads
// value: nothing, else the first that fits; on the device asked or the one
// value: it fits on; a Machinefile or a device left empty while nothing can be spawned or no device answers, which the
// value: sheet says in words.
function entryOf(view: Around['view'], asked: string | undefined): LibraryEntry | undefined {
    const files = spawnable(view);
    return (
        files.find((one) => one.id === asked) ??
        hereIn(view) ??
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

export function spawnOf(around: Pick<Around, 'view'>, from: Opening = {}): Spawn {
    const { view } = around;
    const carried = from.name !== undefined && from.machinefile === undefined;
    const entry = carried ? undefined : entryOf(view, from.machinefile);
    return {
        count: 1,
        device: deviceOf(view, entry, from.on),
        request: undefined,
        machinefile: entry?.id ?? '',
        name: from.name ?? '',
        ...(carried ? { carried } : from.machinefile === undefined ? { proposed: true } : {}),
    };
}

function menuPosition(target: string, trigger: HTMLElement): MenuAt {
    const box = trigger.getBoundingClientRect();
    return { target, x: Math.max(8, box.right - MENU_WIDTH), y: box.bottom + 4 };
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
                setMenued(menuPosition(target, trigger));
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
            } else if (what.kind === 'go' && shown(null)) {
                opened(what.route);
            } else if (what.kind === 'pair' || what.kind === 'rename') {
                remember();
                shown(what);
            } else if (what.kind === 'spawn') {
                overlays.spawn(what);
            }
        },
        [acting, overlays, remember, shown],
    );
    return { doing, overlays };
}
