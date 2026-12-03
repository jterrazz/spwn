import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { document } from '../../../../../plugin/manifest.ts';
import type { Manifest } from '../../../../../plugin/manifest.ts';
import { unfit } from '../../../contract/modes.ts';
import type { Library } from '../../application/gateway/gateway.ts';
import { unreached } from '../../domain/places.ts';

// value: a plugin's file of the Library by its name, as the program hands it: its bytes, and whether a source holds
// it.
export type Read = (
    context: Context,
    name: string,
) => Promise<readonly [raw: Uint8Array, found: boolean]>;

export type Names = (context: Context) => Promise<readonly string[]>;

// invariant: a plugin's file is read through the one description of the plugin API: one that does not fit it is
// refused, every sentence of its refusal said, and never read in part. One that fits and names a place no plugin may
// reach is refused the same way, every place said, before anything of it is written, fetched or run.
export function files(read: Read | undefined, names: Names | undefined): Library {
    return {
        plugin: async (context, name) => {
            if (read === undefined) {
                return [undefined, false];
            }
            const [raw, found] = await read(context, name);
            if (!found) {
                return [undefined, false];
            }
            const parsed = document.parse(name, raw);
            const manifest: Manifest | undefined = parsed[0];
            const refusals = parsed[2];
            const said: readonly string[] =
                refusals.length > 0 || manifest === undefined
                    ? refusals.sentences()
                    : unreached(manifest);
            if (said.length > 0 || manifest === undefined) {
                throw unfit.of(`${name}: ${said.join('; ')}`);
            }
            return [manifest, true];
        },
        plugins: async (context) => (names === undefined ? [] : await names(context)),
    };
}
