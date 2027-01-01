import type { ReactElement } from 'react';

import type { Folder, Ran } from '../../../../../application/fleet/gateway.ts';
import type { NewFile, Previewed } from '../../../../../application/fleet/making.ts';
import type { Call } from '../../../../../application/fleet/model.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import { Overlaying } from '../../overlays/__tests__/given.tsx';
import { fleetOf, NOW } from '../../overlays/__tests__/world.ts';
import { Paged } from '../../pages/library/__tests__/paged.tsx';
import { Composer } from '../composer.tsx';
import { DraftDecisions } from '../draft-decisions.tsx';
import { DraftShelf } from '../studio.tsx';

const folder = (name: string, path: string): Folder => ({
    faults: [],
    files: [],
    name,
    own: name === 'yours',
    path,
});

export const OWN = folder('yours', '/Users/a/.local/share/spwn/library');
export const TEAM = folder('machines', '/Users/a/Projects/machines');

/** An engine whose every preview and every writing waits for its proof. */
export function engineOf(folders: readonly Folder[] = [OWN]) {
    const plans: (NewFile & PromiseWithResolvers<Previewed>)[] = [];
    const writes: (Call & PromiseWithResolvers<Ran>)[] = [];
    const fleet = {
        ...fleetOf(),
        folders: (heard) => {
            heard({ at: NOW, kept: false, kind: 'read', value: folders });
            return () => undefined;
        },
        making: {
            foretell: async (file) => {
                const plan = { ...file, ...Promise.withResolvers<Previewed>() };
                plans.push(plan);
                return await plan.promise;
            },
        },
        run: async (call) => {
            const write = { ...call, ...Promise.withResolvers<Ran>() };
            writes.push(write);
            return await write.promise;
        },
    } satisfies ReturnType<typeof fleetOf>;
    return { fleet, plans, writes };
}

/** What a preview answers: its mark, and one line that tells it from another. */
export const foretold = (mark: string): Previewed => ({
    kind: 'foretold',
    lines: [`summary: ${mark}`],
    mark,
    missing: [],
    path: `${OWN.path ?? ''}/machinefiles/${mark}.yaml`,
    says: [],
});

export const DONE: Ran = { kind: 'done', said: 'made' };

/** The editor over the shelf of drafts, in one window of the app. */
export function Drafting({
    fleet,
    opened,
    said,
}: {
    readonly fleet: ReturnType<typeof fleetOf>;
    readonly opened?: Route[];
    readonly said?: string[];
}): ReactElement {
    return (
        <Paged
            fleet={fleet}
            {...(opened === undefined ? {} : { opened })}
            {...(said === undefined ? {} : { said })}
        >
            <Overlaying>
                <DraftDecisions>
                    <Composer />
                    <DraftShelf />
                </DraftDecisions>
            </Overlaying>
        </Paged>
    );
}
