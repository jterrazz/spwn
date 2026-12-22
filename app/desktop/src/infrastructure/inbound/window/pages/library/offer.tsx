import { useMemo } from 'react';
import type { ReactElement } from 'react';

import type { About, CreationDefaults } from '../../../../../application/fleet/gateway.ts';
import type { LibraryEntry } from '../../../../../application/fleet/model.ts';
import type { Follow } from '../../../../../application/fleet/read.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { plural } from '../../../../../application/fleet/said.ts';
import { serviceOf } from '../../../../../application/fleet/service.ts';
import { Icon } from '../../parts/icons.tsx';
import { usePage, useRead } from '../../shell/context.tsx';
import { systemName } from './declared.ts';
import { identity } from './title.ts';

const UNASKED: Follow<never> = () => () => undefined;

// value: what the Library says of one file, none while it is read and none when the engine cannot say it.
export function useAbout(file: string | undefined): About | undefined {
    const { fleet } = usePage();
    const follow = useMemo(
        () => (file === undefined ? undefined : fleet.about?.(file)) ?? UNASKED,
        [fleet, file],
    );
    const read = useRead(follow);
    return read.kind === 'read' ? read.value : undefined;
}

function sized({ cpus, memory }: CreationDefaults): readonly string[] {
    const whole = /^(?<count>[0-9]+)G$/u.exec(memory ?? '')?.groups?.count;
    return [
        ...(cpus === undefined ? [] : [plural(Number(cpus), 'CPU')]),
        ...(whole === undefined ? [] : [`${whole} GB memory`]),
    ];
}

// value: the computer in one line: its system and its size, each only once it is read.
export function useMade(entry: LibraryEntry): string {
    const { fleet } = usePage();
    const follow = useMemo(
        () => (entry.kind === 'machinefile' ? fleet.defaults?.(entry.id) : undefined) ?? UNASKED,
        [fleet, entry.id, entry.kind],
    );
    const read = useRead(follow);
    const system = servedOf(entry.system);
    return [
        ...(system === undefined ? [] : [systemName(system)]),
        ...(read.kind === 'read' ? sized(read.value) : []),
    ].join(' · ');
}

// value: the accounts its own work waits for; every account it can use when the engine does not say which it waits for.
export function wantedBy(entry: LibraryEntry, about: About | undefined): readonly string[] {
    const waits = about?.waits ?? [];
    const keys = waits.length > 0 ? waits : (servedOf(entry.accounts) ?? []).map(([key]) => key);
    return keys.map((key) => serviceOf(key));
}

const HEADS = {
    now: ['What it can do', 'What it comes with'],
    soon: ['What it will be able to do', 'What it will come with'],
} as const;

// invariant: a check mark says done, so only a ready computer bears one.
// invariant: what a computer can do comes from its skills. Without them it is what the file names, each with its title
// invariant: and its sentence in the Library, and nothing when neither is read.
export function Can({
    about,
    library,
    stage = 'now',
}: {
    readonly about: About | undefined;
    readonly library: readonly LibraryEntry[];
    readonly stage?: 'now' | 'ready' | 'soon';
}): null | ReactElement {
    const skills = about?.skills ?? [];
    const named = (about?.names ?? []).flatMap(
        (name) =>
            library.find((one) => one.id === name && ['pack', 'plugin'].includes(one.kind)) ?? [],
    );
    if (skills.length === 0 && named.length === 0) {
        return null;
    }
    return (
        <section>
            <h2>{HEADS[stage === 'soon' ? 'soon' : 'now'][skills.length > 0 ? 0 : 1]}</h2>
            <ul className="can">
                {skills.map(({ name, summary }) => (
                    <li key={name}>
                        {stage === 'ready' ? <Icon name="check" /> : <i className="pip" />}
                        <span>{summary}</span>
                    </li>
                ))}
                {skills.length > 0
                    ? null
                    : named.map((one) => (
                          <li key={one.id}>
                              <Icon name={identity(one).icon} />
                              <b>{identity(one).title}</b>
                              <span>{one.sentence}</span>
                          </li>
                      ))}
            </ul>
        </section>
    );
}

// value: something to read while a computer is made: what it will be able to do, in the place it keeps once it is ready.
export function Ahead({
    file,
    library,
}: {
    readonly file: string | undefined;
    readonly library: readonly LibraryEntry[];
}): ReactElement {
    return (
        <div className="two-up ahead">
            <div>
                <Can about={useAbout(file)} library={library} stage="soon" />
            </div>
        </div>
    );
}
