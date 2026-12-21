import { useEffect, useRef } from 'react';
import type { ReactElement, ReactNode, RefObject } from 'react';

import type { Command } from '../../../../application/fleet/commands.ts';
import { commandOf } from '../../../../application/fleet/commands.ts';
import type { Device, LibraryEntry } from '../../../../application/fleet/model.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import type { View } from '../../../../application/fleet/viewed.ts';
import { Icon } from '../parts/icons.tsx';
import { CommandLine } from './command.tsx';
import { Resources } from './resources.tsx';
import type {Fleet} from '../../../../application/fleet/gateway.ts';
import { CountField, NameFields, OnField } from './fields.tsx';
import { spawnOf } from './held.ts';
import { iconOf, Listed, Plan } from './listing.tsx';
import { Over } from './over.tsx';
import type { Spawn } from './spawning.ts';
import { fitOf, freeOn, planOf, spawnable, spawnCall, spawnLabel, weighed } from './spawning.ts';

export type Spawning = {
    readonly defaults?:Fleet['defaults'];
    readonly built: (name: string) => boolean;
    readonly change: (spawn: Spawn) => void;
    readonly close: () => void;
    readonly copy: (line: string) => void;
    readonly go: () => void;
    readonly source: 'engine' | 'fixture';
    readonly spawn: Spawn;
    readonly view: View;
};

function Head({ entry }: { readonly entry: LibraryEntry }): ReactElement {
    const licence = servedOf(entry.licence);
    const why = `Not proven by a real spawn yet${licence === undefined ? '' : `: needs ${licence.toLowerCase()}`}`;
    return (
        <div className="ph" style={{ gap: 'var(--sp3)' }}>
            <span className="htile">
                <Icon name={iconOf(entry)} />
            </span>
            <div style={{ alignItems: 'center', display: 'flex', gap: 'var(--sp2)', minWidth: 0 }}>
                <h2 id="sh-t" title={entry.sentence}>
                    {entry.name}
                </h2>
                {servedOf(entry.proof) === 'preview' ? (
                    <span className="chip pv" title={why}>
                        Preview
                    </span>
                ) : null}
            </div>
        </div>
    );
}

function Foot({
    close,
    closed,
    go,
    spawn,
}: {
    readonly close: () => void;
    readonly closed: boolean;
    readonly go: () => void;
    readonly spawn: Spawn;
}): ReactElement {
    const going = spawn.request !== undefined;
    const ticks = (
        <span className="ticks">
            <i />
            <i />
            <i />
            <i />
        </span>
    );
    return (
        <div className="ft bar">
            <button aria-describedby={going?'spawn-reason':undefined} className="btn" disabled={going} onClick={close} type="button">
                Cancel
            </button>
            <button aria-describedby={closed?'spawn-reason':undefined} className="btn pri" data-spawn="" disabled={closed} onClick={go} type="button">
                {going ? (
                    <>{ticks}Spawning…</>
                ) : (
                    <>
                        <Icon name="plus" /> {spawnLabel(spawn)}
                    </>
                )}
            </button>
        </div>
    );
}

// value: picking another Machinefile clears the name, and moves to the device it fits on when it does not fit here.
function picked(view: View, spawn: Spawn, device: Device, machinefile: string): Spawn {
    const entry = spawnable(view).find((one) => one.id === machinefile);
    const memory = entry === undefined ? undefined : servedOf(entry.memory);
    const free = freeOn(view, device);
    const fit = entry === undefined ? undefined : fitOf(view, entry);
    const short = memory !== undefined && free !== undefined && free < memory * spawn.count;
    const moved = short && fit?.fits === true ? fit.device : spawn.device;
    return { ...spawn, device: moved, machinefile, name: '',options:undefined };
}

function Detail({
    command,
    copy,
    device,
    entry,
    go,
    sheet,
}: {
    readonly command: Command;
    readonly copy: (line: string) => void;
    readonly device: Device;
    readonly entry: LibraryEntry;
    readonly go: () => void;
    readonly sheet: Spawning;
}): ReactElement {
    const { change, spawn, view } = sheet;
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
            <NameFields
                change={change}
                entered={entered}
                entry={entry}
                spawn={spawn}
                view={view}
                weighs={weighs}
            />
            <CountField change={change} spawn={spawn} />
            <Resources key={entry.id} entry={entry} sheet={sheet} />
            <div className="fld">
                <span>The plan</span>
                <Plan lines={planOf(entry, device.name, spawn.count)} />
            </div>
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
    if (known || spawn.batch!==undefined) {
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

// value: the sheet when there is nothing left to create.
function Notice({
    close,
    root,
    message,
}: {
    readonly close: () => void;
    readonly root: RefObject<HTMLDivElement | null>;
    readonly message: string;
}): ReactElement {
    return (
        <Over close={close}>
            <div
                aria-labelledby="sh-t"
                aria-modal="true"
                className="sheet enter"
                ref={root}
                role="dialog"
            >
                <div className="sheader">
                    <h2 id="sh-t">Spawn a computer</h2>
                </div>
                <div className="sbody">
                    <p>{message}</p>
                </div>
                <div className="ft bar">
                    <button className="btn" data-spawn="" onClick={close} type="button">
                        Close
                    </button>
                </div>
            </div>
        </Over>
    );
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
    const { built, change, close, copy, view } = sheet;
    const finished = sheet.spawn.count === 0;
    const spawn = finished ? sheet.spawn : pickedOf(view, sheet.spawn);
    const root = useSettled(sheet, spawn);
    const entry = spawnable(view).find((one) => one.id === spawn.machinefile);
    const device = view.devices.find((one) => one.id === spawn.device);
    if (finished || entry === undefined || device === undefined) {
        const message = finished ? spawn.refusal : spawn.batch!==undefined?'The source or device used for this request is unavailable. Reopen the Library to choose one.':undefined;
        return <Notice close={close} message={message ?? nothingOf(view)} root={root} />;
    }
    const command = commandOf(spawnCall(view, entry, spawn, sheet.source), built);
    const going = spawn.request !== undefined;
    const reason = going ? 'Waiting for the engine to accept this request.' : weighed(view,entry,spawn).reason ?? ('waits' in command ? 'Only this Mac can create a guest. Select this Mac or wait for the engine to answer.' : undefined);
    const closed=reason!==undefined;
    const go = (): void => {
        if (!closed) {
            sheet.go();
        }
    };
    return (
        <Over close={close}>
            <div
                aria-labelledby="sh-t"
                aria-modal="true"
                className="sheet xl enter"
                ref={root}
                role="dialog"
                tabIndex={going ? -1 : undefined}
            >
                <div className="sheader">
                    <h2>Spawn a computer</h2>
                </div>
                <div className="spw" inert={going}>
                    <Listed
                        choose={(id) => {
                            change(picked(view, spawn, device, id));
                        }}
                        picked={entry.id}
                        view={view}
                    />
                    <Detail
                        command={command}
                        copy={copy}
                        device={device}
                        entry={entry}
                        go={go}
                        sheet={{...sheet,spawn}}
                    />
                </div>
                {spawn.refusal !== undefined && spawn.refusal !== '' ? (
                    <div className="spawn-refusal warnline">{spawn.refusal}</div>
                ) : null}
                {reason===undefined ? null : <div id="spawn-reason" role="status" className="spawn-refusal warnline">{reason}</div>}
                <Foot close={close} closed={closed} go={go} spawn={spawn} />
            </div>
        </Over>
    );
}
