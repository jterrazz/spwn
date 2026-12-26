import { Dot } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import type { Command } from '../../../../application/fleet/commands.ts';
import type { LibraryEntry } from '../../../../application/fleet/model.ts';
import { servedOf, UNSERVED } from '../../../../application/fleet/read.ts';
import { plural } from '../../../../application/fleet/said.ts';
import type { View } from '../../../../application/fleet/viewed.ts';
import { placed, seatName } from '../../../../application/fleet/viewed.ts';
import { Sign } from '../pages/library/sign.tsx';
import { Worded } from '../parts/worded.tsx';
import { CommandLine } from './command.tsx';
import { Cancel, Refused, Sheet } from './sheet.tsx';
import { spawnable, targetOf } from './spawning.ts';

export type Changing = {
    readonly machine: string;
    readonly picked?: string;
    readonly refused?: string;
};

type Change = { readonly text: string; readonly tone?: 'ok' | 'warn' };

const programsOf = (view: View, id: string | undefined): readonly string[] | undefined =>
    servedOf(view.library.find((one) => one.id === id)?.programs ?? UNSERVED)?.map(
        ([name]) => name,
    );

// value: what changing a machine's Machinefile does to its programs: each one the new file installs, each one it
// value: removes; a dash while either file's programs are not served.
export function changesOf(view: View, machine: string, picked: string): readonly Change[] {
    const current = servedOf(placed(view, machine).machine?.machinefile ?? UNSERVED);
    const [before, after] = [programsOf(view, current), programsOf(view, picked)];
    if (before === undefined || after === undefined) {
        return [{ text: '—' }];
    }
    const changes: readonly Change[] = [
        ...after
            .filter((name) => !before.includes(name))
            .map((name) => ({ text: `Installs ${name}`, tone: 'ok' as const })),
        ...before
            .filter((name) => !after.includes(name))
            .map((name) => ({ text: `Removes ${name}`, tone: 'warn' as const })),
    ];
    return changes.length > 0 ? changes : [{ text: 'Same programs; only its checks change' }];
}

function othersOf(view: View, machine: string): readonly LibraryEntry[] {
    const found = placed(view, machine).machine;
    const current = servedOf(found?.machinefile ?? UNSERVED);
    const system = servedOf(found?.system ?? UNSERVED);
    return spawnable(view).filter(
        (one) =>
            one.kind === 'machinefile' &&
            one.id !== current &&
            (system === undefined || servedOf(one.system) === system),
    );
}

function Choices({
    changing,
    pick,
    view,
}: {
    readonly changing: Changing;
    readonly pick: (machinefile: string) => void;
    readonly view: View;
}): ReactElement {
    return (
        <div aria-label="Machinefiles" className="plist" role="listbox">
            {othersOf(view, changing.machine).map((one) => {
                const programs = servedOf(one.programs);
                const chosen = one.id === changing.picked;
                return (
                    <button
                        aria-selected={chosen}
                        className="row go"
                        key={one.id}
                        onClick={() => {
                            pick(one.id);
                        }}
                        role="option"
                        style={chosen ? { background: 'var(--s2)' } : undefined}
                        type="button"
                    >
                        <span
                            style={{
                                color: 'var(--t3)',
                                display: 'flex',
                                flex: 'none',
                                height: 16,
                                width: 16,
                            }}
                        >
                            <Sign entry={one} />
                        </span>
                        <span className="tx">
                            <b>{targetOf(one)}</b>
                        </span>
                        <span className="t3 small">
                            {programs === undefined ? '—' : plural(programs.length, 'program')}
                        </span>
                    </button>
                );
            })}
        </div>
    );
}

function Changes({ items }: { readonly items: readonly Change[] }): ReactElement {
    return (
        <ul className="conseq">
            {items.map((one) => (
                <li key={one.text}>
                    {one.tone === undefined ? null : <Dot tone={one.tone} />}
                    <span>
                        <Worded said={one.text} />
                    </span>
                    <span className="sp" />
                </li>
            ))}
        </ul>
    );
}

export function MachinefileChange({
    change,
    changing,
    close,
    command,
    copy,
    pick,
    view,
}: {
    readonly change: () => void;
    readonly changing: Changing;
    readonly close: () => void;
    readonly command: Command;
    readonly copy: (line: string) => void;
    readonly pick: (machinefile: string) => void;
    readonly view: View;
}): ReactElement {
    const current = servedOf(placed(view, changing.machine).machine?.machinefile ?? UNSERVED);
    const following = view.library.find((one) => one.id === current)?.name ?? 'its Machinefile';
    const { picked } = changing;
    const foot = (
        <>
            <Cancel close={close} />
            <button
                className="btn pri"
                disabled={picked === undefined || 'waits' in command}
                onClick={change}
                type="button"
            >
                {picked === undefined ? 'Pick one' : 'Change and apply'}
            </button>
        </>
    );
    return (
        <Sheet
            close={close}
            focus=".plist button"
            foot={foot}
            submit={picked === undefined || 'waits' in command ? undefined : change}
            wide
        >
            <h2 id="sh-t">Change the Machinefile of {seatName(view, changing.machine)}</h2>
            <p>It follows {following} today.</p>
            <Choices changing={changing} pick={pick} view={view} />
            {picked === undefined ? null : (
                <Changes items={changesOf(view, changing.machine, picked)} />
            )}
            <CommandLine command={command} copy={copy} />
            <Refused said={changing.refused} />
        </Sheet>
    );
}
