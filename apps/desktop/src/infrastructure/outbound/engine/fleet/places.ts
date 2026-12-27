import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Follow, Served } from '../../../../application/fleet/read.ts';
import { UNSERVED } from '../../../../application/fleet/read.ts';
import type { Store, Wants } from '../store.ts';
import type { Link } from '../watched.ts';
import { answered } from './asked.ts';
import { awakeOf, networkOf, storageOf } from './exposed.ts';
import { placedOf } from './placed.ts';
import type { Known, Placed } from './placed.ts';
import { EASES, renewed, TURNS } from './renewed.ts';
import { jobsOf } from './reports.ts';
import { servingOf } from './serving.ts';
import { accountsOf } from './signed.ts';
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
    return (heard, again) => {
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
            read: (answer, at) => asked.read(answer, placed, at),
            what: asked.what,
        })(heard, again);
    };
}

type Reading = { readonly link: Link; readonly store: Store };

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
    devices: Fleet['devices'],
): Pick<Fleet, 'accounts' | 'awake' | 'passwords' | 'servers' | 'usage' | Acted> {
    const of =
        <T>(asked: Exposed<T>) =>
        (place: string): Follow<Served<T>> =>
            exposedOf(reading, known, place, asked);
    const accounts = of({ call: 'accounts.list', loose: true, read: accountsOf, what: 'accounts' });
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
        ...changing(reading, known),
        accounts,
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
        usage: usageOf(reading, known, devices),
    };
}
