import { thisMac } from '@spwn/core/extension';
import type { Machine } from '@spwn/core/extension';

import { cacheFolder, emptied } from '../../contract/acts.ts';
import { homeCache } from '../../contract/storage.ts';
import type { FolderInput } from '../../contract/storage.ts';

// invariant: on This Mac the home's `.cache` holds the caches of every program of its owner, so a free empties it only
// when the owner types its name as `--folder .cache`, beside the yes the call asks; a yes alone empties nothing there.
// A folder typed is the one folder emptied, on every machine, and none typed is every folder of the table: what the
// question names is what goes. The space free is said only once every folder went.
export function chosen(machine: Machine, input: FolderInput): readonly string[] {
    const named = input.folder === cacheFolder;
    if ((input.folder !== '' && !named) || (machine.name() === thisMac && !named)) {
        throw homeCache.of(
            input.folder !== '' && !named
                ? `${machine.name()}: ${JSON.stringify(input.folder)} is no folder a free empties alone`
                : `${machine.name()}: the home's .cache holds the caches of every program of its owner`,
        );
    }
    return emptied(input.folder);
}
