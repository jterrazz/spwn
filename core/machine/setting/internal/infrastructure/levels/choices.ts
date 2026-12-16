import { marshal } from '../../../../../kernel/call/json.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { declare, kept, open } from '../../../../../kernel/record/record.ts';
import type { Shelf } from '../../../../../kernel/record/record.ts';
import { storeFailed } from '../../../contract/errors.ts';
import { choice } from '../../../contract/levels.ts';
import type { Choices } from '../../application/inheritance.ts';

export const levelStore = declare('setting.levels', kept, choice, (key) => key.split('/')[1] ?? '');

export function choices(memory: Shelf): Choices {
    const book = open(levelStore, choice, memory);
    return {
        get: async (context: Context, key: string) => {
            try {
                const [row] = await book.get(context, key);
                return row?.value;
            } catch (error) {
                throw storeFailed.because(key, error);
            }
        },
        keep: async (context, key, value) => {
            try {
                if (value === undefined) {
                    await book.delete(context, key);
                    return;
                }
                await book.put(
                    context,
                    key,
                    new TextEncoder().encode(marshal({ kind: choice.kind, value })),
                );
            } catch (error) {
                throw storeFailed.because(key, error);
            }
        },
    };
}
