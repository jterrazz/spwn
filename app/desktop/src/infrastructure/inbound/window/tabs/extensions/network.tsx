import { Section } from '@spwn/components/graphite';
import { useMemo } from 'react';
import type { ReactElement } from 'react';

import type { Network as Reached } from '../../../../../application/fleet/exposed.ts';
import { servedOf, UNSERVED } from '../../../../../application/fleet/read.ts';
import { placed } from '../../../../../application/fleet/viewed.ts';
import { Icon } from '../../parts/icons.tsx';
import { DASH, Exposed } from './exposed.tsx';
import type { Here } from './here.tsx';

function Listening({ network }: { readonly network: Reached }): ReactElement {
    return (
        <div className="tscroll">
            <table className="tbl">
                <thead>
                    <tr>
                        <th className="n1">Port</th>
                        <th>Program</th>
                        <th>What it is</th>
                        <th>Who can reach it</th>
                    </tr>
                </thead>
                <tbody>
                    {network.ports.map((one) => (
                        <tr key={one.port}>
                            <td className="mono n1">{one.port}</td>
                            <td className="mono">{servedOf(one.program) ?? DASH}</td>
                            <td>{servedOf(one.what) ?? DASH}</td>
                            <td>{one.reach}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function Reach({
    address,
    here,
    ip,
    network,
}: {
    readonly address: string;
    readonly here: Here;
    readonly ip: string | undefined;
    readonly network: Reached;
}): ReactElement {
    const line = `ssh ${address}`;
    return (
        <Section pad title="Reach it">
            <dl className="kv">
                <dt>Address</dt>
                <dd className="mono">{`${address}${ip === undefined ? '' : ` · ${ip}`}`}</dd>
                <dt>Sign-in</dt>
                <dd>{servedOf(network.signIn) ?? DASH}</dd>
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
    );
}

// invariant: how a place is reached is drawn from the devices' read, and what listens on it from its own: an address no
// invariant: call serves leaves the first out, and the ports are still listed.
export function Network({ here }: { readonly here: Here }): ReactElement {
    const { fleet } = here.held;
    const follow = useMemo(() => fleet.network(here.spot.id), [fleet, here.spot.id]);
    const { device, machine } = placed(
        { devices: here.held.devices ?? [], library: [], now: 0, operations: [] },
        here.spot.id,
    );
    const address = servedOf((machine ?? device)?.address ?? UNSERVED);
    const ip = servedOf(machine?.ip ?? UNSERVED);
    const sentence = 'What listens on it is not read yet: no engine call serves its ports.';
    return (
        <Exposed follow={follow} unserved={sentence}>
            {(network) => (
                <>
                    {address === undefined ? null : (
                        <Reach address={address} here={here} ip={ip} network={network} />
                    )}
                    <Section title="What listens">
                        {network.ports.length === 0 ? (
                            <div className="empty">Nothing listens on it.</div>
                        ) : (
                            <Listening network={network} />
                        )}
                    </Section>
                </>
            )}
        </Exposed>
    );
}
