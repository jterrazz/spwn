import { noFile, noFolder } from '../../../../../engine/system/contract/errors.ts';
import type { Files } from '../../../../../engine/system/contract/files.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { from as failureOf } from '../../../../../kernel/failure/mode.ts';
import { noHome, unowned } from '../../../contract/setup.ts';
import type { Marker } from '../../application/gateway/gateway.ts';

// value: the most of the marker read to know it is there; what it holds is never read.
const most = 1024;

const none = { sum: '', there: false };

function absent(error: unknown): boolean {
    const { code } = failureOf(error).mode;
    return code === noFile.code || code === noFolder.code;
}

// value: the marker of the account whose engine runs machines of its own, made below the home through the door opened
// on the home, at the path the machine brick reads it at.
export class Owned implements Marker {
    readonly #home: string;
    readonly #marker: string;
    readonly #open: (root: string) => Promise<Files>;

    constructor(home: string, marker: string, open: (root: string) => Promise<Files>) {
        this.#home = home;
        this.#marker = marker;
        this.#open = open;
    }

    planned(): string {
        return `~/${this.#marker}`;
    }

    // invariant: the marker is made empty, at 0600, with every folder on its way closed to others; one there is kept
    // invariant: as it is, its bytes and its mode, and a write that meets one made since refuses rather than replace it.
    // invariant: A home that is no absolute path refuses before the door is opened; any other failure is the marker's,
    // invariant: its cause kept.
    async make(context: Context): Promise<boolean> {
        if (!this.#home.startsWith('/')) {
            throw noHome.of(this.#home);
        }
        try {
            return await this.#made(context);
        } catch (error) {
            throw unowned.because(this.planned(), error);
        }
    }

    async #made(context: Context): Promise<boolean> {
        const home = await this.#open(this.#home);
        const folder = this.#marker.split('/').slice(0, -1).join('/');
        await home.make(context, folder);
        try {
            await home.read(context, this.#marker, most);
            return false;
        } catch (error) {
            if (!absent(error)) {
                throw error;
            }
        }
        await home.write(context, this.#marker, {
            data: new Uint8Array(),
            mode: 0o600,
            seen: none,
        });
        return true;
    }
}
