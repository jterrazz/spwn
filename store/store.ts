import type { Effect } from '@spwn/core/plugin';

import { folderOf } from './files.ts';
import type { Files } from './files.ts';
import { effect as authorizedKey } from './plugins/authorized-key/effect.ts';
import { effect as gitIdentity } from './plugins/git-identity/effect.ts';
import { effect as gitSigning } from './plugins/git-signing/effect.ts';

// invariant: this file is the only place that names a plugin of the store in code. A plugin is its manifest; a
// setting of one that needs more than a manifest has an effect in the folder of the plugin, and its line here. The
// effect is gone when its folder and its line are, and nothing else of the repository changes.
export const effects: readonly Effect[] = [authorizedKey(), gitIdentity(), gitSigning()];

// value: the store as the program carries it, the source `@spwn` of the Library: every folder of a kind, as it is
// written here, byte for byte.
export const files: Files = folderOf(import.meta.dirname);
