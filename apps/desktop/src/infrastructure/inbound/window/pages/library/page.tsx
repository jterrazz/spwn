import { useCallback, useMemo, useState } from 'react';
import type { ReactElement } from 'react';

import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import type { Call, LibraryEntry } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { stampOf } from '../../../../../application/fleet/said.ts';
import type { Query, Route } from '../../../../../application/routes/route.ts';
import { useOverlays } from '../../overlays/overlaid.tsx';
import { Cut } from '../../parts/dated.tsx';
import { usePage } from '../../shell/context.tsx';
import type { PageModule } from '../../shell/modules.ts';
import { useAct } from './acted.ts';
import { Build } from './build.tsx';
import { Gallery } from './gallery.tsx';
import type { Heard } from './heard.ts';
import { checksOf, useHeard, valueOf, viewOf } from './heard.ts';
import { Images } from './images.tsx';
import { Machinefile } from './machinefile.tsx';
import { Stated } from './stated.tsx';
import { Unlisted } from './unlisted.tsx';

import sheet from './library.css?inline';

type Acts = {
    readonly act: (call: Call) => void;
    readonly docs: () => void;
    readonly spawn: (entry: LibraryEntry) => void;
};

type Acting = Acts & {
    readonly built: Fleet['built'];
    readonly filter: (query: Query) => void;
    readonly heard: Heard;
    readonly images: Fleet['images'];
    readonly renew: () => void;
    readonly now: number;
    readonly open: (route: Route) => void;
    readonly route: Route;
    readonly source: Fleet['source'];
};

function Found({
    act,
    docs,
    heard,
    library,
    now,
    open,
    route,
    source,
    spawn,
}: Acting & { readonly library: readonly LibraryEntry[] }): ReactElement {
    const id = route.page === 'machinefile' ? route.id : '';
    const entry = library.find((one) => one.id === id || servedOf(one.file) === id);
    const date = stampOf(heard.library, now);
    if (entry === undefined) {
        return (
            <header className="ph">
                <h1>No such Machinefile</h1>
                <p>
                    <Cut date={date} />
                </p>
            </header>
        );
    }
    return (
        <Machinefile
            apply={(file) => {
                act({ inputs: { machinefile: file }, name: 'machinefile.apply' });
            }}
            checks={checksOf(heard)}
            date={date}
            devices={valueOf(heard.devices) ?? []}
            docs={docs}
            entry={entry}
            key={entry.id}
            library={library}
            needs={valueOf(heard.needs) ?? []}
            open={open}
            operations={valueOf(heard.operations) ?? []}
            source={source}
            spawn={spawn}
        />
    );
}

// invariant: a Machinefile is looked up in the Library only once it was read: bones and the engine's sentence stand
// under the Library's name until then, never "No such Machinefile".
function Opened(opened: Acting): ReactElement {
    const { heard } = opened;
    return (
        <>
            {heard.library.kind === 'read' ? null : (
                <header className="ph">
                    <h1>Machinefiles</h1>
                    <p>
                        <Cut />
                    </p>
                </header>
            )}
            <Stated label="Reading Machinefiles" read={heard.library}>
                {(library) => <Found {...opened} library={library} />}
            </Stated>
        </>
    );
}

function Drawn(drawn: Acting): ReactElement {
    const { act, built, docs, filter, heard, now, open, route, spawn } = drawn;
    if (route.page === 'images') {
        return (
            <Images
                act={act}
                follow={drawn.images}
                images={heard.images}
                open={open}
                renew={drawn.renew}
            />
        );
    }
    if (route.page === 'machinefile') {
        return <Opened {...drawn} />;
    }
    const every = {
        devices: valueOf(heard.devices) ?? [],
        docs,
        filter,
        open,
        operations: valueOf(heard.operations) ?? [],
        query: 'query' in route ? route.query : {},
        spawn,
    };
    if (route.page === 'build') {
        return (
            <Build
                act={act}
                date={stampOf(heard.folders, now)}
                every={{ ...every, entries: valueOf(heard.library) ?? [] }}
                folders={heard.folders}
                unlisted={<Unlisted act={act} built={built} read={heard.unlisted} />}
            />
        );
    }
    return <Gallery {...every} library={heard.library} now={now} />;
}

// invariant: the Library reads the fleet gateway alone, and asks every act through the Ask port but a change of a file, begun in the page's
// work so that a failure is said in the live region; a Machinefile the Library does not hold says so in its place.
// invariant: Docs opens a page only through the app's shell, and no `Shell` field opens one yet: until it does, a
// press says nothing it did not do.
function Library(): ReactElement {
    const { begin, clock, filter, fleet, open, route } = usePage();
    const [asked, ask] = useState(0);
    const heard = useHeard(fleet, asked);
    const view = useCallback(() => viewOf(heard, fleet, clock()), [heard, fleet, clock]);
    const act = useAct(view);
    const overlays = useOverlays();
    const acts = useMemo<Acts>(
        () => ({
            act: (call: Call): void => {
                begin(async () => {
                    await act(call);
                });
            },
            docs: () => undefined,
            spawn: (entry: LibraryEntry) => {
                overlays.spawn({ machinefile: entry.id });
            },
        }),
        [act, begin, overlays],
    );
    return (
        <>
            <style href="window-library" precedence="default">
                {sheet}
            </style>
            <Drawn
                {...acts}
                built={fleet.built}
                filter={(query) => {
                    filter({ page: route.page === 'build' ? 'build' : 'library', query });
                }}
                heard={heard}
                images={fleet.images}
                now={clock()}
                open={open}
                renew={() => {
                    ask((times) => times + 1);
                }}
                route={route}
                source={fleet.source}
            />
        </>
    );
}

export const module: PageModule = {
    Page: Library,
    routes: ['build', 'library', 'images', 'machinefile'],
};
