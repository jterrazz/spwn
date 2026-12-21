import { PageHead, Section } from '@spwn/components/graphite';
import type { CSSProperties, ReactElement } from 'react';

import type { Extension } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import { Icon } from '../../parts/icons.tsx';
import type { IconName } from '../../parts/icons.tsx';
import { usePage } from '../../shell/context.tsx';
import { tabOf } from '../../shell/modules.ts';
import type { PageModule } from '../../shell/modules.ts';
import { useEditing } from '../../tabs/extensions/edit.tsx';
import { Unread } from '../../tabs/extensions/here.tsx';
import { treeOf } from '../../tabs/extensions/levels.ts';
import type { TreeRow } from '../../tabs/extensions/levels.ts';
import { useHeld, useSheet } from '../../tabs/extensions/source.tsx';
import { Choices } from './choices.tsx';

const ICONS: Readonly<Record<string, IconName>> = {
    cube: 'cube',
    disk: 'disk',
    key: 'key',
    lock: 'lock',
    moon: 'moon',
    net: 'net',
    pulse: 'pulse',
    save: 'save',
    server: 'server',
};

const iconOf = (icon: string): IconName => ICONS[icon] ?? 'cube';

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
    row,
}: {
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
                <Icon name={row.icon} />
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
                        <Icon name={iconOf(one.icon)} />
                    </span>
                    <b>{one.name}</b>
                    <span className="t2">{sentenceOf(one)}</span>
                </button>
            ))}
        </div>
    );
}

// invariant: each extension is a card that says where it is set, and an unread list counts a dash, never a zero; bones
// invariant: only while the reads wait, the engine's sentence when one could not be read; the open one's levels sit
// invariant: below, from All machines down to each machine, and every change goes through the edit sheet, then Ask.
function Extensions({ route }: { readonly route: Route }): ReactElement {
    useSheet();
    const held = useHeld();
    const { open: go, fleet } = usePage();
    const editing = useEditing(held);
    const extensions = held.extensions ?? [];
    const open = openOf(extensions, route);
    const local = held.devices?.find((one) => one.local);
    const rows = open === undefined ? [] : treeOf(open, held.devices ?? []);
    return (
        <>
            <PageHead
                sub={`${held.extensions === undefined ? '—' : held.extensions.length} installed · each one is also a tab on the machines it applies to`}
                title="Extensions"
            />
            {held.standing.kind === 'waiting' ? <div aria-busy="true" className="bones" /> : null}
            {held.standing.kind === 'unread' ? <Unread said={held.standing.said} /> : null}
            {held.standing.kind === 'read' ? <Cards extensions={extensions} open={open} /> : null}
            {open === undefined || held.standing.kind !== 'read' ? null : (
                <Section description={sentenceOf(open)} id="ext-detail" title={open.name}>
                    {rows.length === 0 ? (
                        local && open.tab ? (
                            <div className="row">
                                <button
                                    className="btn"
                                    type="button"
                                    onClick={() =>
                                        go({
                                            page: 'machine',
                                            machine: local.id,
                                            tab: tabOf(open.id),
                                        })
                                    }
                                >
                                    Open {open.name} on {local.name}
                                </button>
                            </div>
                        ) : null
                    ) : (
                        <div className="tree">
                            {rows.map((row) => (
                                <Level
                                    edit={(level, opener) => {
                                        editing.open({ extension: open, level }, opener);
                                    }}
                                    key={row.level}
                                    row={row}
                                />
                            ))}
                        </div>
                    )}
                </Section>
            )}
            {fleet.choices === undefined ? null : <Choices follow={fleet.choices} />}
            {editing.sheet}
        </>
    );
}

export const module: PageModule = { Page: Extensions, routes: ['extensions', 'extension'] };
