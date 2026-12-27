import { useEffect, useRef } from 'react';

import type { Noticed, Shell } from '../../../../application/gateway/shell.ts';
import { HOME } from '../../../../application/routes/route.ts';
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

// invariant: a notice clicked opens what it speaks of over whatever page the window was left on. A click that opened
// the app comes before the machines are read: it is kept until they are, and the last one clicked wins.
export function useNoticed(
    shell: Shell | undefined,
    view: ShellView,
    open: (route: Route) => void,
): void {
    const kept = useRef<Noticed | undefined>(undefined);
    const latest = useRef({ open, view });
    useEffect(() => {
        latest.current = { open, view };
        const about = kept.current;
        if (about !== undefined && !isEarly(about, view)) {
            kept.current = undefined;
            open(noticedAt(about, view));
        }
    });
    const noticed = shell?.noticed;
    useEffect(
        () =>
            noticed?.((about) => {
                const { open: opens, view: drawn } = latest.current;
                const early = isEarly(about, drawn);
                kept.current = early ? about : undefined;
                if (!early) {
                    opens(noticedAt(about, drawn));
                }
            }),
        [noticed],
    );
}
