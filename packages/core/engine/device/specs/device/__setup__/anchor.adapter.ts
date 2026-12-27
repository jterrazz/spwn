import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Anchor as AnchorDoor, Head } from '../../../composition.ts';
import { otherBuild, unchecked } from '../../../contract/modes.ts';

const none: Head = { digest: '', generation: 0n };

// value: the keychain item of the head, held in the memory of the process: locked, it answers an error, never no
// head; foreign, its item was made by another build; writes counts every head written, and onWrite runs at each write, before the head is kept.
export class Anchor implements AnchorDoor {
    foreign = false;
    locked = false;
    unreadable = false;
    writes = 0;
    onWrite: (() => Promise<void>) | undefined;
    #head: Head = none;
    #kept = false;

    async read(_context: Context): Promise<readonly [Head, boolean]> {
        if (this.foreign) {
            throw otherBuild.of('the keychain');
        }
        if (this.locked || this.unreadable) {
            throw unchecked.of('the keychain');
        }
        return await Promise.resolve([this.#head, this.#kept]);
    }

    async write(_context: Context, head: Head): Promise<void> {
        if (this.locked) {
            throw unchecked.of('the keychain');
        }
        await this.onWrite?.();
        this.#head = head;
        this.#kept = true;
        this.writes += 1;
    }

    // value: a head set by a proof, as a keychain rolled back or written by anything but this Mac's engine would hold.
    plant(head: Head): void {
        this.#head = head;
        this.#kept = true;
    }

    head(): readonly [Head, boolean] {
        return [this.#head, this.#kept];
    }
}
