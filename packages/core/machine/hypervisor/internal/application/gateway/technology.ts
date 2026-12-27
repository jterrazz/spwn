import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Value } from '../../../../../kernel/secret/value.ts';
import type {
    Expected,
    Guest,
    Made,
    Network,
    Ran,
    Share,
    Size,
    Sized,
} from '../../../contract/hypervisor.ts';
import type { Pulls } from '../../../contract/pulls.ts';
import type { Works } from '../../../contract/work.ts';
import type { Boot, Neighbour } from '../../domain/fresh.ts';
import type { Proof } from '../../domain/proof.ts';

// value: what the guest wrote on its serial console in its last run, then what the hypervisor said of that run.
export type Console = { readonly console: string; readonly said: string };

// value: a boot onto the network: the interface it is bridged onto, the proof of the guest's lockdown, and the folders
// of the Mac the run is handed.
export type Bridged = {
    readonly onto: string;
    readonly proof: Proof | undefined;
    readonly shares: readonly Share[];
};

// value: the reservation of a guest's private boot: whether one is held, one made and what takes it back, none where
// nothing keeps it, and the one an earlier engine left taken away.
export type Pending = {
    readonly held: (context: Context, name: string) => Promise<boolean>;
    readonly reserve: (
        context: Context,
        name: string,
    ) => Promise<(() => Promise<void>) | undefined>;
    readonly settle: (context: Context, name: string) => Promise<void>;
};

// value: the technology that runs guests on this Mac, as the brick asks it: one adapter each.
//
// - `guests`: the guests there are, sorted by name.
// - `boot`: returns once the guest runs behind the Mac, its run left going; a guest that is not there is `missing`.
//   Each share is handed to the run under its tag, and its console is written where `console` reads it.
// - `bridge`: boots the guest onto the network through the interface it is given, and takes the proof of its lockdown
//   to do it: a boot onto the network cannot be asked without one.
// - `fetch`: makes a stopped guest from an image of a registry, a source already held pinned by its digest, and reads
//   the system the new guest runs; a name a guest holds is `taken`.
// - `address`: the address the guest leased on the network it runs on, waited for at most wait seconds; empty when it
//   leased none.
// - `stop`: asks the run to end; whether it ended is what `guests` says after it.
// - `create`: makes a stopped guest from another under a name no guest holds, and reads the system the new guest runs;
//   a name a guest holds is `taken`, a source that is not there `missing`.
// - `delete`: removes a stopped guest, and the boot kept of it with it, so a guest made again under its name keeps
//   none; one that runs is refused. A guest that is not there is `missing`.
// - `rename`: gives a stopped guest a name no guest holds, its console going with it; one that runs is refused,
//   `running`, a name a guest holds is `taken`, and a guest that is not there `missing`.
// - `resize`: gives a stopped guest the size it is told, what is zero left as it is; one that runs is refused.
// - `sized`: the processors and the memory in megabytes a guest holds now, read at each asking; a guest that is not
//   there, or whose size cannot be read, is a failure.
// - `exec`: runs a command in a running guest, handed its input on its standard input, or refused, `noInput`; a guest
//   that is not there is `missing`.
// - `interface`: the Mac's default network interface, empty when it has none.
// - `wireless`: whether the interface given is the Mac's Wi-Fi; one that cannot be read is no Wi-Fi.
// - `neighbours`: the entries of the Mac's table of neighbours on the interface given for the guest's own hardware
//   address, each with the seconds it has left; a table or an address that cannot be read is a failure.
// - `probe`: asks the address once out of the interface given, bounded, so the Mac's table holds it again if it
//   answers; no answer is no failure, a probe that could not be asked is.
// - `keep`: keeps the boot onto the network the engine made of the guest where an engine opened later reads it, in
//   place of any kept before; none forgets it. A boot that could not be kept is a failure.
// - `kept`: the boot kept of the guest; none when none was kept, or what is kept is no boot.
export type Technology = {
    // value: only native Tart guests use this Mac’s device identity. A Linux host runs no native Tart guests.
    readonly nativeGuests?: boolean | undefined;
    readonly space?:
        | ((
              context: Context,
          ) => Promise<undefined | { readonly device: string; readonly free: number }>)
        | undefined;
    readonly pending?: Pending | undefined;
    // value: the programs an earlier engine left running for the images; none for a technology that starts none.
    readonly works?: undefined | Works;
    // value: the images kept as they came from a registry; none for a technology that keeps none.
    readonly pulls?: Pulls | undefined;
    // value: whether the guest is stopped and no run this engine started can still bring it up; stopped if it runs.
    readonly quiet?: ((context: Context, name: string) => Promise<boolean>) | undefined;
    readonly address: (
        context: Context,
        name: string,
        network: Network,
        wait: number,
    ) => Promise<string>;
    readonly boot: (context: Context, name: string, shares: readonly Share[]) => Promise<void>;
    readonly bridge: (context: Context, name: string, run: Bridged) => Promise<void>;
    readonly console: (context: Context, name: string) => Promise<Console>;
    readonly create: (
        context: Context,
        name: string,
        from: string,
        purpose?: 'image',
    ) => Promise<Made>;
    readonly delete: (context: Context, name: string, expected?: Expected) => Promise<void>;
    readonly exec: (
        context: Context,
        name: string,
        command: readonly string[],
        input?: Value,
    ) => Promise<Ran>;
    readonly fetch: (
        context: Context,
        name: string,
        source: string,
        purpose?: 'image',
    ) => Promise<Made>;
    readonly identity?:
        | ((context: Context, name: string, issue?: boolean) => Promise<string>)
        | undefined;
    // value: the name a guest gone from its name stands under now, by the identity kept of it; empty when none does, and
    // a failure when that cannot be told.
    readonly bearer?:
        | ((context: Context, name: string, kept: string) => Promise<string>)
        | undefined;
    readonly stamp?: ((context: Context, name: string) => Promise<string | undefined>) | undefined;
    // value: the megabytes the disk of a guest takes on this Mac, read from the disk itself; none when it cannot be read.
    readonly takes?: ((context: Context, name: string) => Promise<number | undefined>) | undefined;
    readonly guests: (context: Context) => Promise<readonly Guest[]>;
    readonly interface: (context: Context) => Promise<string>;
    readonly wireless: (context: Context, onto: string) => Promise<boolean>;
    readonly neighbours: (
        context: Context,
        name: string,
        onto: string,
    ) => Promise<readonly Neighbour[]>;
    readonly probe: (context: Context, onto: string, address: string) => Promise<void>;
    readonly keep: (context: Context, name: string, boot: Boot | undefined) => Promise<void>;
    readonly kept: (context: Context, name: string) => Promise<Boot | undefined>;
    readonly rename: (context: Context, from: string, to: string) => Promise<void>;
    readonly resize: (context: Context, name: string, size: Size) => Promise<void>;
    readonly sized: (context: Context, name: string) => Promise<Sized>;
    readonly stop: (context: Context, name: string, expected?: Expected) => Promise<void>;
};
