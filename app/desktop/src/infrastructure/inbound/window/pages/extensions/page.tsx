import { PageHead, Section } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import type { Extension } from '../../../../../application/fleet/model.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import { Cut } from '../../parts/dated.tsx';
import { extensionIcon, Icon } from '../../parts/icons.tsx';
import { Unread } from '../../parts/unread.tsx';
import { usePage } from '../../shell/context.tsx';
import { tabOf } from '../../shell/modules.ts';
import type { PageModule } from '../../shell/modules.ts';
import { useHeld, useSheet } from '../../tabs/extensions/source.tsx';
import { spotsOf } from '../../tabs/extensions/spots.ts';
import type { Spot } from '../../tabs/extensions/spots.ts';
import { Answers } from './answers.tsx';
import { Choices } from './choices.tsx';
import { useMachineIcons } from './icons.ts';

// value: the extension a route opens: the one it names, or the demo's first pick, the second of the list.
function openOf(extensions: readonly Extension[], route: Route): Extension | undefined {
    const named =
        route.page === 'extension' ? extensions.find((one) => one.id === route.id) : undefined;
    return named ?? extensions[1] ?? extensions[0];
}

function Cards({
    extensions,
    open,
}: {
    readonly extensions: readonly Extension[];
    readonly open: Extension | undefined;
}): ReactElement {
    const { filter } = usePage();
    return (
        <div className="egrid">
            {extensions.map((one) => (
                <button
                    aria-pressed={one.id === open?.id}
                    className={one.id === open?.id ? 'ecard on' : 'ecard'}
                    key={one.id}
                    onClick={() => {
                        filter({ id: one.id, page: 'extension' });
                    }}
                    type="button"
                >
                    <span className="htile">
                        <Icon name={extensionIcon(one.icon) ?? 'cube'} />
                    </span>
                    <b>{one.name}</b>
                    <span className="vh-only">{one.summary}</span>
                </button>
            ))}
        </div>
    );
}

// value: with one Mac there is nothing to compare: the page is then the list of what Spwn can do on it, each with
// value: what it is for, and the way to it.
function Catalogue({
    chosen,
    extensions,
    spot,
}: {
    readonly chosen: string | undefined;
    readonly extensions: readonly Extension[];
    readonly spot: Spot;
}): ReactElement {
    const { open } = usePage();
    return (
        <div className="catalogue">
            {extensions.map((one) => {
                const inside = (
                    <>
                        <span className="htile">
                            <Icon name={extensionIcon(one.icon) ?? 'cube'} />
                        </span>
                        <b>{one.name}</b>
                        <span className="t2">{one.summary}</span>
                        {one.tab ? (
                            <span className="way">
                                Open on {spot.name}
                                <Icon name="chev" />
                            </span>
                        ) : null}
                    </>
                );
                return one.tab ? (
                    <button
                        aria-current={one.id === chosen || undefined}
                        className="xcard"
                        key={one.id}
                        onClick={() => {
                            open({ machine: spot.id, page: 'machine', tab: tabOf(one.id) });
                        }}
                        type="button"
                    >
                        {inside}
                    </button>
                ) : (
                    <article className="xcard" key={one.id}>
                        {inside}
                    </article>
                );
            })}
        </div>
    );
}

function countOf(extensions: readonly Extension[] | undefined): string {
    return extensions === undefined ? '—' : String(extensions.length);
}

// value: the extension open over a fleet: its cards, then what each machine answers.
function Fleetwide({
    held,
    open,
}: {
    readonly held: ReturnType<typeof useHeld>;
    readonly open: Extension | undefined;
}): ReactElement {
    const icons = useMachineIcons(held.devices ?? []);
    return (
        <>
            <Cards extensions={held.extensions ?? []} open={open} />
            {open === undefined ? null : (
                <Section bare description={open.summary} id="ext-detail" title={open.name}>
                    <Answers extension={open} held={held} icons={icons} key={open.id} />
                </Section>
            )}
        </>
    );
}

function Listed({
    held,
    route,
}: {
    readonly held: ReturnType<typeof useHeld>;
    readonly route: Route;
}): ReactElement {
    const extensions = held.extensions ?? [];
    const spots = spotsOf(held.devices ?? []);
    const only = spots.length === 1 ? spots[0] : undefined;
    return only === undefined ? (
        <Fleetwide held={held} open={openOf(extensions, route)} />
    ) : (
        <Catalogue
            chosen={route.page === 'extension' ? route.id : undefined}
            extensions={extensions}
            spot={only}
        />
    );
}

function Extensions({ route }: { readonly route: Route }): ReactElement {
    useSheet();
    const held = useHeld();
    const { fleet } = usePage();
    return (
        <>
            <PageHead
                sub={<Cut>{`${countOf(held.extensions)} installed`}</Cut>}
                title="Extensions"
            />
            {held.standing.kind === 'waiting' ? <div aria-busy="true" className="bones" /> : null}
            {held.standing.kind === 'unread' ? (
                <Unread read={held.standing} said={held.standing.said} />
            ) : null}
            {held.standing.kind === 'read' ? <Listed held={held} route={route} /> : null}
            {fleet.choices === undefined ? null : <Choices follow={fleet.choices} />}
        </>
    );
}

export const module: PageModule = { Page: Extensions, routes: ['extensions', 'extension'] };
