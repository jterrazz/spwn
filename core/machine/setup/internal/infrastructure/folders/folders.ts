import type { Files } from '../../../../../engine/system/contract/files.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { noHome } from '../../../contract/setup.ts';
import type { Folders } from '../../application/gateway/gateway.ts';

// value: the folders of the program's data the first run holds: the folder itself, the one of its machines and the
// one of the copies of its shared sources.
const below = ['', 'vms', 'sources'];

// value: the names of an absolute path made as short as they say, as Go's `filepath.Clean` makes them.
function names(path: string): readonly string[] {
    const kept: string[] = [];
    for (const name of path.split('/')) {
        if (name === '..') {
            kept.pop();
        } else if (name !== '' && name !== '.') {
            kept.push(name);
        }
    }
    return kept;
}

function joined(relative: string, leaf: string): string {
    return leaf === '' ? relative : `${relative}/${leaf}`;
}

// value: the folders of the program's data, made below the home through the door opened on the home.
export class Data implements Folders {
    readonly #home: string;
    readonly #data: string;
    readonly #open: (root: string) => Promise<Files>;

    constructor(home: string, data: string, open: (root: string) => Promise<Files>) {
        this.#home = home;
        this.#data = data;
        this.#open = open;
    }

    // invariant: every folder is made below the home and nowhere else: a folder of data that is not below a home
    // written as an absolute path refuses the run before the door is opened.
    planned(): readonly string[] {
        const relative = this.#relative();
        return below.map((leaf) => `~/${joined(relative, leaf)}`);
    }

    async make(context: Context): Promise<readonly string[]> {
        const relative = this.#relative();
        const home = await this.#open(this.#home);
        for (const leaf of below) {
            await home.make(context, joined(relative, leaf));
        }
        return below.map((leaf) => `~/${joined(relative, leaf)}`);
    }

    #relative(): string {
        if (this.#home === '' || this.#data === '' || !this.#home.startsWith('/')) {
            throw noHome.of(this.#home);
        }
        const home = names(this.#home);
        const data = this.#data.startsWith('/') ? names(this.#data) : [];
        const inside = data.length > home.length && home.every((name, at) => data[at] === name);
        if (!inside) {
            throw noHome.of(this.#home);
        }
        return data.slice(home.length).join('/');
    }
}
