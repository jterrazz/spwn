import { closeSync, openSync } from 'node:fs';

import { realKernel } from '../../kernel.ts';
import { opened } from '../../placed.ts';

const told = await opened(
    realKernel((code) => {
        throw new Error('the process was asked to end', { cause: code });
    }),
    process.argv[3] ?? '',
);

if ('door' in told) {
    const { constants, openat, readdir } = told.door;
    const dir = openSync(process.argv[2] ?? '', constants.O_RDONLY + constants.O_DIRECTORY);
    const listed = await readdir(dir);
    const link = await openat(dir, 'link', constants.O_RDONLY + constants.O_NOFOLLOW, 0);
    const names = 'value' in listed ? listed.value.toSorted().join(',') : `refused ${listed.errno}`;
    const refused =
        'errno' in link && link.errno === constants.ELOOP ? 'refused as a link' : 'opened';
    process.stdout.write(`${process.platform}: the folder holds ${names}; the link is ${refused}\n`);
    closeSync(dir);
} else {
    process.stderr.write(`${told.refused}\n`);
    process.exitCode = 1;
}
