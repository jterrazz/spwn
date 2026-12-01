import { closeSync } from 'node:fs';

import { constants, open, openat, readdir } from '../../door.ts';

const held = open(process.argv[2] ?? '', constants.O_RDONLY + constants.O_DIRECTORY, 0);
const dir = 'value' in held ? held.value : -1;
const listed = readdir(dir);
const link = openat(dir, 'link', constants.O_RDONLY + constants.O_NOFOLLOW, 0);
const names = 'value' in listed ? listed.value.toSorted().join(',') : `refused ${listed.errno}`;
const refused = 'errno' in link && link.errno === constants.ELOOP ? 'refused as a link' : 'opened';

process.stdout.write(`${process.platform}: the folder holds ${names}; the link is ${refused}\n`);
closeSync(dir);
