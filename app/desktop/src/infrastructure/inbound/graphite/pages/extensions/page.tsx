import { PageHead, Section } from '@spwn/components/graphite';
import type { CSSProperties, ReactElement } from 'react';

import type { Extension } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import { EmptyState } from '../../parts/empty.tsx';
import { Icon } from '../../parts/icons.tsx';
import type { IconName } from '../../parts/icons.tsx';
import type { PageModule } from '../../shell/modules.ts';
import { useAnnounce, useNavigation } from '../../shell/navigation.tsx';
import { useEditing } from '../../tabs/extensions/edit.tsx';
import { treeOf } from '../../tabs/extensions/levels.ts';
import type { TreeRow } from '../../tabs/extensions/levels.ts';
import { useHeld, useSheet } from '../../tabs/extensions/source.tsx';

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
    const { filter } = useNavigation();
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

// invariant: each extension is a card that says where it is set, and an unread list counts a dash, never a zero; the open one's levels sit below, from All machines
// down to each machine, and every change goes through the edit sheet, then Ask.
function Extensions({ route }: { readonly route: Route }): ReactElement {
    useSheet();
    const held = useHeld();
    const say = useAnnounce();
    const editing = useEditing(held);
    const extensions = held.extensions ?? [];
    const open = openOf(extensions, route);
    const rows = open === undefined ? [] : treeOf(open, held.devices ?? []);
    return (
        <>
            <PageHead
                sub={`${held.extensions === undefined ? '—' : held.extensions.length} installed · each one is also a tab on the machines it applies to`}
                title="Extensions"
            />
            <Cards extensions={extensions} open={open} />
            {open === undefined ? null : (
                <Section description={sentenceOf(open)} id="ext-detail" title={open.name}>
                    {rows.length === 0 ? (
                        <EmptyState
                            command={`spwn settings show ${open.id}`}
                            docs={() => {
                                say('The docs open in your browser');
                            }}
                            sentence={`The levels of ${open.name} are not read yet: no engine call serves them.`}
                        />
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
            {editing.sheet}
        </>
    );
}

export const module: PageModule = { Page: Extensions, routes: ['extensions', 'extension'] };
