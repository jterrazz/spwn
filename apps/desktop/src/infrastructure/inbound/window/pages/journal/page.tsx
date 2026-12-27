import { Button, Chip, PageHead } from '@spwn/components/graphite';
import { program } from '@spwn/core/extension/display';
import type { ReactElement } from 'react';

import type { JournalEntry } from '../../../../../application/fleet/model.ts';
import type { Read, Served } from '../../../../../application/fleet/read.ts';
import { isUnserved } from '../../../../../application/fleet/read.ts';
import { ago, stampOf } from '../../../../../application/fleet/said.ts';
import type { Query, Route } from '../../../../../application/routes/route.ts';
import { Cut } from '../../parts/dated.tsx';
import { EmptyState } from '../../parts/empty.tsx';
import { Icon } from '../../parts/icons.tsx';
import { Again } from '../../parts/unread.tsx';
import { usePage, useRead } from '../../shell/context.tsx';
import type { PageModule } from '../../shell/modules.ts';
import { ENGINE_RESULTS, knownOf, RESULTS, rulesOf, targetsOf, without } from './lines.ts';
import { Lines, useFiltered } from './listed.tsx';

import sheet from './journal.css?inline';

const KEYS = ['machine', 'rule', 'result', 'night'] as const;

type Option = readonly [value: string, label: string];

function Filter({
    label,
    name,
    options,
    query,
}: {
    readonly label: string;
    readonly name: (typeof KEYS)[number];
    readonly options: readonly Option[];
    readonly query: Query;
}): ReactElement {
    const { filter } = usePage();
    const current = query[name];
    return (
        <select
            aria-label={label}
            className={current === undefined ? 'fsel' : 'fsel on'}
            onChange={(event) => {
                const rest = without(query, name);
                filter({
                    page: 'journal',
                    query:
                        event.target.value === '' ? rest : { ...rest, [name]: event.target.value },
                });
            }}
            value={current ?? ''}
        >
            <option value="">{`${label}: all`}</option>
            {options.map(([value, text]) => (
                <option key={value} value={value}>{`${label}: ${text}`}</option>
            ))}
        </select>
    );
}

function Bar({
    entries,
    known,
    query,
}: {
    readonly entries: readonly JournalEntry[];
    readonly known: ReadonlySet<string>;
    readonly query: Query;
}): ReactElement {
    const { fleet } = usePage();
    const filtered = useFiltered();
    const rules = useRead(fleet.rules);
    const machines = targetsOf(entries, known, fleet.source === 'engine');
    return (
        <div className="fbar">
            <div className="fsels">
                {machines.size > 0 ? (
                    <Filter
                        label="Machine"
                        name="machine"
                        options={[...machines].map((one): Option => [one, one])}
                        query={query}
                    />
                ) : null}
                <Filter label="Rule" name="rule" options={rulesOf(rules)} query={query} />
                <Filter
                    label="Result"
                    name="result"
                    options={fleet.source === 'engine' ? ENGINE_RESULTS : RESULTS}
                    query={query}
                />
            </div>
            {query.night === undefined ? null : (
                <Chip
                    press={() => {
                        filtered(without(query, 'night'));
                    }}
                    solid
                >
                    {'Last night '}
                    <Icon name="x" />
                    <span className="vh-only">Remove this filter</span>
                </Chip>
            )}
            {KEYS.some((key) => query[key] !== undefined) ? (
                <Button
                    press={() => {
                        filtered({});
                    }}
                    small
                    weight="quiet"
                >
                    Clear
                </Button>
            ) : null}
        </div>
    );
}

function Unserved({
    read,
}: {
    readonly read: Read<Served<readonly JournalEntry[]>>;
}): ReactElement {
    const { announce } = usePage();
    return (
        <>
            <PageHead sub={<Cut />} title="Journal" />
            {read.kind === 'waiting' ? null : (
                <div className="blk">
                    <EmptyState
                        command={`${program} journal`}
                        docs={() => {
                            announce('The docs open in your browser');
                        }}
                        sentence={
                            read.kind === 'unread' ? read.said : 'The Journal is unavailable.'
                        }
                        verb={<Again read={read} />}
                    />
                </div>
            )}
        </>
    );
}

function Page({ route }: { readonly route: Route }): ReactElement {
    const { clock, fleet } = usePage();
    const journal = useRead(fleet.journal);
    const devices = useRead(fleet.devices);
    const query = route.page === 'journal' ? route.query : {};
    const now = clock();
    const entries =
        journal.kind === 'read' && !isUnserved(journal.value) ? journal.value : undefined;
    const known = knownOf(devices);
    return (
        <>
            <style href="window-journal" precedence="medium">
                {sheet}
            </style>
            {entries === undefined ? (
                <Unserved read={journal} />
            ) : (
                <>
                    <PageHead
                        sub={
                            <Cut date={stampOf(journal, now)}>
                                {entries.length === 0
                                    ? undefined
                                    : `Last action ${ago(now - Math.max(...entries.map((one) => one.at)), now)}`}
                            </Cut>
                        }
                        title="Journal"
                    />
                    <Bar entries={entries} known={known} query={query} />
                    <div className="blk">
                        <Lines
                            entries={entries}
                            key={JSON.stringify(query)}
                            known={known}
                            now={now}
                            query={query}
                        />
                    </div>
                </>
            )}
        </>
    );
}

export const module: PageModule = { Page, routes: ['journal'] };
