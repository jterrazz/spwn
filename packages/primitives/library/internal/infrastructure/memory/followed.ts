import type { Context } from '@spwn/core/kernel/confirmation/context';

import { errTaken as errHeld } from '../../../contract/ports.ts';
import type { Kept, Record } from '../../../contract/ports.ts';
import { errTaken } from '../../application/gateway/gateways.ts';
import type { Followed as Following, Source } from '../../application/gateway/gateways.ts';

// invariant: a source is read as the record keeps it, the clone it names included, so a clone is never read as a copy.
function source(kept: Kept): Source {
    const { address, commit, folder, name } = kept;
    const clone = kept.clone === undefined || kept.clone === '' ? {} : { clone: kept.clone };
    return { address, commit, folder, name, ...clone };
}

// value: the shared sources as the record the program hands keeps them.
export class Followed implements Following {
    readonly #record: Record;

    constructor(record: Record) {
        this.#record = record;
    }

    readonly list = async (context: Context): Promise<readonly Source[]> => {
        const kept = await this.#record.list(context);
        return kept.map((one) => source(one));
    };

    readonly get = async (context: Context, name: string): Promise<readonly [Source, boolean]> => {
        const [kept, found] = await this.#record.get(context, name);
        return [source(kept), found];
    };

    readonly follow = async (context: Context, one: Source): Promise<void> => {
        try {
            await this.#record.follow(context, { ...one });
        } catch (error) {
            throw error === errHeld ? errTaken : error;
        }
    };

    readonly forget = async (context: Context, name: string): Promise<void> => {
        await this.#record.forget(context, name);
    };
}
