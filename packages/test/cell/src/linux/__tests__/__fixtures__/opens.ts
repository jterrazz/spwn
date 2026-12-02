import { openBox } from '../../box.ts';

// value: a program that asks for a box from wherever it is started, and says how the box ended.
const opened = await openBox(['/bin/true']);
process.stdout.write(`${opened.code}\n`);
