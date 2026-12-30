import { useState } from 'react';
import type { ReactElement } from 'react';

import { actOf } from '../../../../../application/fleet/acts.ts';
import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../../application/fleet/model.ts';
import type { View } from '../../../../../application/fleet/viewed.ts';
import { usePage } from '../../shell/context.tsx';
import type { PageModule } from '../../shell/modules.ts';
import { Overlaid, useOverlays } from '../overlaid.tsx';
import { aroundIn, fleetOf, NOW } from './world.ts';

const CALLS: Readonly<Record<string, Call>> = {
    'Open Delete': { inputs: { name: 'tmp-bench9' }, name: 'machines.delete' },
    'Open Remove': { inputs: { for: 'all', name: 'awake' }, name: 'settings.unset' },
    'Open Check now': { inputs: { machine: 'mac-mini' }, name: 'checks.run' },
    'Open Free': { inputs: { device: 'mac-mini', leftovers: 'yes' }, name: 'storage.free' },
    'Open Stop': { inputs: { names: ['domekitchen-linux'] }, name: 'machines.stop' },
    'Open Unlink': { inputs: { device: 'mac-mini' }, name: 'devices.forget' },
};

export function pageOf(fleet: Fleet, view: View): PageModule {
    function Asking(): ReactElement {
        const { ask } = usePage();
        const overlays = useOverlays();
        const [said, setSaid] = useState('nothing answered');
        return (
            <>
                <h1>Machines</h1>
                <p>{said}</p>
                {Object.entries(CALLS).map(([name, call]) => (
                    <button
                        key={name}
                        onClick={() => {
                            void (async () => {
                                const answer = await ask(actOf(call, view, fleet.built));
                                setSaid(
                                    answer === undefined ? 'cancelled' : `answered ${answer.kind}`,
                                );
                            })();
                        }}
                        type="button"
                    >
                        {name}
                    </button>
                ))}
                <button
                    aria-label="More actions for domekitchen-linux"
                    onClick={(event) => {
                        overlays.menu('domekitchen-linux', event.currentTarget);
                    }}
                    type="button"
                >
                    ⋯
                </button>
                <button
                    onClick={() => {
                        overlays.spawn({ machinefile: 'webdev' });
                    }}
                    type="button"
                >
                    Spawn a computer
                </button>
                <button
                    onClick={() => {
                        overlays.upkeep();
                    }}
                    type="button"
                >
                    Change…
                </button>
            </>
        );
    }
    return { Page: Asking, routes: ['machines'] };
}

export function drawn(variant: 'drawn' | 'unserved' = 'drawn'): ReactElement {
    globalThis.history.replaceState(null, '', '#/machines');
    const fleet = fleetOf(variant);
    return (
        <Overlaid
            clock={() => NOW}
            fleet={fleet}
            pages={[pageOf(fleet, aroundIn(fleet).view)]}
            tabs={[]}
        />
    );
}
