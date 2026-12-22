import { PageHead, Section } from '@spwn/components/graphite';
import type { CSSProperties, ReactElement } from 'react';

import type { Extension } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import { extensionIcon, Icon } from '../../parts/icons.tsx';
import type { IconName } from '../../parts/icons.tsx';
import { Unread } from '../../parts/unread.tsx';
import { usePage } from '../../shell/context.tsx';
import { tabOf } from '../../shell/modules.ts';
import type { PageModule } from '../../shell/modules.ts';
import { bodyOf } from '../../tabs/extensions/bodies.tsx';
import { useEditing } from '../../tabs/extensions/edit.tsx';
import { resolvedAt, spotsOf, treeOf } from '../../tabs/extensions/levels.ts';
import type { Spot, TreeRow } from '../../tabs/extensions/levels.ts';
import type { Held } from '../../tabs/extensions/source.tsx';
import { useHeld, useSheet } from '../../tabs/extensions/source.tsx';
import { Choices } from './choices.tsx';
import { useMachineIcons } from './icons.ts';

const sentenceOf = (extension: Extension): string =>
    `${extension.summary}${servedOf(extension.deviceOnly) === true ? ' · devices only' : ''}`;

// value: the extension a route opens: the one it names, or the demo's first pick, the second of the list.
function openOf(extensions: readonly Extension[], route: Route): Extension | undefined {
    const named =
        route.page === 'extension' ? extensions.find((one) => one.id === route.id) : undefined;
    return named ?? extensions[1] ?? extensions[0];
}

function Level({
    edit,
    icon,
    row,
}: {
    readonly icon: IconName;
    readonly edit: (level: string, opener: HTMLElement) => void;
    readonly row: TreeRow;
}): ReactElement {
    const depth: CSSProperties = Object.fromEntries([['--d', row.depth]]);
    const label = row.depth < 2 ? 'Change…' : 'Change for this machine…';
    const named =
        row.depth < 2
            ? `Change ${row.name}${row.depth === 1 ? ' and its machines' : ''}…`
            : undefined;
    return (
        <div className={row.set ? 'trow set' : 'trow'} style={depth}>
            <span className="tn2">
                <Icon name={icon} />
                {row.name}
            </span>
            <span className="tv">{row.value}</span>
            {row.applies ? (
                <button
                    aria-label={named}
                    className="btn sm"
                    onClick={(event) => {
                        edit(row.level, event.currentTarget);
                    }}
                    type="button"
                >
                    {label}
                </button>
            ) : (
                <span />
            )}
        </div>
    );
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
                    <span className="vh-only">{sentenceOf(one)}</span>
                </button>
            ))}
        </div>
    );
}

function Answers({
    held,
    icons,
    extension,
}: {
    readonly held: Held;
    readonly icons: ReadonlyMap<string, IconName>;
    readonly extension: Extension;
}): ReactElement {
    const { open, tabs } = usePage();
    const id = tabOf(extension.id);
    const Body = bodyOf(id);
    const registered = tabs.find((tab) => tab.id === id);
    const spots = spotsOf(held.devices ?? []).filter(
        (spot) =>
            (spot.isDevice || servedOf(extension.deviceOnly) !== true) &&
            (registered?.applies({ id: spot.id, device: spot.isDevice }) ?? true),
    );
    if (!spots.length) {
        return <p className="empty">No matching machines.</p>;
    }
    return (
        <div className="answers">
            {spots.map((spot) => {
                const resolved = resolvedAt(extension, spot);
                const unset = servedOf(extension.levels) !== undefined && resolved === undefined;
                return (
                    <article className="answer" key={spot.id}>
                        {extension.tab ? (
                            <button
                                aria-label={`Open ${extension.name} on ${spot.name}`}
                                className="open-place"
                                onClick={() => {
                                    open({ page: 'machine', machine: spot.id, tab: id });
                                }}
                                type="button"
                            >
                                <Icon name={icons.get(spot.id) ?? 'host'} />
                                {spot.name}
                                <Icon name="chev" />
                            </button>
                        ) : (
                            <b>{spot.name}</b>
                        )}
                        {unset ? (
                            <span className="t3">Not set here</span>
                        ) : Body ? (
                            <Body here={{ held, spot, extension, resolved, within: true }} />
                        ) : (
                            <p className="t2">{resolved?.value ?? 'No reading available.'}</p>
                        )}
                    </article>
                );
            })}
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

// value: the extension open over a fleet: its cards, then what each machine answers and the levels that decide it.
function Fleetwide({
    editing,
    held,
    open,
}: {
    readonly editing: ReturnType<typeof useEditing>;
    readonly held: ReturnType<typeof useHeld>;
    readonly open: Extension | undefined;
}): ReactElement {
    const rows = open === undefined ? [] : treeOf(open, held.devices ?? []);
    const icons = useMachineIcons(held.devices ?? []);
    return (
        <>
            <Cards extensions={held.extensions ?? []} open={open} />
            {open === undefined ? null : (
                <Section bare description={sentenceOf(open)} id="ext-detail" title={open.name}>
                    <Answers extension={open} held={held} icons={icons} key={open.id} />
                    {rows.length === 0 ? null : (
                        <div className="tree">
                            {rows.map((row) => (
                                <Level
                                    edit={(level, opener) => {
                                        editing.open({ extension: open, level }, opener);
                                    }}
                                    icon={icons.get(row.level) ?? row.icon}
                                    key={row.level}
                                    row={row}
                                />
                            ))}
                        </div>
                    )}
                </Section>
            )}
        </>
    );
}

function Listed({
    editing,
    held,
    route,
}: {
    readonly editing: ReturnType<typeof useEditing>;
    readonly held: ReturnType<typeof useHeld>;
    readonly route: Route;
}): ReactElement {
    const extensions = held.extensions ?? [];
    const spots = spotsOf(held.devices ?? []);
    const only = spots.length === 1 ? spots[0] : undefined;
    return only === undefined ? (
        <Fleetwide editing={editing} held={held} open={openOf(extensions, route)} />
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
    const editing = useEditing(held);
    return (
        <>
            <PageHead sub={`${countOf(held.extensions)} installed`} title="Extensions" />
            {held.standing.kind === 'waiting' ? <div aria-busy="true" className="bones" /> : null}
            {held.standing.kind === 'unread' ? (
                <Unread read={held.standing} said={held.standing.said} />
            ) : null}
            {held.standing.kind === 'read' ? (
                <Listed editing={editing} held={held} route={route} />
            ) : null}
            {fleet.choices === undefined ? null : <Choices follow={fleet.choices} />}
            {editing.sheet}
        </>
    );
}

export const module: PageModule = { Page: Extensions, routes: ['extensions', 'extension'] };
