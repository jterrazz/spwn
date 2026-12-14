import { Section } from '@spwn/components/graphite';
import type { ComponentType, ReactElement } from 'react';

import { servedOf, UNSERVED } from '../../../../../application/fleet/read.ts';
import { placed } from '../../../../../application/fleet/viewed.ts';
import { Icon } from '../../parts/icons.tsx';
import { Awake, Virtual } from './devices.tsx';
import { unread, Unread } from './here.tsx';
import type { Here } from './here.tsx';
import { Usage } from './usage.tsx';

function Network({ here }: { readonly here: Here }): ReactElement {
    const { device, machine } = placed(
        { devices: here.held.devices ?? [], library: [], now: 0, operations: [] },
        here.spot.id,
    );
    const address = servedOf((machine ?? device)?.address ?? UNSERVED);
    const ip = servedOf(machine?.ip ?? UNSERVED);
    const listens = (
        <Unread
            command={`spwn network ${here.spot.id}`}
            sentence="What listens on it is not read yet: no engine call serves its ports."
        />
    );
    if (address === undefined) {
        return listens;
    }
    const line = `ssh ${address}`;
    return (
        <>
            <Section pad title="Reach it">
                <dl className="kv">
                    <dt>Address</dt>
                    <dd className="mono">{`${address}${ip === undefined ? '' : ` · ${ip}`}`}</dd>
                </dl>
                <div className="cmdline">
                    <code>{line}</code>
                    <button
                        aria-label="Copy the command"
                        className="btn sm ghost"
                        onClick={() => {
                            here.held.begin(async () => {
                                await globalThis.navigator.clipboard?.writeText(line);
                            });
                        }}
                        type="button"
                    >
                        <Icon name="copy" /> Copy
                    </button>
                </div>
            </Section>
            <Section title="What listens">{listens}</Section>
        </>
    );
}

// value: what each extension exposes on its tab, by its id.
export const BODIES: Readonly<Record<string, ComponentType<{ readonly here: Here }>>> = {
    accounts: unread('the accounts signed in on it'),
    awake: Awake,
    backups: unread('its backups'),
    network: Network,
    passwords: unread('what it can read from the vault'),
    servers: unread('what it serves'),
    storage: unread('what its disk holds'),
    usage: Usage,
    virtual: Virtual,
};
