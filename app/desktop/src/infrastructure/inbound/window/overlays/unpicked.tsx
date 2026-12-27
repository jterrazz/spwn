import type { ReactElement, RefObject } from 'react';

import type { Device } from '../../../../application/fleet/model.ts';
import type { View } from '../../../../application/fleet/viewed.ts';
import { Listed } from './listing.tsx';
import { Foot, Waiting } from './notice.tsx';
import { Over } from './over.tsx';
import { picked } from './picking.ts';
import type { Spawn } from './spawning.ts';
import { spawnable } from './spawning.ts';

const nothing = (): void => undefined;

// value: the device of a sheet opened for a name alone, while there is something to make it from and nothing is chosen.
export const unpickedOn = (view: View, spawn: Spawn): Device | undefined =>
    spawn.count > 0 &&
    spawn.carried === true &&
    spawn.machinefile === '' &&
    spawnable(view).length > 0
        ? view.devices.find((one) => one.id === spawn.device)
        : undefined;

// invariant: what the machine was made from is not known, so nothing is proposed and nothing can be made before a choice.
export function Unpicked({
    change,
    close,
    device,
    root,
    source,
    spawn,
    view,
}: {
    readonly change: (spawn: Spawn) => void;
    readonly close: () => void;
    readonly device: Device;
    readonly root: RefObject<HTMLDivElement | null>;
    readonly source: 'engine' | 'fixture';
    readonly spawn: Spawn;
    readonly view: View;
}): ReactElement {
    return (
        <Over close={close}>
            <div
                aria-labelledby="sh-t"
                aria-modal="true"
                className="sheet xl enter"
                ref={root}
                role="dialog"
                tabIndex={-1}
            >
                <div className="sheader">
                    <h2 id="sh-t">Spawn a computer</h2>
                </div>
                <div className="spw">
                    <Listed
                        choose={(id) => {
                            change(picked(view, spawn, device, id));
                        }}
                        picked=""
                        view={view}
                    />
                    <div className="det">
                        <Waiting said={`Choose what to make ${spawn.name} from.`} wait />
                    </div>
                </div>
                <Foot
                    close={close}
                    closed
                    createOnly={source === 'engine'}
                    downloads={false}
                    fetches={false}
                    go={nothing}
                    spawn={spawn}
                />
            </div>
        </Over>
    );
}
