import { useCallback, useMemo } from 'react';
import type { ReactElement } from 'react';

import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import type { Call, LibraryEntry } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { working } from '../../../../../application/gateway/work.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import { useFleet } from '../../shell/fleeted.tsx';
import type { PageModule } from '../../shell/modules.ts';
import { useAnnounce, useNavigation } from '../../shell/navigation.tsx';
import { useAct } from './acted.ts';
import { Gallery } from './gallery.tsx';
import type { Heard } from './heard.ts';
import { checksOf, useHeard, valueOf, viewOf } from './heard.ts';
import { Images } from './images.tsx';
import { Machinefile } from './machinefile.tsx';

import sheet from './library.css?inline';

type Acting = {
    readonly act: (call: Call) => void;
    readonly docs: () => void;
    readonly heard: Heard;
    readonly route: Route;
    readonly spawn: (entry: LibraryEntry) => void;
};

function Opened({ act, docs, heard, route, spawn }: Acting): ReactElement {
    const { open } = useNavigation();
    const id = route.page === 'machinefile' ? route.id : '';
    const entry = (valueOf(heard.library) ?? []).find(
        (one) => one.id === id || servedOf(one.file) === id,
    );
    if (entry === undefined) {
        return (
            <header className="ph">
                <h1>{heard.library.kind === 'read' ? 'No such Machinefile' : 'Library'}</h1>
            </header>
        );
    }
    return (
        <Machinefile
            apply={(file) => {
                act({ inputs: { machinefile: file }, name: 'machinefile.apply' });
            }}
            checks={checksOf(heard)}
            devices={valueOf(heard.devices) ?? []}
            docs={docs}
            entry={entry}
            key={entry.id}
            needs={valueOf(heard.needs) ?? []}
            open={open}
            operations={valueOf(heard.operations) ?? []}
            spawn={spawn}
        />
    );
}

function Drawn(drawn: Acting): ReactElement {
    const { filter, open } = useNavigation();
    const { act, docs, heard, route, spawn } = drawn;
    if (route.page === 'images') {
        return (
            <Images
                images={valueOf(heard.images) ?? []}
                open={open}
                update={(image) => {
                    act({ inputs: { image: image.name }, name: 'images.update' });
                }}
            />
        );
    }
    if (route.page === 'machinefile') {
        return <Opened {...drawn} />;
    }
    return (
        <Gallery
            devices={valueOf(heard.devices) ?? []}
            docs={docs}
            entries={valueOf(heard.library) ?? []}
            filter={(query) => {
                filter({ page: 'library', query });
            }}
            open={open}
            operations={valueOf(heard.operations) ?? []}
            query={'query' in route ? route.query : {}}
            spawn={spawn}
        />
    );
}

function useActs(fleet: Fleet, heard: Heard, clock: () => number): Omit<Acting, 'heard' | 'route'> {
    const announce = useAnnounce();
    const view = useCallback(() => viewOf(heard, fleet, clock()), [heard, fleet, clock]);
    const asked = useAct(fleet, view);
    // invariant: an act begun by a press has no code to await it, so it is begun in a work that keeps it until it
    // settles, and a failure is said in the live region, never dropped.
    const work = useMemo(
        () =>
            working((error) => {
                announce(error instanceof Error ? error.message : String(error));
            }),
        [announce],
    );
    return useMemo(() => {
        const act = (call: Call): void => {
            work.begin(async () => {
                await asked(call);
            });
        };
        return {
            act,
            docs: () => {
                announce('The docs open in your browser');
            },
            spawn: (entry: LibraryEntry) => {
                act({ inputs: { machinefile: entry.id }, name: 'machines.create' });
            },
        };
    }, [asked, announce, work]);
}

// invariant: the Library reads the fleet gateway alone, and asks every act through the Ask port; a Machinefile the
// Library does not hold says so in its place.
function Library({ route }: { readonly route: Route }): ReactElement {
    const { clock, fleet } = useFleet();
    const heard = useHeard(fleet);
    const acts = useActs(fleet, heard, clock);
    return (
        <>
            <style href="graphite-library" precedence="default">
                {sheet}
            </style>
            <Drawn {...acts} heard={heard} route={route} />
        </>
    );
}

export const module: PageModule = { Page: Library, routes: ['library', 'images', 'machinefile'] };
