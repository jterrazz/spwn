import { useCallback, useMemo } from 'react';
import type { RefObject } from 'react';

import { placed } from '../../../../application/fleet/viewed.ts';
import type { Shell } from '../../../../application/gateway/shell.ts';
import type { Begin } from '../../../../application/gateway/work.ts';
import type { Openers } from '../pages/machine/openers.tsx';
import type { Overlays } from './held.ts';
import type { Around } from './read.ts';

// value: the openers a machine's header takes: its ⋯ menu and Spawn here through the overlays; only a local place may reach the shell.
export function useOpeners(
    overlays: Overlays,
    latest: RefObject<Around>,
    shell: Shell | undefined,
    {
        begin,
        announce,
        report,
    }: {
        readonly begin: Begin;
        readonly announce: (said: string) => void;
        readonly report: (said: string) => void;
    },
): Openers {
    const say = useCallback(
        (said: string): void => {
            report(said);
            announce(said);
        },
        [report, announce],
    );
    return useMemo(
        () => ({
            menu: overlays.menu,
            spawn: (device) => {
                overlays.spawn({ on: device });
            },
            terminal: (id) => {
                const { device, machine } = placed(latest.current.view, id);
                const open = shell?.terminal;
                if (
                    device?.local !== true ||
                    latest.current.source !== 'engine' ||
                    shell?.system !== 'macos' ||
                    open === undefined
                ) {
                    say('Open terminal requires this Mac or a running guest on this Mac.');
                    return;
                }
                if (
                    machine &&
                    (machine.power !== 'running' || !/^[a-z0-9][a-z0-9-]{0,62}$/u.test(machine.id))
                ) {
                    say('Start a local guest with a valid machine ID first.');
                    return;
                }
                begin(async () => {
                    const result = await open(machine?.id ?? 'This Mac');
                    if (result.state === 'refused') {
                        say(result.why);
                    }
                });
            },
        }),
        [overlays, say, latest, shell, begin],
    );
}
