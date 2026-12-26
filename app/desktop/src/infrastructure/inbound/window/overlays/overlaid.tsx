import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useReducer,
    useRef,
    useState,
} from 'react';
import type { ReactElement, ReactNode, RefObject } from 'react';

import type { Fleet } from '../../../../application/fleet/gateway.ts';
import { placed } from '../../../../application/fleet/viewed.ts';
import type { Shell } from '../../../../application/gateway/shell.ts';
import { parsed } from '../../../../application/routes/route.ts';
import { Opening } from '../pages/machine/openers.tsx';
import { Withdrawing } from '../parts/refused.tsx';
import { TriesGiven } from '../parts/tries.ts';
import { Composed } from '../shell/composed.tsx';
import { returned } from '../shell/holding.ts';
import type { PageModule, TabModule } from '../shell/modules.ts';
import { useVoice } from '../shell/voice.ts';
import { useCopy } from './copy.ts';
import { grownFrom } from './focus.ts';
import { foundIn, verbOn } from './found.ts';
import type { Layering, MenuAt, Overlays } from './held.ts';
import { useActing, useLayering, useOpener } from './held.ts';
import type { Doing } from './items.ts';
import { menuOf } from './items.ts';
import { JourneyGiven, makingIn, useJourneys } from './journey.tsx';
import { Layered } from './layered.tsx';
import { Menu } from './menu.tsx';
import { Palette } from './palette.tsx';
import { runningIn, useQuitting } from './quitting.tsx';
import type { Around } from './read.ts';
import { useAround } from './read.ts';
import { useResults } from './results.tsx';
import { useSignIns } from './signin.ts';
import { useOpeners } from './terminal.tsx';
import { Toasts, useToasts } from './toasts.tsx';
import { useTries } from './tries.ts';

import sheet from './overlays.css?inline';

export const OverlaysGiven = createContext<null | Overlays>(null);

// invariant: a page or a tab opens an overlay only through the overlays the window holds, never outside them.
export function useOverlays(): Overlays {
    const overlays = useContext(OverlaysGiven);
    if (overlays === null) {
        throw new Error('an overlay of the window is opened inside its overlays');
    }
    return overlays;
}

function here(): string | undefined {
    const { route } = parsed(globalThis.location.hash);
    return route.page === 'machine' ? route.machine : undefined;
}

// value: the machine whose page is open, followed as the address moves.
function useHere(): string | undefined {
    const [open, setOpen] = useState(here);
    useEffect(() => {
        const moved = (): void => {
            setOpen(here());
        };
        globalThis.addEventListener('hashchange', moved);
        return () => {
            globalThis.removeEventListener('hashchange', moved);
        };
    }, []);
    return open;
}

function useLatest(around: Around): RefObject<Around> {
    const latest = useRef(around);
    latest.current = around;
    return latest;
}

function usePaletted({
    blocked,
    opener,
    remember,
}: Layering): readonly [boolean, () => void, () => void] {
    const [paletted, setPaletted] = useState(false);
    const toggle = useCallback((): void => {
        if (blocked()) {
            return;
        }
        setPaletted((open) => {
            if (open) {
                returned(opener.current);
                return false;
            }
            remember();
            return true;
        });
    }, [blocked, opener, remember]);
    const shut = useCallback((): void => {
        setPaletted(false);
    }, []);
    return [paletted, toggle, shut];
}

type Acted = { readonly around: Around; readonly doing: (what: Doing) => void };

function Menued({
    around,
    doing,
    layering,
    menued,
}: Acted & { readonly layering: Layering; readonly menued: MenuAt }): ReactElement {
    const { opener, setMenued } = layering;
    const target = placed(around.view, menued.target);
    return (
        <Menu
            choose={(item) => {
                setMenued(null);
                doing(item.doing);
            }}
            close={() => {
                setMenued(null);
                returned(opener.current);
            }}
            items={menuOf(around.view, menued.target, around.source)}
            name={target.machine?.name ?? target.device?.name ?? menued.target}
            x={menued.x}
            y={menued.y}
        />
    );
}

function Paletted({
    around,
    doing,
    opener,
    shut,
}: Acted & {
    readonly opener: RefObject<HTMLElement | null>;
    readonly shut: () => void;
}): ReactElement {
    return (
        <Palette
            close={() => {
                shut();
                returned(opener.current);
            }}
            find={(query) => foundIn(around.view, around.needs, query, here())}
            run={(found, verb) => {
                shut();
                const mine =
                    verb && found.machine !== undefined
                        ? verbOn(around.view, found.machine)
                        : undefined;
                doing(mine ?? found.doing);
            }}
        />
    );
}

// value: where the raised layers are drawn; a sheet or a menu that opens there grows from what opened it.
function useGrown(layering: Layering): RefObject<HTMLDivElement | null> {
    const ovl = useRef<HTMLDivElement>(null);
    const { layer, menued, opener } = layering;
    useEffect(() => {
        grownFrom(opener.current, ovl.current?.querySelector('.sheet, .mmenu') ?? null);
    }, [layer, menued, opener]);
    return ovl;
}

type Drawn = {
    readonly children?: ReactNode;
    readonly clock: () => number;
    readonly fleet: Fleet;
    readonly moved?: (at: string) => void;
    readonly pages: readonly PageModule[];
    readonly shell?: Shell;
    readonly tabs: readonly TabModule[];
};

// value: the acts of the window: what is raised over it, the tries and the results of its acts, and its sign-ins.
function useActs(fleet: Fleet, clock: () => number) {
    const [tried, tries] = useTries(fleet, clock);
    const layering = useLayering();
    const [told, result, report, withdraw] = useResults(tried);
    const [source, signIns] = useSignIns(told, layering, { report, withdraw });
    return { layering, report, result, signIns, source, tries, withdraw };
}

// invariant: the overlays hold the window: they are its Ask and its Find, and every page reaches them through
// invariant: useOverlays(). A raised layer is drawn beside the window, and its scrim, `.over.high` for the palette,
// invariant: shares no class with the top bar's `.top`, so it covers the whole window. One voice says what they say.
function useWindow(props: Drawn) {
    const { children, clock, ...app } = props;
    const acts = useActs(props.fleet, clock);
    const { layering, report, result, signIns, source } = acts;
    const [asked, again] = useReducer((count: number) => count + 1, 0);
    const around = useAround(source, clock, useHere(), asked);
    const latest = useLatest(around);
    const [toasts, toast] = useToasts();
    const voice = useVoice();
    const acting = useActing(source, latest, layering, { announce: voice.announce, report });
    const { fleet } = acting;
    const [paletted, palette, shut] = usePaletted(layering);
    const loose = useMemo(() => ({ again, palette, toast }), [again, palette, toast]);
    const { doing, overlays } = useOpener(latest, layering, acting, loose);
    const response = { report, begin: acting.begin, announce: voice.announce };
    const openers = useOpeners(overlays, latest, app.shell, response);
    const ovl = useGrown(layering);
    const { close, layer, menued, opener, shown } = layering;
    const [pages, journey] = useJourneys(app.pages, around.view, layering.shown);
    const layered = {
        alive: journey.alive,
        ...response,
        record: journey.record,
        close,
        copy: useCopy(toast, acting.begin),
        fleet,
        page: app.shell?.page,
        perform: acting.perform,
        quit: useQuitting(app.shell, runningIn(around.view), layering),
        shown,
        signIns,
        toast,
        view: around.view,
    };
    return {
        ...acts,
        children,
        app: { ...app, pages },
        clock,
        fleet,
        result: result({ images: around.view.images, perform: acting.perform }),
        voice,
        acting,
        palette,
        overlays,
        openers,
        journey,
        ovl,
        layer,
        layered,
        menued,
        around,
        doing,
        paletted,
        opener,
        shut,
        toasts,
    };
}

export function Overlaid(props: Drawn): ReactElement {
    const drawn = useWindow(props);
    const { app, clock, fleet, voice, acting, palette, tries } = drawn;
    const { children, overlays, openers, journey, ovl, layer, layered, menued } = drawn;
    const { around, doing, layering, paletted, opener, shut, result, toasts, withdraw } = drawn;
    return (
        <OverlaysGiven.Provider value={overlays}>
            <Opening.Provider value={openers}>
                <JourneyGiven.Provider value={journey}>
                    <Withdrawing.Provider value={withdraw}>
                        <TriesGiven.Provider value={tries}>
                            <Composed
                                {...app}
                                ask={acting.ask}
                                clock={clock}
                                find={palette}
                                fleet={fleet}
                                making={makingIn(journey)}
                                opens={acting.opens}
                                voice={voice}
                            />
                        </TriesGiven.Provider>
                    </Withdrawing.Provider>
                </JourneyGiven.Provider>
            </Opening.Provider>
            {children}
            <style href="window-overlays" precedence="overlays">
                {sheet}
            </style>
            <div id="ovl" ref={ovl}>
                {layer === null ? null : <Layered around={layered} layer={layer} />}
                {menued === null ? null : (
                    <Menued around={around} doing={doing} layering={layering} menued={menued} />
                )}
            </div>
            <div id="pal">
                {paletted ? (
                    <Paletted around={around} doing={doing} opener={opener} shut={shut} />
                ) : null}
            </div>
            {result}
            <Toasts toasts={toasts} />
        </OverlaysGiven.Provider>
    );
}
