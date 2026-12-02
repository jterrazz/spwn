import { write } from './reference.ts';

const pages = write();
process.stdout.write(`${pages} pages of the emulator's reference written\n`);
