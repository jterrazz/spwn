import type { Description } from '../../../../kernel/channel/channel.ts';
import { unexpected } from '../../../../kernel/failure/mode.ts';
import { keyOf } from './peer.ts';
import type { Held, Peer } from './peer.ts';

// value: the far Macs this Mac dialed, one per device, in the order it dialed them, each with what the link holds of it.
export class Peers {
    readonly #held = new WeakMap<Peer, Held>();
    #list: Peer[] = [];

    add(peer: Peer, holding: Held): void {
        this.#held.set(peer, holding);
        this.#list = [
            ...this.#list.filter((one) => one.device.fingerprint !== peer.device.fingerprint),
            peer,
        ];
    }

    // value: what the link holds of a peer, which only a peer this link dialed has.
    heldOf(peer: Peer): Held {
        const found = this.#held.get(peer);
        if (found === undefined) {
            throw unexpected.of('a peer this link did not dial');
        }
        return found;
    }

    // value: the Macs whose link is open.
    open(): readonly Peer[] {
        return this.#list.filter((one) => one.verdict().open());
    }

    without(line: string): void {
        this.#list = this.#list.filter((one) => keyOf(this.heldOf(one).line) !== keyOf(line));
    }

    // value: the descriptions the other build gave, when this Mac dialed the device that holds this key.
    theirs(line: string): ReadonlyMap<string, Description> {
        const peer = this.#list.find((one) => keyOf(this.heldOf(one).line) === keyOf(line));
        return peer === undefined ? new Map() : this.heldOf(peer).theirs;
    }
}
