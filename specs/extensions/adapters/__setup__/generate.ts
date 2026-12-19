import { writeFileSync } from 'node:fs';

import { built, matrix, matrixFile } from './matrix.ts';

writeFileSync(matrixFile, matrix(await built()));
