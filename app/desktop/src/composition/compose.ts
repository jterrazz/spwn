import type { Question } from '@spwn/core/extension/display';
import { createElement, useEffect } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { createRoot } from 'react-dom/client';

import type { Fleet } from '../application/fleet/gateway.ts';
import { named } from '../application/gateway/shell.ts';
import type { Shell } from '../application/gateway/shell.ts';
import type { Work } from '../application/gateway/work.ts';
import { Overlaid } from '../infrastructure/inbound/graphite/overlays/overlaid.tsx';
import { Guide } from '../infrastructure/inbound/graphite/pages/guide/guide.tsx';
import type { Guiding } from '../infrastructure/inbound/graphite/pages/guide/guiding.ts';
import { registered } from '../infrastructure/inbound/graphite/shell/modules.ts';
import type { PageModule, TabModule } from '../infrastructure/inbound/graphite/shell/modules.ts';
import { engineFleet } from '../infrastructure/outbound/engine/fleet/fleet.ts';
import { tauriTransport, windowTimer } from '../infrastructure/outbound/engine/tauri.ts';
import type { Variant } from '../infrastructure/outbound/fixture/world.ts';
import { guiding } from './guide.ts';
import { guidedAt, keeping, openedAt, stepsOn } from './launch.ts';
import type { Launch } from './launch.ts';
import { questions } from './questions.generated.ts';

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

/**
 * The question each call that asks says before it runs, as its declaration writes it, in the name of the `app` the
 * window is drawn in (plan amendment 191); none for a call that asks none.
 */
export function questionsOf(app: string): (call: string) => Question | undefined {
    return (call) => {
        const question = questions[call];
        return question === undefined
            ? undefined
            : {
                  detail: named(question.detail, app),
                  loses: named(question.loses, app),
                  title: named(question.title, app),
              };
    };
}

/** A work that failed is reported to the webview, as an error no code caught, in the one log the desktop has. */
export function failed(error: unknown): void {
    globalThis.reportError(error);
}

// value: every page and every tab of the window, each found by its folder, so no list names them.
const PAGES = registered(
    import.meta.glob<PageModule>('../infrastructure/inbound/graphite/pages/*/page.tsx', {
        eager: true,
        import: 'module',
    }),
);
const TABS = registered(
    import.meta.glob<TabModule>('../infrastructure/inbound/graphite/tabs/*/tab.tsx', {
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

/** The fleet a launch reads: the `fixture` handed in, where asked; else the engine of this tree, over `work`. */
export function fleetOf(launch: Launch, fixture: Fixture | undefined, work: Work): Fleet {
    return launch.source === 'fixture' && fixture !== undefined
        ? fixture(launch.variant)
        : engineFleet({ timer: windowTimer, transport: tauriTransport(work) });
}

/**
 * The one composition of the desktop app: every entry hands it the shell of its system, the fleet its launch reads and
 * the Guide's steps, and nothing else differs. The window opens where the launch asks, else where the shell kept it,
 * and keeps each route it moves to; the Guide is drawn over it until it is walked to its end. What the desktop begins
 * with no code to await it is begun in the one `work` the entry hands in.
 */
export function compose(composed: {
    readonly fleet: Fleet;
    readonly guide?: Guiding;
    readonly launch: Launch;
    readonly shell: Shell;
    readonly work: Work;
}): Desktop {
    const { fleet, guide, launch, shell, work } = composed;
    return {
        open: (page) => {
            const root = page?.querySelector<HTMLElement>('#desktop');
            const at = page?.defaultView;
            if (root === null || root === undefined || at === null || at === undefined) {
                return () => undefined;
            }
            const start = openedAt(launch, shell.kept());
            if (start !== undefined) {
                at.location.hash = start;
            }
            const guided = guide !== undefined && guidedAt(launch, shell.kept());
            const moved = (): void => {
                shell.keep(keeping(shell.kept(), at.location.hash));
            };
            at.addEventListener('hashchange', moved);
            const drawn = createRoot(root);
            const over: null | ReactElement =
                guided && guide !== undefined
                    ? createElement(Guide, { begin: work.begin, guiding: guide })
                    : null;
            const windowed = createElement(
                Overlaid,
                { clock: () => Date.now(), fleet, pages: PAGES, shell, tabs: TABS },
                over,
            );
            drawn.render(createElement(Drawn, { children: windowed, drawn: shell.drawn }));
            return () => {
                at.removeEventListener('hashchange', moved);
                drawn.unmount();
            };
        },
        system: shell.system,
    };
}

// invariant: the Guide's steps are the desktop's own over the engine of this tree, and the setup of the account is
// invariant: made only with the owner's answer to the question its declaration asks.
/** The desktop over a `shell`, for a `launch`: its fleet, and the Guide over it. */
export function desktopOn(shell: Shell, work: Work, launch: Launch, fixture?: Fixture): Desktop {
    const fleet = fleetOf(launch, fixture, work);
    const guide = guiding(stepsOn({ shell, work }), shell, fleet, questionsOf(shell.app));
    return compose({ fleet, guide, launch, shell, work });
}
