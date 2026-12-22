import { useEffect, useState } from 'react';
import type { ReactElement } from 'react';

import type { Command } from '../../../../application/fleet/commands.ts';
import type { CreationDefaults, Job } from '../../../../application/fleet/gateway.ts';
import type { Device, LibraryEntry } from '../../../../application/fleet/model.ts';
import { CommandLine } from './command.tsx';
import { NameFields, OnField } from './fields.tsx';
import { Head } from './notice.tsx';
import { Hardware, preview, Sizes } from './resources.tsx';
import type { Spawning } from './spawn.tsx';
import { sourceOf, weighed } from './spawning.ts';

export function useJob(sheet: Spawning, entry: LibraryEntry) {
    const { job, begin } = sheet;
    const available = entry.source === 'spwn' && entry.kind === 'machinefile' ? job : undefined;
    const [read, set] = useState<Job | null>();
    useEffect(() => {
        if (!available || !begin) {
            return;
        }
        let active = true;
        const show = (value?: Job): void => {
            if (active) {
                set(value ?? null);
            }
        };
        begin(async () => {
            try {
                show(await available(entry.id));
            } catch {
                show();
            }
        });
        return () => {
            active = false;
        };
    }, [available, begin, entry.id]);
    return available && begin ? read : null;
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

function JobPlan({ sheet, entry, device, job }: Props): ReactElement {
    const many = sheet.spawn.count > 1;
    const what = many ? `these ${String(sheet.spawn.count)} computers` : 'this computer';
    if (!job) {
        const missing =
            entry.kind === 'image'
                ? 'This image has no setup file.'
                : job === null
                  ? 'Spwn cannot verify the file and its tools before creation.'
                  : 'Reading the tools in this file…';
        return (
            <p>
                {missing} Create {what} on {device.name} and leave {many ? 'them' : 'it'} stopped.
            </p>
        );
    }
    const tools = job.tools.map((one) =>
        [one.name.slice(6), one.version].filter(Boolean).join(' '),
    );
    return (
        <div className="job-plan">
            <p>
                Create {what} on {device.name}, start {many ? 'them' : 'it'}, install {tools.length}{' '}
                {tools.length === 1 ? 'tool' : 'tools'} and run checks.
            </p>
            <strong>{tools.join(' · ')}</strong>
            {job.packs.length ? (
                <p>
                    Spwn can’t list what’s inside{' '}
                    {job.packs.map((name) => name.slice(6)).join(', ')}. Review any extra steps
                    before installation.
                </p>
            ) : (
                <p className="hint">Spwn will ask before any extra changes.</p>
            )}
        </div>
    );
}

type Detail = Props & { readonly known: CreationDefaults };

export function JobDetail(props: Detail): ReactElement {
    const { sheet, entry, go, known } = props;
    const { change, spawn, view } = sheet;
    const weighs = weighed(view, entry, spawn);
    const image = preview(sheet, { ...known, ...spawn.options });
    return (
        <div className="det">
            <Head entry={entry} />
            <p>{entry.sentence}</p>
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

            <span className="hint">{image.title}</span>
            <JobPlan {...props} />
            <Details {...props} />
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
                <CommandLine command={command} copy={sheet.copy} />
                {entry.kind === 'machinefile' ? (
                    <p>The computer follows this file. Its schedule may run later.</p>
                ) : null}
                {job ? (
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
                ) : null}
            </div>
        </details>
    );
}
