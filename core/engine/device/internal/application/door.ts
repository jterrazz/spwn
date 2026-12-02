import { brick } from '../../../../kernel/call/call.ts';
import type { Handler } from '../../../../kernel/call/call.ts';
import { hereOnly, unpaired } from '../../contract/device.ts';
import { admitting, presentedBy } from '../../contract/presented.ts';
import type { Devices } from './device.ts';

// invariant: every call a far device reaches is asked of the book first, at each invocation: a call asked with no key,
// or with a key no trusted entry holds for the call's channel, is refused before its handler runs, and the handler
// that runs knows the device by the book's name alone. A call not marked far is refused to every device the book
// admits, whatever channels it was paired for, so no device reads or changes what this Mac trusts; and so is a far
// call whose input names a path of the Mac that answers, whatever word reaches it.
export function door(devices: Devices, handlers: readonly Handler[]): Handler[] {
    return handlers.map((handler) => ({
        invoke: async (context, raw, each) => {
            const line = presentedBy(context);
            if (line === undefined) {
                throw unpaired.of('');
            }
            const meta = handler.meta();
            const device = await devices.admit(context, line, brick(meta));
            if (!meta.far) {
                throw hereOnly.of(`${device.name}: ${meta.name}`);
            }
            if (meta.here?.(raw) === true) {
                throw hereOnly.of(
                    `${device.name}: ${meta.name}: its input names a path of the Mac that answers`,
                );
            }
            return await handler.invoke(admitting(context, device), raw, each);
        },
        meta: () => handler.meta(),
    }));
}
