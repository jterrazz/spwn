import { Section } from '@spwn/components/graphite';
import type { ReactElement, ReactNode } from 'react';

import type { Resolved } from '../../../../../application/fleet/levels.ts';
import type { Extension } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { EmptyState } from '../../parts/empty.tsx';
import type { Tabbed, TabModule } from '../../shell/modules.ts';
import { useAnnounce, useNavigation } from '../../shell/navigation.tsx';
import { BODIES } from './bodies.tsx';
import { useEditing } from './edit.tsx';
import type { Here } from './here.tsx';
import { originOf, ownLevel, resolvedAt, spotOf, unsetCall } from './levels.ts';
import type { Spot } from './levels.ts';
import { useHeld } from './source.tsx';
import type { Held } from './source.tsx';
import { OriginGlyph } from './why.tsx';
import type { Why } from './why.tsx';

import sheet from './extensions.css?inline';

const capital = (said: string): string => `${said.charAt(0).toUpperCase()}${said.slice(1)}`;

function whyOf(resolved: Resolved, held: Held, spot: Spot): Why {
    const devices = held.devices ?? [];
    return {
        chain: resolved.chain.map((link) => ({
            name:
                link.level === 'all'
                    ? 'All machines'
                    : link.level.startsWith('device:')
                      ? (spotOf(devices, link.level.slice('device:'.length))?.name ?? link.level)
                      : spot.name,
            value: link.value,
        })),
        kind: 'levels',
        winner: resolved.winner,
    };
}

// value: the verb beside a value: back to the level above when it is changed here, otherwise a change for this place.
function Verb({
    edit,
    extension,
    held,
    resolved,
    spot,
}: {
    readonly edit: (opener: HTMLElement) => void;
    readonly extension: Extension;
    readonly held: Held;
    readonly resolved: Resolved;
    readonly spot: Spot;
}): ReactElement {
    if (resolved.from !== 'here') {
        return (
            <button
                className="btn sm ghost hvb"
                onClick={(event) => {
                    edit(event.currentTarget);
                }}
                type="button"
            >
                Change for this machine…
            </button>
        );
    }
    const above = resolved.chain
        .slice(0, resolved.winner)
        .findLastIndex((link) => link.value !== undefined && link.value !== '');
    const device = spotOf(held.devices ?? [], spot.device)?.name ?? spot.device;
    const label =
        above === -1
            ? 'Remove this value…'
            : `Use ${above === 0 ? "All machines'" : `${device}'s`} value`;
    return (
        <button
            className="btn sm ghost hvb"
            onClick={() => {
                held.run(unsetCall(extension.id, resolved.level));
            }}
            type="button"
        >
            {label}
        </button>
    );
}

function Setting({
    edit,
    extension,
    held,
    resolved,
    spot,
}: {
    readonly edit: (opener: HTMLElement) => void;
    readonly extension: Extension;
    readonly held: Held;
    readonly resolved: Resolved | undefined;
    readonly spot: Spot;
}): ReactElement {
    const { open } = useNavigation();
    const said = resolved === undefined ? '' : capital(originOf(resolved, held.devices ?? []));
    return (
        <Section
            action={
                <button
                    className="btn sm ghost"
                    onClick={() => {
                        open({ id: extension.id, page: 'extension' });
                    }}
                    type="button"
                >
                    Every level
                </button>
            }
            description={`Set by the ${extension.name} extension; the nearest level wins.`}
            title="Setting"
        >
            <div className="row">
                <div className="tx">
                    <span className="val">{resolved?.value ?? '—'}</span>
                </div>
                {resolved === undefined ? null : (
                    <>
                        <OriginGlyph
                            glyph={resolved.from === 'here' ? 'pen' : 'stack'}
                            said={said}
                            why={whyOf(resolved, held, spot)}
                        />
                        <Verb
                            edit={edit}
                            extension={extension}
                            held={held}
                            resolved={resolved}
                            spot={spot}
                        />
                    </>
                )}
            </div>
        </Section>
    );
}

function NotSet({
    edit,
    extension,
    spot,
}: {
    readonly edit: (opener: HTMLElement) => void;
    readonly extension: Extension;
    readonly spot: Spot;
}): ReactElement {
    const say = useAnnounce();
    const where =
        extension.summary === 'Not set'
            ? ''
            : ` Where it is set: ${extension.summary.replace(/^Only on/u, 'only on')}.`;
    return (
        <Section title={extension.name}>
            <EmptyState
                command={`spwn set ${extension.id} … --for ${spot.id}`}
                docs={() => {
                    say('The docs open in your browser');
                }}
                sentence={`${extension.name} is not set for ${spot.name}.${where}`}
                verb={
                    <button
                        className="btn sm"
                        onClick={(event) => {
                            edit(event.currentTarget);
                        }}
                        type="button"
                    >
                        Set for this machine…
                    </button>
                }
            />
        </Section>
    );
}

function Bones(): ReactElement {
    return <div aria-busy="true" className="bones" />;
}

// invariant: an extension's tab draws what it exposes here, then its Setting; an extension that applies and is not
// set here says where it is set and offers to set it; one whose levels are not served draws its Setting as a dash.
function ExtensionTab({
    id,
    machine,
}: {
    readonly id: string;
    readonly machine: string;
}): ReactElement {
    const held = useHeld();
    const editing = useEditing(held);
    const extension = held.extensions?.find((one) => one.id === id);
    const spot = held.devices === undefined ? undefined : spotOf(held.devices, machine);
    let drawn: ReactNode = <Bones />;
    if (extension !== undefined && spot !== undefined) {
        const resolved = resolvedAt(extension, spot);
        const deviceOnly = servedOf(extension.deviceOnly) ?? false;
        const edit = (opener: HTMLElement): void => {
            editing.open({ extension, level: ownLevel(spot, deviceOnly) }, opener);
        };
        const Body = BODIES[id];
        const here: Here = { extension, held, resolved, spot };
        const unset = servedOf(extension.levels) !== undefined && resolved === undefined;
        drawn = unset ? (
            <NotSet edit={edit} extension={extension} spot={spot} />
        ) : (
            <>
                {Body === undefined ? null : <Body here={here} />}
                <Setting
                    edit={edit}
                    extension={extension}
                    held={held}
                    resolved={resolved}
                    spot={spot}
                />
            </>
        );
    }
    return (
        <div className="xtab">
            <style>{sheet}</style>
            {drawn}
            {editing.sheet}
        </div>
    );
}

// value: one extension's tab: it applies to every place, or to devices alone.
export function extensionTab(id: string, devicesOnly: boolean): TabModule {
    function Tab({ machine }: { readonly machine: string }): ReactElement {
        return <ExtensionTab id={id} machine={machine} />;
    }
    return {
        Tab,
        applies: (place: Tabbed) => !devicesOnly || place.device,
        id,
        kind: 'extension',
    };
}
