import { useEffect, useRef } from 'react';

import type { Noticed, Shell } from '../../../../application/gateway/shell.ts';
import { HOME, path } from '../../../../application/routes/route.ts';
import type { Route } from '../../../../application/routes/route.ts';
import type { ShellView } from './view.ts';

// value: the page of a machine or a device by the id or the name a notice says it by; none of one not drawn.
function placeOf(view: ShellView, said: string): Route | undefined {
    const places = view.devices.flatMap((device) => [device, ...device.machines]);
    const found = places.find((one) => one.id === said) ?? places.find((one) => one.name === said);
    return found === undefined
        ? undefined
        : { machine: found.id, page: 'machine', tab: 'overview' };
}

/** Where a notice leads: an act that ended to the journal that says it, a need to its machine, or to all the needs. */
export function noticedAt(about: Noticed, view: ShellView): Route {
    if (about.kind === 'act-ended') {
        return { page: 'journal', query: {} };
    }
    return (about.machine === undefined ? undefined : placeOf(view, about.machine)) ?? HOME;
}

// value: whether a notice speaks of a machine the window cannot tell from one that is gone, the machines not being read.
function isEarly(about: Noticed, view: ShellView): boolean {
    return (
        view.reading === true &&
        about.kind === 'need' &&
        about.machine !== undefined &&
        placeOf(view, about.machine) === undefined
    );
}

// value: the page a route is on, whatever its filters, and the tab of a machine, which the window may change by itself.
const pageAt = (route: Route): string =>
    route.page === 'machine' ? `machine/${route.machine}` : path(route);

// value: a click kept until the machines are read, and the page the window was on as it came.
type Kept = { readonly about: Noticed; readonly from: string };

// invariant: a notice clicked opens what it speaks of over whatever page the window was left on. A click that opened
// the app comes before the machines are read: it is kept until they are, and the last one clicked wins. It is opened
// once, and never over the page a person went to since.
export function useNoticed(
    shell: Shell | undefined,
    view: ShellView,
    open: (route: Route) => void,
    route: Route,
): void {
    const at = pageAt(route);
    const kept = useRef<Kept | undefined>(undefined);
    const latest = useRef({ at, open, view });
    useEffect(() => {
        latest.current = { at, open, view };
        const click = kept.current;
        const left = click?.from !== at;
        if (click === undefined || (!left && isEarly(click.about, view))) {
            return;
        }
        kept.current = undefined;
        if (!left) {
            open(noticedAt(click.about, view));
        }
    });
    const noticed = shell?.noticed;
    useEffect(
        () =>
            noticed?.((about) => {
                const { at: from, open: opens, view: drawn } = latest.current;
                const early = isEarly(about, drawn);
                kept.current = early ? { about, from } : undefined;
                if (!early) {
                    opens(noticedAt(about, drawn));
                }
            }),
        [noticed],
    );
}
