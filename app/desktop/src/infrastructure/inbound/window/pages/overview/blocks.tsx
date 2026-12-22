import { Button, Section } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import type {
    JournalEntry,
    LibraryEntry,
    MachineChecks,
    Rules,
} from '../../../../../application/fleet/model.ts';
import { isOlder } from '../../../../../application/fleet/read.ts';
import type { Read, Served } from '../../../../../application/fleet/read.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import { useOverlays } from '../../overlays/overlaid.tsx';
import { agedOf } from '../../parts/aged.ts';
import { Icon } from '../../parts/icons.tsx';
import { olderSaid } from '../../parts/older.tsx';
import { onEnter } from './linked.ts';
import { tileOf } from './older.ts';
import { checksTile, jobsOf, rulesTile } from './post.ts';
import type { Job } from './post.ts';
import { SummaryTile } from './tiles.tsx';

function JobCard({
    job,
    open,
}: {
    readonly job: Job;
    readonly open: (route: Route) => void;
}): ReactElement {
    const go = (): void => {
        open({ id: job.id, page: 'machinefile' });
    };
    return (
        <div
            aria-label={job.label}
            className="pcard lite"
            onClick={go}
            onKeyDown={onEnter(go)}
            role="link"
            tabIndex={0}
        >
            <span className="htile">
                <Icon name={job.icon} />
            </span>
            <div className="pn">{job.name}</div>
        </div>
    );
}

export function Summary({
    now,
    health,
    journal,
    memoryless,
    open,
    rules,
}: {
    readonly health: Read<Served<readonly MachineChecks[]>>;
    readonly now: number;
    readonly journal: readonly JournalEntry[] | undefined;
    readonly open: (route: Route) => void;
    readonly memoryless: boolean;
    readonly rules: Read<Served<Rules>>;
}): ReactElement {
    const older = olderSaid({
        'check results': isOlder(health),
        rules: isOlder(rules),
        'free memory': memoryless,
    });
    return (
        <section aria-label="Health and rules" className="sx">
            {older === undefined ? null : <p className="t2">{older}</p>}
            <div className="sums">
                {isOlder(health) ? null : (
                    <SummaryTile
                        aged={agedOf(health, now)}
                        open={() => {
                            open({ page: 'health' });
                        }}
                        tile={tileOf(health, checksTile)}
                        title="Checks"
                    />
                )}
                {isOlder(rules) ? null : (
                    <SummaryTile
                        aged={agedOf(rules, now)}
                        open={() => {
                            open({ page: 'rules' });
                        }}
                        tile={tileOf(rules, (value) => rulesTile(value, journal, now))}
                        title="Rules"
                    />
                )}
            </div>
        </section>
    );
}

// value: the spawn sheet is lot UI-11's; until it lands, Other… says so in the live region.
export function Spawn({
    library,
    open,
}: {
    readonly library: readonly LibraryEntry[];
    readonly open: (route: Route) => void;
}): ReactElement {
    const overlays = useOverlays();
    if (jobsOf(library).length === 0) {
        return (
            <button
                className="lnk"
                onClick={() => {
                    open({ page: 'library', query: {} });
                }}
                type="button"
            >
                Open the Library
            </button>
        );
    }
    return (
        <Section
            action={
                <Button
                    press={() => {
                        open({ page: 'library', query: {} });
                    }}
                    small
                >
                    Library
                </Button>
            }
            bare
            title="Spawn"
        >
            <div className="pgrid spawn">
                {jobsOf(library).map((job) => (
                    <JobCard job={job} key={job.id} open={open} />
                ))}
                <button
                    className="pcard other"
                    onClick={(event) => {
                        overlays.spawn(undefined, event.currentTarget);
                    }}
                    type="button"
                >
                    <span className="htile">
                        <Icon name="plus" />
                    </span>
                    <span className="pn">Other…</span>
                </button>
            </div>
        </Section>
    );
}
