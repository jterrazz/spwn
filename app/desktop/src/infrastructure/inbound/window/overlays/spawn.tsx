import { useEffect, useRef } from 'react';
import type { ReactElement, ReactNode, RefObject } from 'react';

import type { Command } from '../../../../application/fleet/commands.ts';
import { commandOf } from '../../../../application/fleet/commands.ts';
import type { Fleet, Job } from '../../../../application/fleet/gateway.ts';
import type { Device, LibraryEntry } from '../../../../application/fleet/model.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import type { View } from '../../../../application/fleet/viewed.ts';
import type { Begin } from '../../../../application/gateway/work.ts';
import { CommandLine } from './command.tsx';
import { CountField, NameFields, OnField } from './fields.tsx';
import { spawnOf } from './held.ts';
import { JobDetail, useJob } from './job.tsx';
import { Listed } from './listing.tsx';
import { Foot, Head, Notice } from './notice.tsx';
import { Over } from './over.tsx';
import { Hardware, Resources, useDefaults } from './resources.tsx';
import type { Spawn } from './spawning.ts';
import { fitOf, freeOn, planOf, sourceOf, spawnable, spawnCall, weighed } from './spawning.ts';

export type Spawning = {
    readonly begin?: Begin;
    readonly job?: Fleet['job'];
    readonly defaults?: Fleet['defaults'];
    readonly hardware?: Fleet['device'];
    readonly built: (name: string) => boolean;
    readonly change: (spawn: Spawn) => void;
    readonly close: () => void;
    readonly copy: (line: string) => void;
    readonly go: (job?: Job) => void;
    readonly source: 'engine' | 'fixture';
    readonly spawn: Spawn;
    readonly view: View;
};

// value: picking another Machinefile clears the name, and moves to the device it fits on when it does not fit here.
function picked(view: View, spawn: Spawn, device: Device, machinefile: string): Spawn {
    const entry = spawnable(view).find((one) => one.id === machinefile);
    const memory = entry === undefined ? undefined : servedOf(entry.memory);
    const free = freeOn(view, device);
    const fit = entry === undefined ? undefined : fitOf(view, entry);
    const short = memory !== undefined && free !== undefined && free < memory * spawn.count;
    const moved = short && fit?.fits === true ? fit.device : spawn.device;
    return { ...spawn, device: moved, machinefile, name: '', options: undefined };
}

function Detail(
    props: Pick<ReadyProps, 'command' | 'device' | 'entry' | 'sheet'> & { readonly go: () => void },
): ReactElement {
    const { command, device, entry, sheet, go } = props;
    const { change, spawn, view, copy } = sheet;
    const weighs = weighed(view, entry, spawn);
    const entered = (event: {
        readonly key: string;
        readonly preventDefault: () => void;
    }): void => {
        if (event.key === 'Enter') {
            event.preventDefault();
            go();
        }
    };
    return (
        <div className="det">
            <Head entry={entry} />
            <OnField
                change={change}
                device={device}
                entry={entry}
                spawn={spawn}
                view={view}
                weighs={weighs}
            />
            {device.local && sheet.hardware ? <Hardware follow={sheet.hardware} /> : null}
            <NameFields
                change={change}
                entered={entered}
                entry={entry}
                origin={sourceOf(entry, spawn, sheet.source)}
                spawn={spawn}
                view={view}
                weighs={weighs}
            />
            <CountField change={change} spawn={spawn} />
            <Resources
                entry={entry}
                key={entry.id}
                lines={planOf(entry, device.name, spawn.count)}
                sheet={sheet}
            />
            <div id="sp-cli">
                <CommandLine command={command} copy={copy} />
            </div>
        </div>
    );
}

// value: the spawn the sheet draws: the one opened, its Machinefile and its device picked again when the Library or
// value: the devices were not read as it opened.
function pickedOf(view: View, spawn: Spawn): Spawn {
    const known =
        spawnable(view).some((one) => one.id === spawn.machinefile) &&
        view.devices.some((one) => one.id === spawn.device);
    if (known || spawn.batch !== undefined) {
        return spawn;
    }
    const opened = spawnOf(
        { view },
        {
            ...(spawn.machinefile === '' ? {} : { machinefile: spawn.machinefile }),
            ...(spawn.device === '' ? {} : { on: spawn.device }),
        },
    );
    return opened.machinefile === spawn.machinefile && opened.device === spawn.device
        ? spawn
        : { ...spawn, device: opened.device, machinefile: opened.machinefile };
}

// value: why nothing can be spawned yet, in words: the Library not read, no creation source, no device that
// value: answers.
export function nothingOf(view: View): string {
    if (view.library.length === 0) {
        return 'The Library is not read yet, so there is no Machinefile to spawn from. It is asked again now.';
    }
    if (spawnable(view).length === 0) {
        return 'The Library has no image or available Machinefile to spawn from.';
    }
    return 'No device answers, so there is nowhere to spawn a machine.';
}

// invariant: the spawn sheet is its own confirmation (F8 A): "Spawn it" stays closed while the name exists, ends with a
// invariant: dash, or the machines do not fit; Enter in Name spawns as the button does.
function useSettled(sheet: Spawning, spawn: Spawn): RefObject<HTMLDivElement | null> {
    const { change } = sheet;
    const going = spawn.request !== undefined;
    const root = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const button = root.current?.querySelector<HTMLElement>('[data-spawn]:not(:disabled)');
        const selected = root.current?.querySelector<HTMLElement>('.lst [aria-selected=true]');
        (going ? root.current : (button ?? selected))?.focus();
    }, [going]);
    useEffect(() => {
        if (spawn.machinefile !== sheet.spawn.machinefile || spawn.device !== sheet.spawn.device) {
            change(spawn);
        }
    }, [spawn, sheet.spawn, change]);
    return root;
}

export function SpawnSheet(sheet: Spawning): ReactNode {
    const { built, close, view } = sheet;
    const finished = sheet.spawn.count === 0;
    const spawn = finished ? sheet.spawn : pickedOf(view, sheet.spawn);
    const root = useSettled(sheet, spawn);
    const entry = spawnable(view).find((one) => one.id === spawn.machinefile);
    const device = view.devices.find((one) => one.id === spawn.device);
    if (finished || entry === undefined || device === undefined) {
        const message = finished
            ? spawn.refusal
            : spawn.batch === undefined
              ? undefined
              : 'The source or device used for this request is unavailable. Reopen the Library to choose one.';
        return <Notice close={close} message={message ?? nothingOf(view)} root={root} />;
    }
    const command = commandOf(spawnCall(view, entry, spawn, sheet.source), built);
    const going = spawn.request !== undefined;
    const reason = going
        ? 'Waiting for the engine to accept this request.'
        : (weighed(view, entry, spawn).reason ??
          ('waits' in command
              ? 'Only this Mac can create a guest. Select this Mac or wait for the engine to answer.'
              : undefined));

    return (
        <Ready
            close={close}
            command={command}
            device={device}
            entry={entry}
            going={going}
            key={entry.id}
            reason={reason}
            root={root}
            sheet={{ ...sheet, spawn }}
        />
    );
}

type ReadyProps = {
    readonly close: () => void;
    readonly command: Command;
    readonly device: Device;
    readonly entry: LibraryEntry;
    readonly going: boolean;
    readonly reason: string | undefined;
    readonly root: RefObject<HTMLDivElement | null>;
    readonly sheet: Spawning;
};
function Ready(props: ReadyProps): ReactElement {
    const { close, entry, going, reason, root, sheet } = props;
    const { view, spawn } = sheet;
    const job = useJob(sheet, entry);
    const live = sheet.source === 'engine';
    const solo = spawnable(view).length === 1;
    const waiting = job === undefined && !going ? 'Reading the tools in this file…' : reason;
    const closed = waiting !== undefined;
    const go = (): void => {
        if (!closed) {
            sheet.go(job ?? undefined);
        }
    };
    return (
        <Over close={close}>
            <div
                aria-labelledby="sh-t"
                aria-modal="true"
                className={solo ? 'sheet wide enter' : 'sheet xl enter'}
                ref={root}
                role="dialog"
                tabIndex={going ? -1 : undefined}
            >
                <div className="sheader">
                    <h2>Spawn a computer</h2>
                </div>
                <Entries {...props} closed={closed} go={go} job={job} solo={solo} />
                {spawn.refusal !== undefined && spawn.refusal !== '' ? (
                    <div className="spawn-refusal warnline">{spawn.refusal}</div>
                ) : null}
                {waiting === undefined ? null : (
                    <div
                        className={`spawn-refusal ${going || job === undefined ? 'spawn-wait' : 'warnline'}`}
                        id="spawn-reason"
                        role="status"
                    >
                        {waiting}
                    </div>
                )}
                <Foot
                    close={close}
                    closed={closed}
                    createOnly={live && job === null}
                    go={go}
                    spawn={spawn}
                />
            </div>
        </Over>
    );
}

function Entries(
    props: ReadyProps & {
        readonly closed: boolean;
        readonly go: () => void;
        readonly job: Job | null | undefined;
        readonly solo: boolean;
    },
): ReactElement {
    const { sheet, command, device, entry, going, closed, go, job, solo } = props;
    const { change, view, spawn } = sheet;
    const live = sheet.source === 'engine';
    const known = useDefaults(
        { ...sheet, defaults: job === null ? sheet.defaults : undefined },
        entry,
    );
    return (
        <div className="spw" data-solo={solo || undefined} inert={going}>
            {solo ? null : (
                <Listed
                    choose={(id) => {
                        change(picked(view, spawn, device, id));
                    }}
                    picked={entry.id}
                    view={view}
                />
            )}
            {live ? (
                <JobDetail
                    closed={closed}
                    command={command}
                    device={device}
                    entry={entry}
                    go={go}
                    job={job}
                    known={job?.defaults ?? known}
                    sheet={sheet}
                />
            ) : (
                <Detail command={command} device={device} entry={entry} go={go} sheet={sheet} />
            )}
        </div>
    );
}
