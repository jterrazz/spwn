import { editorKey } from '@spwn/core/engine/engine/contract/preferences';
import type { realKernel } from '@spwn/core/engine/system';
import { preferences } from '@spwn/core/kernel/configuration/place';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { plain } from '@spwn/core/kernel/schema/schema';
import { join } from 'node:path';

import { configuredIn, editorSet, fileIn } from './desktop.ts';

// value: where the editor of `preferences edit` is named: the home, whose preferences come first, then the folder the
// command line runs in, read as the user given.
type Given = {
    readonly folder: string;
    readonly home: string;
    readonly kernel: Pick<ReturnType<typeof realKernel>, 'boot' | 'named'>;
    readonly uid: number;
};

// value: the most bytes the preferences are read at, as the engine reads them.
const most = 1_048_576;

// invariant: an editor is read from preferences of the user's own alone. Preferences that are not there, cannot be read
// or hold no text for it name none, so the file that is broken can still be opened and corrected.
async function preferred(given: Given, context: Context): Promise<string> {
    if (given.home === '') {
        return '';
    }
    try {
        const file = fileIn(given.kernel, given.home);
        const { bytes, owner } = await file.read(context, preferences(), most);
        const said = owner === given.uid ? plain(bytes) : undefined;
        const editor: unknown = said instanceof Map ? said.get(editorKey) : undefined;
        return typeof editor === 'string' ? editor : '';
    } catch {
        return '';
    }
}

// invariant: the editor is the one the owner's preferences name, else the one of the project's configuration, else its
// default, never the environment's; `unset` is the preferences file while neither names one, empty once one does.
export function editorsOf(given: Given): {
    readonly editor: (context: Context) => Promise<string>;
    readonly unset: (context: Context) => Promise<string>;
} {
    const { folder, home, kernel, uid } = given;
    const configured = configuredIn(kernel, folder, uid, 'editor');
    return {
        editor: async (context) => {
            const own = await preferred(given, context);
            return own === '' ? await configured(context) : own;
        },
        unset: async (context) => {
            const named =
                (await preferred(given, context)) !== '' ||
                (await editorSet(kernel, folder, uid, context));
            return named || home === '' ? '' : join(home, preferences());
        },
    };
}
