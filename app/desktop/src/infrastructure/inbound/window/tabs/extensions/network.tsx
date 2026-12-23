import { Dot, Section } from '@spwn/components/graphite';
import { useMemo } from 'react';
import type { ReactElement } from 'react';

import type { Network as Reached, Shared } from '../../../../../application/fleet/exposed.ts';
import { servedOf, UNSERVED } from '../../../../../application/fleet/read.ts';
import { placed } from '../../../../../application/fleet/viewed.ts';
import { CommandLine } from '../../parts/line.tsx';
import { Exposed } from './exposed.tsx';
import { capital } from './here.tsx';
import type { Here } from './here.tsx';
import { ANYONE, Open, Stop } from './open.tsx';

function Listening({ ports }: { readonly ports: Reached['ports'] }): ReactElement {
    const programs = ports.some((one) => servedOf(one.program) !== undefined);
    const names = ports.some((one) => servedOf(one.what) !== undefined);

    return (
        <div className="tscroll">
            <table className="tbl">
                <thead>
                    <tr>
                        <th className="n1">Port</th>
                        {programs ? <th>Program</th> : null}
                        {names ? <th>What it is</th> : null}
                        <th>Who can reach it</th>
                    </tr>
                </thead>
                <tbody>
                    {ports.map((one) => (
                        <tr key={one.port}>
                            <td className="mono n1">{one.port}</td>
                            {programs ? (
                                <td className="mono">{servedOf(one.program) ?? 'Unknown'}</td>
                            ) : null}
                            {names ? <td>{servedOf(one.what) ?? 'Unknown'}</td> : null}
                            <td>
                                {one.reach === 'needs you' ? (
                                    <span className="st">
                                        <Dot tone="warn" />
                                        Other devices
                                    </span>
                                ) : (
                                    capital(one.reach)
                                )}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

// invariant: a port already said above is not among these, so none is said closed while one stands open there.
function Listeners({
    besides,
    network,
}: {
    readonly besides: boolean;
    readonly network: Reached;
}): ReactElement {
    const local = network.ports.filter((one) => one.reach === 'this machine only');
    const other = network.ports.filter((one) => one.reach !== 'this machine only');
    return (
        <>
            {other.some((one) => one.reach === 'needs you') ? (
                <p className="reach-note">
                    Other devices may reach these ports. Check whether each program should listen on
                    the network.
                </p>
            ) : null}
            {other.length > 0 ? (
                <Listening ports={other} />
            ) : (
                <div className="empty">
                    {besides
                        ? 'No other port is open to other machines.'
                        : 'No ports are open to other machines.'}
                </div>
            )}
            {local.length > 0 ? (
                <details>
                    <summary className="disc">
                        {String(local.length)} local {local.length === 1 ? 'port' : 'ports'}
                    </summary>
                    <Listening ports={local} />
                </details>
            ) : null}
        </>
    );
}

function Shares({
    here,
    shares,
}: {
    readonly here: Here;
    readonly shares: readonly Shared[];
}): null | ReactElement {
    return shares.length === 0 ? null : (
        <Section description="Open beyond this machine." title="Shared">
            {shares.map((one) => (
                <div className="row" key={one.port}>
                    <span className="mono n1">{one.port}</span>
                    <div className="tx">
                        <span className="mono">{one.link}</span>
                        <span className="t3">{`Open to ${one.reach}`}</span>
                    </div>
                    <Stop here={here} port={one.port} />
                </div>
            ))}
        </Section>
    );
}

function Reach({
    address,
    ip,
    network,
}: {
    readonly address: string;
    readonly ip: string | undefined;
    readonly network: Reached;
}): ReactElement {
    const signIn = servedOf(network.signIn);
    return (
        <Section pad title="Reach it">
            <dl className="kv">
                <dt>Address</dt>
                <dd className="mono">{`${address}${ip === undefined ? '' : ` · ${ip}`}`}</dd>
                {signIn === undefined ? null : (
                    <>
                        <dt>Sign-in</dt>
                        <dd>{signIn}</dd>
                    </>
                )}
            </dl>
            <CommandLine line={`ssh ${address}`} />
        </Section>
    );
}

// value: whether a port stands above what listens, open or shared.
const besidesOf = ({ open = [], shares = [] }: Reached): boolean => open.length + shares.length > 0;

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
    const sentence = 'The list of listening ports is unavailable.';
    return (
        <Exposed follow={follow} unserved={sentence}>
            {(network) => (
                <>
                    <Open
                        here={here}
                        open={network.open ?? []}
                        shares={(network.shares ?? []).filter((one) => one.reach === ANYONE)}
                    />
                    {address === undefined ? null : (
                        <Reach address={address} ip={ip} network={network} />
                    )}
                    <Shares
                        here={here}
                        shares={(network.shares ?? []).filter((one) => one.reach !== ANYONE)}
                    />
                    <Section title="What listens">
                        {network.ports.length === 0 ? (
                            <div className="empty">
                                {besidesOf(network)
                                    ? 'No other port listens on it.'
                                    : 'Nothing listens on it.'}
                            </div>
                        ) : (
                            <Listeners besides={besidesOf(network)} network={network} />
                        )}
                    </Section>
                </>
            )}
        </Exposed>
    );
}
