import type { Handler } from '../../../../kernel/call/call.ts';
import { spelledOf } from '../../../../kernel/call/spelled.ts';
import { admittedFor } from '../../../device/contract/presented.ts';
import { local } from '../../../link/contract/link.ts';

// invariant: a brick asks another through the peers under the context it was asked in, so a far call a paired device
// asked reaches through the peers only what the door would have served it: a call not marked far, and a far call
// whose input names a path of the Mac that answers, are refused as `link.local` before the handler runs. The program
// at This Mac asks every call, as the door never stood between them.
export function peered(handler: Handler): Handler {
    return {
        invoke: async (context, raw, each) => {
            if (admittedFor(context) !== undefined) {
                const meta = handler.meta();
                if (!meta.far) {
                    throw local.of(
                        `${spelledOf(meta.name)}: asked by a far call, through another brick`,
                    );
                }
                if (meta.here?.(raw) === true) {
                    throw local.of(
                        `${spelledOf(meta.name)}: its input names a path of the Mac that answers`,
                    );
                }
            }
            return await handler.invoke(context, raw, each);
        },
        meta: () => handler.meta(),
    };
}
