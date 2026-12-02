import { defineExtension, loadExtensionFolder } from '@spwn/test/double';
import { join } from 'node:path';

import { bell } from './programs/bell/program.ts';

// value: the bells extension as a machine takes it: its program, held to the ledgers of its own folder, read here.

export const bells = defineExtension({
    folder: loadExtensionFolder(join(import.meta.dir, '..', 'programs'), 'bells/specs/programs'),
    programs: [bell],
});
