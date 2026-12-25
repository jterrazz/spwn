import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Follow, Served } from '../../../../application/fleet/read.ts';
import { UNSERVED } from '../../../../application/fleet/read.ts';
import type { Store, Wants } from '../store.ts';
import type { Acts, Link } from '../watched.ts';
import { answered, takenAt } from './asked.ts';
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
type Exposed<T> = Pick<Wants<T>, 'after' | 'loose'> & {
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
    { link, store }: Reading,
    known: Known,
    place: string,
    { after, loose, ...asked }: Exposed<T>,
): Follow<Served<T>> {
    return (heard) => {
        const placed = placedOf(known, place);
        if (placed === undefined) {
            return answered<Served<T>>(link, UNSERVED)(heard);
        }
        return store.follow<Served<T>>({
            ...(after === undefined ? {} : { after }),
            ...(loose === undefined ? {} : { loose }),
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

type Reading = { readonly link: Link; readonly store: Store };

// value: the calls that are read again after the acts that change what they say.
const LISTED = {
    automations: {
        after: JOBS,
        call: 'automations.list',
        input: { all: 'true' },
        read: jobsOf,
        what: 'background jobs',
    },
    network: {
        after: SHARES,
        call: 'ports.list',
        input: { all: 'true' },
        read: networkOf,
        what: 'ports',
    },
    storage: { after: EASES, call: 'storage.show', read: storageOf, what: 'a disk' },
} as const;

type Acted = 'automations' | 'left' | 'network' | 'standing' | 'storage';

// value: what the acts of a tab change, each read again once one of them ran.
function changing(reading: Reading, known: Known): Pick<Fleet, Acted> {
    const { link } = reading;
    const left = leftOf(link, known);
    return {
        automations: (place) => exposedOf(reading, known, place, LISTED.automations),
        left: (place) => renewed(link, left(place), EASES),
        network: (place) => exposedOf(reading, known, place, LISTED.network),
        standing: (extension, place) =>
            exposedOf(reading, known, place, {
                after: TURNS,
                call: 'extensions.state',
                input: { extension, machine: 'This Mac' },
                read: standingOf,
                what: 'whether it is on',
            }),
        storage: (place) => exposedOf(reading, known, place, LISTED.storage),
    };
}

// value: the reads of what an extension exposes on a place, each over its one call of the engine.
export function exposed(
    reading: Reading,
    known: Known,
    { acts, devices }: { readonly acts: Acts; readonly devices: Fleet['devices'] },
): Pick<Fleet, 'accounts' | 'awake' | 'passwords' | 'servers' | 'usage' | Acted> {
    const { link } = reading;
    const of =
        <T>(asked: Exposed<T>) =>
        (place: string): Follow<Served<T>> =>
            exposedOf(reading, known, place, asked);
    const accounts = of({ call: 'accounts.list', loose: true, read: accountsOf, what: 'accounts' });
    const awake = of({
        after: 'every',
        call: 'awake.show',
        read: (answer, _, at) => awakeOf(answer, at),
        what: 'a keep-awake',
    });
    const servers = of({
        after: 'every',
        call: 'servers.list',
        read: (answer, _, at) => servingOf(answer, at),
        what: 'servers',
    });
    return {
        ...changing(reading, known),
        accounts: (place) => {
            const signed = renewed(link, keeping(accounts(place)), SIGNS);
            return renewed({ ...link, acts }, signed);
        },
        awake,
        passwords: (place) =>
            exposedOf(reading, known, place, {
                call: 'vault.list',
                loose: true,
                placeless: true,
                read: (answer, placed) =>
                    secretsOf(answer, placed.machine === undefined ? undefined : placed.names),
                what: 'a vault',
            }),
        servers,
        usage: usageOf(link, known, devices),
    };
}
