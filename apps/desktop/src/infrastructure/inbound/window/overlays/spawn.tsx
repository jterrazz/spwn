import { useEffect, useRef } from 'react';
import type { ReactElement, ReactNode, RefObject } from 'react';

import type { Command } from '../../../../application/fleet/commands.ts';
import { commandOf } from '../../../../application/fleet/commands.ts';
import type { CreationDefaults, Fleet, Job } from '../../../../application/fleet/gateway.ts';
import type { Device, LibraryEntry } from '../../../../application/fleet/model.ts';
import type { View } from '../../../../application/fleet/viewed.ts';
import type { Begin } from '../../../../application/gateway/work.ts';
import { I } from '../shell/controls.tsx';
import { CommandLine } from './command.tsx';
import { CountField, NameFields, OnField } from './fields.tsx';
import { enteredIn } from './focus.ts';
import { useGiving, writtenIn } from './giving.tsx';
import type { Giving } from './giving.tsx';
import { JobDetail, useJob } from './job.tsx';
import { Listed } from './listing.tsx';
import { Foot, Head, nothingOf, Notice, Refused, Waiting } from './notice.tsx';
import { Over } from './over.tsx';
import { picked, pickedOf } from './picking.ts';
import { Hardware, Resources, useDefaults } from './resources.tsx';
import type { Spawn } from './spawning.ts';
import { isHere, isMissing, planOf, sourceOf, spawnable, spawnCall, weighed } from './spawning.ts';
import { Unpicked, unpickedOn } from './unpicked.tsx';

export type Spawning = {
    readonly begin?: Begin;
    readonly job?: Fleet['job'];
    readonly composing?: Fleet['composing'];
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

// invariant: the spawn sheet is its own confirmation (F8 A): "Spawn it" stays closed while the name exists, ends with a
// invariant: dash, or the machines do not fit; Enter in Name spawns as the button does. While the image is not known to
// invariant: be on this Mac, Return only reaches the button, which is not focused on opening either.
// invariant: with nothing chosen yet, the first choice has the focus.
function useSettled(
    sheet: Spawning,
    spawn: Spawn,
    bare: boolean,
): RefObject<HTMLDivElement | null> {
    const { change } = sheet;
    const going = spawn.request !== undefined;
    const root = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const button = root.current?.querySelector<HTMLElement>('[data-spawn=""]:not(:disabled)');
        const selected = root.current?.querySelector<HTMLElement>('.lst [aria-selected=true]');
        const first = root.current?.querySelector<HTMLElement>('.lst [role=option]');
        (going ? root.current : (button ?? selected ?? first ?? root.current))?.focus();
    }, [bare, going]);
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
    const open = unpickedOn(view, spawn);
    const root = useSettled(sheet, spawn, open !== undefined);
    if (open !== undefined) {
        return <Unpicked {...sheet} device={open} root={root} spawn={spawn} />;
    }
    const entry = spawnable(view).find((one) => one.id === spawn.machinefile);
    const device = view.devices.find((one) => one.id === spawn.device);
    if (finished || entry === undefined || device === undefined) {
        const message = finished
            ? spawn.refusal
            : spawn.batch === undefined
              ? undefined
              : 'The source or device used for this request is unavailable. Reopen Machinefiles to choose one.';
        return <Notice close={close} message={message ?? nothingOf(view)} root={root} />;
    }
    const command = commandOf(spawnCall(view, entry, spawn, sheet.source), built);
    const going = spawn.request !== undefined;
    const chosen = (next: Spawn): void => {
        sheet.change({ ...next, proposed: false });
    };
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
            sheet={{ ...sheet, change: chosen, spawn }}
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

// value: whether the image is to download, and whether it may be, as while this Mac's images are not read.
function fetchingOf({ source, view }: Spawning, image: string | undefined) {
    const live = source === 'engine';
    return { downloads: live && isMissing(view, image), fetches: live && !isHere(view, image) };
}

// value: what the sheet reads of the file chosen, and what the press does with it: nothing while anything is waited for.
function useReady({ entry, going, reason, root, sheet }: ReadyProps) {
    const job = useJob(sheet, entry);
    const giving = useGiving(sheet, entry);
    const reading = job === undefined || giving?.kind === 'waiting';
    const waiting = reading && !going ? 'Reading the tools in this file…' : reason;
    const closed = waiting !== undefined;
    const go = (): void => {
        if (!closed) {
            sheet.go(job ?? undefined);
        }
    };
    const defaults = job === undefined || job?.defaults !== undefined ? undefined : sheet.defaults;
    const read = useDefaults({ ...sheet, defaults }, entry);
    // invariant: a size the file writes is never said to be the default one, even when the engine's plan names none.
    const known = { ...writtenIn(giving), ...(job?.defaults ?? read) };
    const { downloads, fetches } = fetchingOf(sheet, sheet.spawn.options?.image ?? known.image);
    const entered = enteredIn({ fetches, go, root });
    return { closed, downloads, entered, fetches, giving, go, job, known, reading, waiting };
}

function Ready(props: ReadyProps): ReactElement {
    const { close, going, root, sheet } = props;
    const { view, spawn } = sheet;
    const ready = useReady(props);
    const { closed, downloads, entered, fetches, giving, go, job, known, reading, waiting } = ready;
    const live = sheet.source === 'engine';
    const solo = spawnable(view).length === 1;
    return (
        <Over close={close} submit={entered}>
            <div
                aria-labelledby="new-machine-title"
                aria-modal="true"
                className={solo ? 'sheet wide enter' : 'sheet xl enter'}
                ref={root}
                role="dialog"
                tabIndex={-1}
            >
                <div className="sheader">
                    <h2 id="new-machine-title">New machine</h2>
                    <span className="spawn-host">
                        <I n="device" />
                        <span>{props.device.name}</span>
                    </span>
                </div>
                <Entries
                    {...props}
                    closed={closed}
                    giving={giving}
                    go={entered}
                    job={job}
                    known={known}
                    solo={solo}
                />
                <Refused said={spawn.refusal} />
                <Waiting said={waiting} wait={going || reading} />
                <Foot
                    close={close}
                    closed={closed}
                    createOnly={live && job === null}
                    downloads={downloads}
                    fetches={fetches}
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
        readonly giving: Giving;
        readonly go: () => void;
        readonly job: Job | null | undefined;
        readonly known: CreationDefaults;
        readonly solo: boolean;
    },
): ReactElement {
    const { sheet, command, device, entry, giving, going, closed, go, job, known, solo } = props;
    const { change, view, spawn } = sheet;
    const live = sheet.source === 'engine';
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
                    giving={giving}
                    go={go}
                    job={job}
                    known={known}
                    sheet={sheet}
                />
            ) : (
                <Detail command={command} device={device} entry={entry} go={go} sheet={sheet} />
            )}
        </div>
    );
}
