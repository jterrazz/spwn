import { readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

import { lotsFile } from '../../__setup__/lots.ts';

// invariant: `make port-lots PLAN=<plan> MERGED=<merges>` writes `lots.txt` from the two files alone, so the lots a
// ledger may name are the plan's, never a hand-written list.
const [plan = '', merged = ''] = process.argv.slice(2);
const read = (path: string): { readonly name: string; readonly text: string } => ({
    name: basename(path),
    text: readFileSync(path, 'utf8'),
});
writeFileSync(join(resolve(import.meta.dir, '..'), 'lots.txt'), lotsFile(read(plan), read(merged)));
