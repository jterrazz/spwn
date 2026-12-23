import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Follow, Served } from '../../../../application/fleet/read.ts';
import { UNSERVED } from '../../../../application/fleet/read.ts';
import type { Acts, Link } from '../watched.ts';
import { answered, askedOnce, takenAt } from './asked.ts';
import { accountsOf, awakeOf, networkOf, storageOf } from './exposed.ts';
import { placedOf } from './placed.ts';
import type { Known, Placed } from './placed.ts';
import { EASES, JOBS, keeping, renewed, SHARES, SIGNS, TURNS } from './renewed.ts';
import { jobsOf } from './reports.ts';
import { servingOf } from './serving.ts';
import { standingOf } from './standing.ts';
import { leftOf } from './steps.ts';
import { usageOf } from './usage.ts';
import { secretsOf } from './vault.ts';

// value: one read of what an extension exposes on a place: the call asked, what it takes beside its machine, whether
// value: it takes no machine at all (`placeless`: the vault is this device's, and its list is read for the place), how
// value: its answer is read once the place is known, and what it reads, for the sentence of a read that breaks.
type Exposed<T> = {
    readonly call: string;
    readonly input?: Readonly<Record<string, string>>;
    readonly placeless?: true;
    readonly read: (answer: unknown, placed: Placed, at: number) => T | undefined;
    readonly what: string;
};

// invariant: what an extension exposes is asked once per subscription, with no word: its machine is named in its
// invariant: input, as the engine places `--on`, and this device by naming none. A place this engine does not answer
// invariant: for is unserved at once.
function exposedOf<T>(
    link: Link,
    known: Known,
    place: string,
    asked: Exposed<T>,
): Follow<Served<T>> {
    return (heard) => {
        const placed = placedOf(known, place);
        if (placed === undefined) {
            return answered<Served<T>>(link, UNSERVED)(heard);
        }
        return askedOnce<Served<T>>(link, {
            call: asked.call,
            input: {
                ...asked.input,
                ...(placed.machine === undefined || asked.placeless === true
                    ? {}
                    : { machine: placed.machine }),
            },
            read: (answer) => asked.read(answer, placed, takenAt(link, answer)),
            what: asked.what,
        })(heard);
    };
}

// value: the calls that are read again after the acts that change what they say.
const LISTED = {
    automations: {
        call: 'automations.list',
        input: { all: 'true' },
        read: jobsOf,
        what: 'background jobs',
    },
    network: {
        call: 'ports.list',
        input: { all: 'true' },
        read: networkOf,
        what: 'ports',
    },
    storage: { call: 'storage.show', read: storageOf, what: 'a disk' },
} as const;

type Acted = 'automations' | 'left' | 'network' | 'standing' | 'storage';

// value: what the acts of a tab change, each read again once one of them ran.
function changing(link: Link, known: Known): Pick<Fleet, Acted> {
    const kept = <T>(follow: Follow<T>, after: ReadonlySet<string>) =>
        renewed(link, keeping(follow), after);
    const left = leftOf(link, known);
    return {
        automations: (place) => kept(exposedOf(link, known, place, LISTED.automations), JOBS),
        left: (place) => renewed(link, left(place), EASES),
        network: (place) => kept(exposedOf(link, known, place, LISTED.network), SHARES),
        standing: (extension, place) =>
            kept(
                exposedOf(link, known, place, {
                    call: 'extensions.state',
                    input: { extension, machine: 'This Mac' },
                    read: standingOf,
                    what: 'whether it is on',
                }),
                TURNS,
            ),
        storage: (place) => kept(exposedOf(link, known, place, LISTED.storage), EASES),
    };
}

// value: the reads of what an extension exposes on a place, each over its one call of the engine.
export function exposed(
    link: Link,
    known: Known,
    left: Acts,
): Pick<Fleet, 'accounts' | 'awake' | 'passwords' | 'servers' | 'usage' | Acted> {
    const of =
        <T>(asked: Exposed<T>) =>
        (place: string): Follow<Served<T>> =>
            exposedOf(link, known, place, asked);
    const accounts = of({ call: 'accounts.list', read: accountsOf, what: 'accounts' });
    const awake = of({
        call: 'awake.show',
        read: (answer, _, at) => awakeOf(answer, at),
        what: 'a keep-awake',
    });
    const servers = of({
        call: 'servers.list',
        read: (answer, _, at) => servingOf(answer, at),
        what: 'servers',
    });
    return {
        ...changing(link, known),
        accounts: (place) => {
            const signed = renewed(link, keeping(accounts(place)), SIGNS);
            return renewed({ ...link, acts: left }, signed);
        },
        awake: (place) => renewed(link, awake(place)),
        passwords: (place) =>
            exposedOf(link, known, place, {
                call: 'vault.list',
                placeless: true,
                read: (answer, placed) =>
                    secretsOf(answer, placed.machine === undefined ? undefined : placed.names),
                what: 'a vault',
            }),
        servers: (place) => renewed(link, servers(place)),
        usage: usageOf(link, known),
    };
}
