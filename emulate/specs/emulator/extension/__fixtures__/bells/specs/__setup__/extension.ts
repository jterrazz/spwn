import { defineExtension } from '@spwn/emulate';
import { join } from 'node:path';

import { folderAt } from '../../../../../../__setup__/data.ts';
import { bell } from './programs/bell/program.ts';

// value: the bells extension as a machine takes it: its program, held to the ledgers of its own folder, read here.

export const bells = defineExtension({
    folder: folderAt(join(import.meta.dir, '..', 'programs')),
    programs: [bell],
});
