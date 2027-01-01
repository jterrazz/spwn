import { useEffect, useState } from 'react';
import type { ReactElement } from 'react';

import type { Command } from '../../../../application/fleet/commands.ts';
import { readJob } from '../../../../application/fleet/creation.ts';
import type { CreationDefaults, Job } from '../../../../application/fleet/gateway.ts';
import type { Device, LibraryEntry } from '../../../../application/fleet/model.ts';
import { asksAgain, covers, imaged } from '../../../../application/fleet/setup.ts';
import { CommandLine } from './command.tsx';
import { NameFields, OnField } from './fields.tsx';
import { Foretold, Unknowns } from './foretold.tsx';
import { Given } from './giving.tsx';
import { Head } from './notice.tsx';
import { Hardware, Sizes } from './resources.tsx';
import type { Spawning } from './spawn.tsx';
import { sourceOf, weighed } from './spawning.ts';
import { Steps, stepsOf } from './steps.tsx';

// invariant: what was read is that of one file: the sheet is made anew for another, so nothing of it is kept.
export function useJob(sheet: Spawning, entry: LibraryEntry) {
    const { job, begin } = sheet;
    const available = entry.kind === 'machinefile' ? job : undefined;
    const [read, set] = useState<Job | null>();
    useEffect(() => {
        if (!available || !begin) {
            return;
        }
        let active = true;
        begin(async () => {
            const result = await readJob(available, entry.id);
            if (active) {
                set(result ?? null);
            }
        });
        return () => {
            active = false;
        };
    }, [available, begin, entry.id]);
    if (!available || !begin) {
        return null;
    }
    const again = sheet.spawn.reread;
    if (again?.file === entry.id) {
        return again.job ?? null;
    }
    return read;
}

type Props = {
    readonly sheet: Spawning;
    readonly entry: LibraryEntry;
    readonly device: Device;
    readonly command: Command;
    readonly job: Job | null | undefined;
    readonly closed: boolean;
    readonly go: () => void;
};

function said(entry: LibraryEntry, job: Job | null | undefined): string {
    if (job) {
        return asksAgain(job)
            ? 'One click covers this. You then review the rest:'
            : 'One click covers this list. Spwn asks before anything else.';
    }
    if (entry.kind === 'image') {
        return 'This image has no setup file. Add one later from its page.';
    }
    return job === null
        ? 'Spwn cannot verify what this file installs or lets its machine do. You review it after creation.'
        : 'Reading the tools in this file…';
}

type Detail = Props & { readonly known: CreationDefaults };

export function JobDetail(props: Detail): ReactElement {
    const { device, sheet, entry, go, known } = props;
    const { change, spawn, view } = sheet;
    const job = props.job ? imaged(props.job, spawn.options?.image) : undefined;
    const weighs = weighed(view, entry, spawn);
    const steps = stepsOf({
        count: spawn.count,
        device: device.name,
        images: view.images,
        job,
        library: view.library,
        values: { ...known, ...spawn.options },
    });
    return (
        <div className="det job">
            <Head entry={entry} says={entry.sentence} />
            <NameFields
                change={change}
                entered={(event) => {
                    if (event.key === 'Enter') {
                        event.preventDefault();
                        go();
                    }
                }}
                entry={entry}
                spawn={spawn}
                view={view}
                weighs={weighs}
            />
            <div className="job-plan">
                {props.job?.foreseen === undefined ? null : (
                    <Given later={!covers(job)} seen={props.job.foreseen} />
                )}
                <Steps steps={steps.filter((one) => !one.later)} />
                <p className="hint">{said(entry, job ?? props.job)}</p>
                {steps.some((one) => one.later) ? (
                    <Steps label="After your review" steps={steps.filter((one) => one.later)} />
                ) : null}
                {job?.foreseen === undefined ? null : <Foretold seen={job.foreseen} />}
            </div>
            <Details {...props} job={job} />
        </div>
    );
}

function Details({ sheet, entry, device, command, known, job, closed }: Detail): ReactElement {
    const { change, spawn, view } = sheet;
    const weighs = weighed(view, entry, spawn);
    return (
        <details className="job-details">
            <summary className="lnk">Details</summary>
            <div className="job-fields">
                <label className="fld">
                    <span>Source</span>
                    <input readOnly value={sourceOf(entry, spawn, sheet.source)} />
                </label>
                <OnField
                    change={change}
                    device={device}
                    entry={entry}
                    spawn={spawn}
                    view={view}
                    weighs={weighs}
                />
                {device.local && sheet.hardware ? <Hardware follow={sheet.hardware} /> : null}
                <Sizes known={known} sheet={sheet} />
                {job?.foreseen === undefined ? null : <Unknowns seen={job.foreseen} />}
                <CommandLine command={command} copy={sheet.copy} />
                {entry.kind === 'machinefile' ? (
                    <p className="hint">The computer follows this file. Nothing runs by itself.</p>
                ) : null}
                {job ? (
                    <div className="job-only">
                        <button
                            className="btn"
                            disabled={closed}
                            onClick={() => {
                                sheet.go();
                            }}
                            type="button"
                        >
                            Create only
                        </button>
                        <p className="hint">
                            Makes the machine and gives it nothing. You review the file later.
                        </p>
                    </div>
                ) : null}
            </div>
        </details>
    );
}
