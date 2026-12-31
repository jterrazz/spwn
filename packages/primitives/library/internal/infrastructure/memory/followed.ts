import type { Context } from '@spwn/core/kernel/confirmation/context';

import { errTaken as errHeld } from '../../../contract/ports.ts';
import type { Record } from '../../../contract/ports.ts';
import { errTaken } from '../../application/gateway/gateways.ts';
import type { Followed as Following, Source } from '../../application/gateway/gateways.ts';

// value: the shared sources as the record the program hands keeps them.
export class Followed implements Following {
    readonly #record: Record;

    constructor(record: Record) {
        this.#record = record;
    }

    readonly list = async (context: Context): Promise<readonly Source[]> =>
        await this.#record.list(context);

    readonly get = async (
        context: Context,
        name: string,
    ): Promise<readonly [Source | undefined, boolean]> => await this.#record.get(context, name);

    readonly follow = async (context: Context, one: Source, gone?: string): Promise<void> => {
        try {
            await this.#record.follow(context, one, gone);
        } catch (error) {
            throw error === errHeld ? errTaken : error;
        }
    };

    readonly forget = async (context: Context, name: string): Promise<void> => {
        await this.#record.forget(context, name);
    };
}
