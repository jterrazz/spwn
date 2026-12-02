import type { Description } from '../../../../kernel/channel/channel.ts';
import { heldOf, keyOf } from './peer.ts';
import type { Peer } from './peer.ts';

// value: the far Macs this Mac dialed, one per device, in the order it dialed them.
export class Peers {
    #list: Peer[] = [];

    add(peer: Peer): void {
        this.#list = [
            ...this.#list.filter((one) => one.device.fingerprint !== peer.device.fingerprint),
            peer,
        ];
    }

    // value: the Macs whose link is open.
    open(): readonly Peer[] {
        return this.#list.filter((one) => one.verdict().open());
    }

    without(line: string): void {
        this.#list = this.#list.filter((one) => keyOf(heldOf(one).line) !== keyOf(line));
    }

    // value: the descriptions the other build gave, when this Mac dialed the device that holds this key.
    theirs(line: string): ReadonlyMap<string, Description> {
        const peer = this.#list.find((one) => keyOf(heldOf(one).line) === keyOf(line));
        return peer === undefined ? new Map() : heldOf(peer).theirs;
    }
}
