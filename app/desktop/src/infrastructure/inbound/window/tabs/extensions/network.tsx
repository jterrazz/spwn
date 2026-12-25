import { Dot, Section } from '@spwn/components/graphite';
import { memo, useMemo } from 'react';
import type { ReactElement } from 'react';

import type { Owed, Network as Reached, Shared } from '../../../../../application/fleet/exposed.ts';
import { servedOf, UNSERVED } from '../../../../../application/fleet/read.ts';
import { capital } from '../../../../../application/fleet/said.ts';
import { alike } from '../../../../../application/fleet/same.ts';
import { placed } from '../../../../../application/fleet/viewed.ts';
import { CommandLine } from '../../parts/line.tsx';
import { Exposed } from './exposed.tsx';
import type { Here } from './here.tsx';
import { ANYONE, Open, STILL, Stop } from './open.tsx';

function PortOf({
    names,
    one,
    programs,
}: {
    readonly names: boolean;
    readonly one: Reached['ports'][number];
    readonly programs: boolean;
}): ReactElement {
    return (
        <tr>
            <td className="mono n1">{one.port}</td>
            {programs ? <td className="mono">{servedOf(one.program) ?? 'Unknown'}</td> : null}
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
    );
}

// invariant: a port is drawn again only when what it says changed, whatever became of the others.
const PortRow = memo(PortOf, alike);

function Listening({ ports }: { readonly ports: Reached['ports'] }): ReactElement {
    const programs = ports.some((one) => servedOf(one.program) !== undefined);
    const names = ports.some((one) => servedOf(one.what) !== undefined);

    return (
        <div className="tscroll">
            <table className="tbl stack ports">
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
                        <PortRow key={one.port} names={names} one={one} programs={programs} />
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
    owed,
    shares,
}: {
    readonly here: Here;
    readonly owed: readonly Owed[];
    readonly shares: readonly Shared[];
}): null | ReactElement {
    return owed.length + shares.length === 0 ? null : (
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
            {owed.map((one) => (
                <div className="row" key={`owed ${one.port} ${one.through ?? ''}`}>
                    <span className="mono n1">{one.port}</span>
                    <div className="tx">
                        <span>{`Still open to ${one.reach}`}</span>
                        <span className="t3">{STILL.more}</span>
                    </div>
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

// value: whether a port stands above what listens: open, shared, or not closed yet.
const besidesOf = ({ open = [], owed = [], shares = [] }: Reached): boolean =>
    open.length + owed.length + shares.length > 0;

// invariant: a port not closed yet may also be read as reached by its own machine alone: it is not drawn so.
const besidesOwed = ({ owed = [], ports, ...rest }: Reached): Reached => ({
    ...rest,
    owed,
    ports: ports.filter(
        (one) =>
            one.reach !== 'this machine only' || owed.every((still) => still.port !== one.port),
    ),
});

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
            {(read) => {
                const network = besidesOwed(read);
                const { open = [], owed = [], shares = [] } = network;
                return (
                    <>
                        <Open
                            here={here}
                            open={open}
                            owed={owed.filter((one) => one.reach === ANYONE)}
                            shares={shares.filter((one) => one.reach === ANYONE)}
                        />
                        {address === undefined ? null : (
                            <Reach address={address} ip={ip} network={network} />
                        )}
                        <Shares
                            here={here}
                            owed={owed.filter((one) => one.reach !== ANYONE)}
                            shares={shares.filter((one) => one.reach !== ANYONE)}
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
                );
            }}
        </Exposed>
    );
}
