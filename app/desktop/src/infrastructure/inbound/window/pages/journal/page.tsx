import { Button, Chip, Dot, PageHead } from '@spwn/components/graphite';
import { Fragment } from 'react';
import type { ReactElement } from 'react';

import type { Device, JournalEntry, Rules } from '../../../../../application/fleet/model.ts';
import type { Read, Served } from '../../../../../application/fleet/read.ts';
import { isUnserved } from '../../../../../application/fleet/read.ts';
import { ago, dur, stamp } from '../../../../../application/fleet/said.ts';
import type { Query, Route } from '../../../../../application/routes/route.ts';
import { EmptyState } from '../../parts/empty.tsx';
import { Icon } from '../../parts/icons.tsx';
import { usePage, useRead } from '../../shell/context.tsx';
import type { PageModule } from '../../shell/modules.ts';
import { grouped, matching, without } from './lines.ts';
import { ReadNote } from './note.tsx';

import sheet from './journal.css?inline';

const KEYS = ['machine', 'rule', 'result', 'night'] as const;

const DOCS = 'The docs open in your browser';

const RESULTS: readonly Option[] = [
    ['done', 'Done'],
    ['retried', 'Retried'],
];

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

function Line({
    entry,
    known,
    now,
}: {
    readonly entry: JournalEntry;
    readonly known: ReadonlySet<string>;
    readonly now: number;
}): ReactElement {
    const { open } = usePage();
    return (
        <div className="hl">
            <time dateTime={new Date(entry.at).toISOString()} title={stamp(entry.at, now)}>
                {ago(now - entry.at, now)}
            </time>
            <span className="who">{entry.who}</span>
            <span className="what">
                {entry.result === 'retried' ? <Dot tone="warn" /> : null}
                <span>{entry.what}</span>
                {entry.output === undefined ? null : (
                    <details>
                        <summary>Manager output</summary>
                        <pre>{entry.output}</pre>
                    </details>
                )}
                {entry.where === '' ? null : known.has(entry.where) ? (
                    <button
                        className="nbtn"
                        onClick={() => {
                            open({ machine: entry.where, page: 'machine', tab: 'overview' });
                        }}
                        type="button"
                    >
                        <span className="nm">{`· ${entry.where}`}</span>
                    </button>
                ) : (
                    <span className="t3">{`· ${entry.where}`}</span>
                )}
            </span>
            <span className="du">{entry.where === '' ? '—' : dur(entry.duration)}</span>
        </div>
    );
}

function rulesOf(read: Read<Served<Rules>>): readonly Option[] {
    if (read.kind !== 'read' || isUnserved(read.value)) {
        return [];
    }
    return read.value.rules.map((rule, at): Option => [
        String(at),
        rule.sentence.replace(/\.$/u, ''),
    ]);
}

function knownOf(devices: Read<readonly Device[]>): ReadonlySet<string> {
    return new Set(
        devices.kind === 'read'
            ? devices.value.flatMap((device) => [
                  device.id,
                  ...(isUnserved(device.machines) ? [] : device.machines.map((one) => one.id)),
              ])
            : [],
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
    const { filter, fleet } = usePage();
    const rules = useRead(fleet.rules);
    const machines = new Set(
        entries.map((one) => one.where).filter((one) => known.has(one) || one.startsWith('tmp-')),
    );
    return (
        <div className="fbar">
            <Filter
                label="Machine"
                name="machine"
                options={[...machines].map((one): Option => [one, one])}
                query={query}
            />
            <Filter label="Rule" name="rule" options={rulesOf(rules)} query={query} />
            <Filter label="Result" name="result" options={RESULTS} query={query} />
            {query.night === undefined ? null : (
                <Chip
                    press={() => {
                        filter({ page: 'journal', query: without(query, 'night') });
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
                        filter({ page: 'journal', query: {} });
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

function Lines({
    entries,
    known,
    now,
    query,
}: {
    readonly entries: readonly JournalEntry[];
    readonly known: ReadonlySet<string>;
    readonly now: number;
    readonly query: Query;
}): ReactElement {
    const { announce, filter } = usePage();
    const shown = entries.filter(matching(query));
    if (shown.length === 0) {
        return (
            <EmptyState
                command="spwn journal"
                docs={() => {
                    announce(DOCS);
                }}
                sentence="No action matches these filters."
                verb={
                    <Button
                        press={() => {
                            filter({ page: 'journal', query: {} });
                        }}
                        small
                    >
                        Clear the filters
                    </Button>
                }
            />
        );
    }
    return (
        <>
            {grouped(shown, now).map((group) => (
                <Fragment key={group.title}>
                    <div className="day">{group.title}</div>
                    {group.lines.map((entry) => (
                        <Line
                            entry={entry}
                            key={`${entry.at}${entry.what}`}
                            known={known}
                            now={now}
                        />
                    ))}
                </Fragment>
            ))}
        </>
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
            <PageHead title="Journal" />
            {read.kind === 'waiting' ? null : (
                <div className="blk">
                    <EmptyState
                        command="spwn journal"
                        docs={() => {
                            announce(DOCS);
                        }}
                        sentence={
                            read.kind === 'unread'
                                ? read.said
                                : 'The journal is not read from the engine yet.'
                        }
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
                            entries.length === 0
                                ? undefined
                                : `Last action ${ago(now - Math.max(...entries.map((one) => one.at)), now)}`
                        }
                        title="Journal"
                    />
                    <ReadNote read={journal} />
                    <Bar entries={entries} known={known} query={query} />
                    <div className="blk">
                        <Lines entries={entries} known={known} now={now} query={query} />
                    </div>
                </>
            )}
        </>
    );
}

export const module: PageModule = { Page, routes: ['journal'] };
