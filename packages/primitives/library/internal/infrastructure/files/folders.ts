import { errNoFolder, errNotExist } from '../../../contract/ports.ts';
import type { Folders as Opens } from '../../../contract/ports.ts';
import type { Folders as Opened, Place } from '../../application/gateway/gateways.ts';
import { opened, Placed } from './placed.ts';

// value: the folders the owner opens, each read and written where it lies.
export class Folders implements Opened {
    readonly #folders: Opens;

    constructor(folders: Opens) {
        this.#folders = folders;
    }

    readonly place = async (path: string): Promise<Place> =>
        new Placed(await opened(this.#folders.open, path), path);

    readonly real = async (path: string): Promise<string> => {
        try {
            return await this.#folders.real(path);
        } catch (error) {
            throw error === errNoFolder ? errNotExist : error;
        }
    };
}
