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
import type { Begin } from '../../../../application/gateway/work.ts';
import { parsed } from '../../../../application/routes/route.ts';
import type { Openers } from '../pages/machine/openers.tsx';
import { Opening } from '../pages/machine/openers.tsx';
import { Composed } from '../shell/composed.tsx';
import type { PageModule, TabModule } from '../shell/modules.ts';
import { useVoice } from '../shell/voice.ts';
import { grownFrom, returned } from './focus.ts';
import { foundIn, verbOn } from './found.ts';
import type { Layering, MenuAt, Overlays } from './held.ts';
import { useActing, useLayering, useOpener } from './held.ts';
import type { Doing } from './items.ts';
import { menuOf } from './items.ts';
import {JourneyGiven,useJourneys} from './journey.tsx';
import { Layered } from './layered.tsx';
import { Menu } from './menu.tsx';
import { Palette } from './palette.tsx';
import { runningIn, useQuitting } from './quitting.tsx';
import type { Around } from './read.ts';
import { useAround } from './read.ts';
import { useResults } from './results.tsx';
import { Toasts, useToasts } from './toasts.tsx';

import sheet from './overlays.css?inline';

export const OverlaysGiven = createContext<null | Overlays>(null);

// invariant: a page or a tab opens an overlay only through the overlays the window holds; it is never drawn outside
// invariant: them.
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

// value: the openers a machine's header takes: its ⋯ menu and Spawn here through the overlays; only a local place may reach the shell.
function useOpeners(overlays: Overlays, latest:RefObject<Around>, shell:Shell|undefined,begin:Begin,announce:(said:string)=>void):Openers {
    const say=(said:string):void=>{overlays.toast(said);announce(said);};
    return useMemo(
        () => ({
            menu: overlays.menu,
            spawn: (device) => {
                overlays.spawn({ on: device });
            },
            terminal: (id) => {
                const {device,machine}=placed(latest.current.view,id);
                const open=shell?.terminal;
                if(!device?.local || latest.current.source!=='engine' || shell?.system!=='macos' || open===undefined){
                    say('Open terminal requires this Mac or a running guest on this Mac.');
                    return;
                }
                if(machine && (machine.power!=='running'||!(/^[a-z0-9][a-z0-9-]{0,62}$/u.test(machine.id)))){
                    say('Start a local guest with a valid machine ID first.');
                    return;
                }
                begin(async()=>{
                    const result=await open(machine?.id ?? 'This Mac');
                    if(result.state==='refused') say(result.why);
                });
            },
        }),
        [overlays, announce, latest, shell, begin],
    );
}

function useLatest(around: Around): RefObject<Around> {
    const latest = useRef(around);
    latest.current = around;
    return latest;
}

function useCopy(toast: (said: string) => void, begin: Begin): (line: string) => void {
    return useCallback(
        (line: string): void => {
            begin(async () => {
                try {
                    await navigator.clipboard.writeText(line);
                } catch {
                    return;
                }
                toast(`Copied: ${line}`);
            });
        },
        [toast, begin],
    );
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

// invariant: the overlays hold the window: they are its Ask and its Find, and every page reaches them through
// invariant: useOverlays(); each raised layer is drawn beside the window (#ovl, #pal, #toasts), as the demo draws it,
// invariant: and its scrim, `.over.high` for the palette, shares no class with the top bar's `.top`, so it covers the
// invariant: whole window. What they say is said by the window's one voice, in the shell's live region.
export function Overlaid(props: Drawn): ReactElement {
    const { children, clock, ...app } = props;
    const [fleet, result] = useResults(props.fleet);
    const [asked, again] = useReducer((count: number) => count + 1, 0);
    const around = useAround(fleet, clock, useHere(), asked);
    const latest = useLatest(around);
    const layering = useLayering();
    const [toasts, toast] = useToasts();
    const voice = useVoice();
    const acting = useActing(fleet, latest, layering, voice.announce);
    const [paletted, palette, shut] = usePaletted(layering);
    const loose = useMemo(() => ({ again, palette, toast }), [again, palette, toast]);
    const { doing, overlays } = useOpener(latest, layering, acting, loose);
    const openers = useOpeners(overlays,latest,app.shell,acting.begin, voice.announce);
    const ovl = useGrown(layering);
    const { close, layer, menued, opener, shown } = layering;
    const [pages,journey]=useJourneys(app.pages,around.view,layering.shown);
    const layered = {
        record:journey.record,
        announce: voice.announce,
        begin: acting.begin,
        close,
        copy: useCopy(toast, acting.begin),
        fleet,
        perform: acting.perform,
        quit: useQuitting(app.shell, runningIn(around.view), layering),
        shown,
        toast,
        view: around.view,
    };
    return (
        <OverlaysGiven.Provider value={overlays}>
            <Opening.Provider value={openers}>
                <JourneyGiven.Provider value={journey}><Composed
                    {...app}
                    pages={pages}
                    ask={acting.ask}
                    clock={clock}
                    find={palette}
                    fleet={fleet}
                    voice={voice}
                /></JourneyGiven.Provider>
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
