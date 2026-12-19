import { openCell } from '../../cell.ts';

// value: a program that asks for a cell from wherever it is started, and says how the cell ended.
const opened = await openCell(['/bin/true']);
process.stdout.write(`${opened.code}\n`);
