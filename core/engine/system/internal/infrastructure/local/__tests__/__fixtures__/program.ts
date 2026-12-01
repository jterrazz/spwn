import { closeSync, openSync } from 'node:fs';

import { constants, openat, readdir } from '../../door.ts';

const dir = openSync(process.argv[2] ?? '', constants.O_RDONLY + constants.O_DIRECTORY);
const listed = readdir(dir);
const link = openat(dir, 'link', constants.O_RDONLY + constants.O_NOFOLLOW, 0);
const names = 'value' in listed ? listed.value.toSorted().join(',') : `refused ${listed.errno}`;
const refused = 'errno' in link && link.errno === constants.ELOOP ? 'refused as a link' : 'opened';

process.stdout.write(`${process.platform}: the folder holds ${names}; the link is ${refused}\n`);
closeSync(dir);
