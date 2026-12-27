import { badNetwork } from '../../contract/modes.ts';

// value: where a machine whose image is locked down runs once it is: behind this Mac, `nat`, which only the Mac and
// its other machines reach, or `bridged` onto the network the Mac is on.
export type Networking = 'bridged' | 'nat';

export const nat: Networking = 'nat';
export const bridged: Networking = 'bridged';

// invariant: a network is asked as `nat` or `bridged`, and is `nat` when left out; any other word is refused.
export function networked(raw: string): Networking {
    if (raw === '' || raw === nat) {
        return nat;
    }
    if (raw === bridged) {
        return bridged;
    }
    throw badNetwork.of(raw);
}
