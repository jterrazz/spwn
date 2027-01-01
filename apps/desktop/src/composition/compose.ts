import { createElement, useEffect } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { createRoot } from 'react-dom/client';

import type { Fleet } from '../application/fleet/gateway.ts';
import type { Shell } from '../application/gateway/shell.ts';
import type { Work } from '../application/gateway/work.ts';
import { Overlaid } from '../infrastructure/inbound/window/overlays/overlaid.tsx';
import { Guide } from '../infrastructure/inbound/window/pages/guide/guide.tsx';
import type { Guiding } from '../infrastructure/inbound/window/pages/guide/guiding.ts';
import { DraftWindow } from '../infrastructure/inbound/window/shell/draft-window.tsx';
import { registered } from '../infrastructure/inbound/window/shell/modules.ts';
import type { PageModule, TabModule } from '../infrastructure/inbound/window/shell/modules.ts';
import type { Line } from '../infrastructure/outbound/engine/deadline.ts';
import { engineFleet } from '../infrastructure/outbound/engine/fleet/fleet.ts';
import { meetingsOf } from '../infrastructure/outbound/engine/met.ts';
import type { Meetings } from '../infrastructure/outbound/engine/met.ts';
import { tauriTransport, windowTimer } from '../infrastructure/outbound/engine/tauri.ts';
import { tellerOf } from '../infrastructure/outbound/engine/told.ts';
import { shared, whileVisible } from '../infrastructure/outbound/engine/visible.ts';
import type { Visibility } from '../infrastructure/outbound/engine/visible.ts';
import { actsOf } from '../infrastructure/outbound/engine/watched.ts';
import type { Acts, Timer } from '../infrastructure/outbound/engine/watched.ts';
import type { Variant } from '../infrastructure/outbound/fixture/world.ts';
import { documents } from './documents.ts';
import { guiding } from './guide.ts';
import { colouring, guidedAt, keeping, keptOf, openedAt, stepsOn } from './launch.ts';
import type { Launch } from './launch.ts';
import { refusedOn } from './refused.ts';
import { telling } from './telling.ts';

/** The desktop app, composed: the system it runs on, and its window opened in a page. */
export type Desktop = {
    readonly open: (page: Document | undefined) => () => void;
    readonly system: Shell['system'];
};

/**
 * A fixture, as the entry of a build of development hands it to the desktop: the fleet in memory, in the variant a
 * launch asks for. A release is handed none, so its bundle holds none.
 */
export type Fixture = (variant: Variant) => Fleet;

/** A work that failed is reported to the webview, as an error no code caught, in the one log the desktop has. */
export function failed(error: unknown): void {
    globalThis.reportError(error);
}

// value: every page and every tab of the window, each found by its folder, so no list names them.
const PAGES = registered(
    import.meta.glob<PageModule>('../infrastructure/inbound/window/pages/*/page.tsx', {
        eager: true,
        import: 'module',
    }),
);
const TABS = registered(
    import.meta.glob<TabModule>('../infrastructure/inbound/window/tabs/*/tab.tsx', {
        eager: true,
        import: 'module',
    }),
);

// invariant: the process shows the window once its page has drawn, and never before.
function Drawn({
    children,
    drawn,
}: {
    readonly children: ReactNode;
    readonly drawn: () => void;
}): ReactNode {
    useEffect(() => {
        drawn();
    }, [drawn]);
    return children;
}

/**
 * What the engine of this tree is reached by: the shell that reads why its start was refused, the work, why the
 * process started none, `unplaced`, when it says so, the `transport` of its calls, the window's own when none is, and
 * the `acts` the window runs, which its fleet hears; and what waits on the engine, which its fleet `meets`.
 */
export type Reached = {
    readonly acts?: Acts;
    readonly meets?: Meetings;
    readonly visibility?: Visibility;
    readonly timer?: Timer;
    readonly shell: Shell;
    readonly transport?: Line;
    readonly unplaced?: string;
    readonly work: Work;
};

// invariant: the engine a release reads never only says nobody answers: its line carries why the process started
// invariant: none, or the refusal of its start as the shell reads it, read again on the window's clock (`refused.ts`).
/** The fleet a launch reads: the `fixture` handed in, where asked; else the engine of this tree, as it is `reached`. */
export function fleetOf(launch: Launch, fixture: Fixture | undefined, reached: Reached): Fleet {
    if (launch.source === 'fixture' && fixture !== undefined) {
        return fixture(launch.variant);
    }
    const { acts, meets, shell, timer = windowTimer, unplaced, work } = reached;
    const transport = reached.transport ?? tauriTransport(work);
    const fleet = refusedOn(
        engineFleet({
            ...(reached.visibility === undefined ? {} : { visibility: reached.visibility }),
            ...(acts === undefined ? {} : { acts }),
            ...(meets === undefined ? {} : { meets }),
            colours: {
                keep: (colours) => {
                    shell.keep(colouring(shell.kept(), colours));
                },
                kept: () => keptOf(shell.kept()).colours ?? {},
            },
            ...(shell.picture === undefined ? {} : { picture: shell.picture }),
            timer,
            transport,
        }),
        {
            later: timer.after,
            shell,
            ...(unplaced === undefined ? {} : { unplaced }),
            work,
        },
    );
    return { ...fleet, engine: shared(fleet.engine, reached.visibility) };
}

/** What the window is composed of: the fleet a launch reads, the Guide's steps, the shell and the work it holds. */
export type Composed = {
    readonly fleet: Fleet;
    readonly guide?: Guiding;
    readonly launch: Launch;
    readonly shell: Shell;
    readonly work: Work;
};

/**
 * The window as a launch draws it: every page and tab, the Guide over it while it is not walked, each address it
 * moves to kept beside the Guide's mark, and the shell told once the page drew.
 */
export function windowOf(composed: Composed): ReactElement {
    const { fleet, guide, launch, shell, work } = composed;
    const guided = guide !== undefined && guidedAt(launch, shell.kept());
    const moved = (at: string): void => {
        shell.keep(keeping(shell.kept(), at));
    };
    const over = guided ? createElement(Guide, { begin: work.begin, guiding: guide }) : null;
    const windowed = createElement(
        Overlaid,
        { clock: () => Date.now(), fleet, moved, pages: PAGES, shell, tabs: TABS },
        over,
    );
    const editor = createElement(DraftWindow, { documents, children: windowed });
    return createElement(Drawn, { children: editor, drawn: shell.drawn });
}

/**
 * The one composition of the desktop app: every entry hands it the shell of its system, the fleet its launch reads and
 * the Guide's steps, and nothing else differs. The window opens where the launch asks, else where the shell kept it.
 * What the desktop begins with no code to await it is begun in the one `work` the entry hands in.
 */
export function compose(composed: Composed): Desktop {
    const { launch, shell } = composed;
    return {
        open: (page) => {
            const root = page?.querySelector<HTMLElement>('#desktop');
            if (root === null || root === undefined) {
                return () => undefined;
            }
            const start = openedAt(launch, shell.kept());
            if (start !== undefined) {
                globalThis.history.replaceState(null, '', start);
            }
            const drawn = createRoot(root);
            drawn.render(windowOf(composed));
            return () => {
                drawn.unmount();
            };
        },
        system: shell.system,
    };
}

// invariant: the Guide's steps are the desktop's own over the engine of this tree, and the setup of the account is
// invariant: made only with the owner's answer to the question its declaration asks.
/**
 * The desktop over the shell `reached`, for a `launch`: its fleet, and the Guide over it. Its entry hands it the `fixture`, if
 * any, and why its process started no engine, `unplaced`, when it says so.
 */
export function desktopOn(
    reached: Shell,
    work: Work,
    launch: Launch,
    handed: {
        readonly visibility?: Visibility;
        readonly timer?: Timer;
        readonly fixture?: Fixture;
        readonly unplaced?: string;
    } = {},
): Desktop {
    const { fixture, timer = windowTimer, unplaced, visibility } = handed;
    const after: Timer['after'] = (ms, then) => {
        const cancel = whileVisible(visibility, () =>
            timer.after(ms, () => {
                cancel?.();
                then();
            }),
        );
        return cancel;
    };
    const [acts, meets] = [actsOf(), meetingsOf()];
    const tell = tellerOf(tauriTransport(work), meets);
    const shell = telling(reached, work, tell, after);
    const fleet = fleetOf(launch, fixture, {
        acts,
        meets,
        timer,
        ...(visibility === undefined ? {} : { visibility }),
        shell,
        ...(unplaced === undefined ? {} : { unplaced }),
        work,
    });
    const steps = stepsOn({
        acts,
        after,
        shell,
        tell,
        timer,
        work,
    });
    const guide = guiding(steps, shell, fleet);
    return compose({ fleet, guide, launch, shell, work });
}
