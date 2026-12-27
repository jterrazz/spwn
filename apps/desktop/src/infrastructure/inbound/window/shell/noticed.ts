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

// invariant: a notice clicked opens what it speaks of over whatever page the window was left on.
export function useNoticed(
    shell: Shell | undefined,
    view: ShellView,
    open: (route: Route) => void,
): void {
    const latest = useRef({ open, view });
    useEffect(() => {
        latest.current = { open, view };
    });
    const noticed = shell?.noticed;
    useEffect(
        () =>
            noticed?.((about) => {
                latest.current.open(noticedAt(about, latest.current.view));
            }),
        [noticed],
    );
}
