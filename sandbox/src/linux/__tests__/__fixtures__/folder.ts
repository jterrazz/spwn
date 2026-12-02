import { realFolder } from '../../folder.ts';

// value: a subject that asks the bind check of the folder it is given, and says the folder it was handed back.
const asked = Bun.argv[2] ?? '';
process.stdout.write(`${realFolder(asked)}\n`);
