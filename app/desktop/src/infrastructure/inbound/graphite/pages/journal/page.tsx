import { Button, Chip, Dot, PageHead } from '@spwn/components/graphite';
import { Fragment } from 'react';
import type { ReactElement } from 'react';

import type { JournalEntry, Rules } from '../../../../../application/fleet/model.ts';
import type { Read, Served } from '../../../../../application/fleet/read.ts';
import { isUnserved } from '../../../../../application/fleet/read.ts';
import { dur } from '../../../../../application/fleet/said.ts';
import type { Query, Route } from '../../../../../application/routes/route.ts';
import { EmptyState } from '../../parts/empty.tsx';
import { Icon } from '../../parts/icons.tsx';
import { useRead, useFleet } from '../../shell/fleeted.tsx';
import type { PageModule } from '../../shell/modules.ts';
import { useAnnounce, useNavigation } from '../../shell/navigation.tsx';
import { agoOf, grouped, matching, stamped } from './lines.ts';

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
    const { filter } = useNavigation();
    const current = query[name];
    return (
        <select
            aria-label={label}
            className={current === undefined ? 'fsel' : 'fsel on'}
            onChange={(event) => {
                const { [name]: dropped, ...rest } = query;
                void dropped;
                filter({
                    page: 'journal',
                    query: event.target.value === '' ? rest : { ...rest, [name]: event.target.value },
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
    const { open } = useNavigation();
    return (
        <div className="hl">
            <time dateTime={new Date(entry.at).toISOString()} title={stamped(entry.at, now)}>
                {agoOf(now - entry.at, now)}
            </time>
            <span className="who">{entry.who}</span>
            <span className="what">
                {entry.result === 'retried' ? <Dot tone="warn" /> : null}
                <span>{entry.what}</span>
                {known.has(entry.where) ? (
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
            <span className="du">{dur(entry.duration)}</span>
        </div>
    );
}

function rulesOf(read: Read<Served<Rules>>): readonly Option[] {
    if (read.kind !== 'read' || isUnserved(read.value)) {
        return [];
    }
    return read.value.rules.map((rule, at): Option => [String(at), rule.sentence.replace(/\.$/u, '')]);
}

function Page({ route }: { readonly route: Route }): ReactElement {
    const { clock, fleet } = useFleet();
    const announce = useAnnounce();
    const { filter } = useNavigation();
    const journal = useRead(fleet.journal);
    const devices = useRead(fleet.devices);
    const rules = useRead(fleet.rules);
    const query = route.page === 'journal' ? route.query : {};
    const now = clock();
    const docs = (): void => {
        announce('The docs open in your browser');
    };
    const entries = journal.kind === 'read' && !isUnserved(journal.value) ? journal.value : undefined;
    if (entries === undefined) {
        return (
            <>
                <style>{sheet}</style>
                <PageHead title="Journal" />
                {journal.kind === 'waiting' ? null : (
                    <div className="blk">
                        <EmptyState
                            command="spwn journal"
                            docs={docs}
                            sentence={
                                journal.kind === 'unread'
                                    ? journal.said
                                    : 'The journal is not read from the engine yet.'
                            }
                        />
                    </div>
                )}
            </>
        );
    }
    const shown = entries.filter(matching(query));
    const known = new Set(
        devices.kind === 'read'
            ? devices.value.flatMap((device) => [
                  device.id,
                  ...(isUnserved(device.machines) ? [] : device.machines.map((one) => one.id)),
              ])
            : [],
    );
    const machines = [
        ...new Set(entries.map((one) => one.where).filter((one) => known.has(one) || one.startsWith('tmp-'))),
    ];
    const any = KEYS.some((key) => query[key] !== undefined);
    const last = Math.max(...entries.map((one) => one.at));
    const clear = (): void => {
        filter({ page: 'journal', query: {} });
    };
    return (
        <>
            <style>{sheet}</style>
            <PageHead
                sub={entries.length === 0 ? undefined : `Last action ${agoOf(now - last, now)}`}
                title="Journal"
            />
            <div className="fbar">
                <Filter
                    label="Machine"
                    name="machine"
                    options={machines.map((one): Option => [one, one])}
                    query={query}
                />
                <Filter label="Rule" name="rule" options={rulesOf(rules)} query={query} />
                <Filter
                    label="Result"
                    name="result"
                    options={[
                        ['done', 'Done'],
                        ['retried', 'Retried'],
                    ]}
                    query={query}
                />
                {query.night === undefined ? null : (
                    <Chip
                        press={() => {
                            const { night: dropped, ...rest } = query;
                            void dropped;
                            filter({ page: 'journal', query: rest });
                        }}
                        solid
                    >
                        {'Last night '}
                        <Icon name="x" />
                        <span className="vh-only">Remove this filter</span>
                    </Chip>
                )}
                {any ? (
                    <Button press={clear} small weight="quiet">
                        Clear
                    </Button>
                ) : null}
            </div>
            <div className="blk">
                {shown.length === 0 ? (
                    <EmptyState
                        command="spwn journal"
                        docs={docs}
                        sentence="No action matches these filters."
                        verb={
                            <Button press={clear} small>
                                Clear the filters
                            </Button>
                        }
                    />
                ) : (
                    grouped(shown, now).map((group) => (
                        <Fragment key={group.title}>
                            <div className="day">{group.title}</div>
                            {group.lines.map((entry) => (
                                <Line entry={entry} key={`${entry.at}${entry.what}`} known={known} now={now} />
                            ))}
                        </Fragment>
                    ))
                )}
            </div>
        </>
    );
}

export const module: PageModule = { Page, routes: ['journal'] };
