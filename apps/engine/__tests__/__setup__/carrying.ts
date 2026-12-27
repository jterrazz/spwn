import { shipped } from '../../guests.ts';

const decoder = new TextDecoder();

// value: a program built by a proof with files embedded: it prints, as one line of data, the guests it ships, read
// from what its build embedded, as the shipped engine reads them, each program's bytes lent once.
const shippedOnes = await shipped();
const read = await Promise.all(
    shippedOnes.map(async ({ lend, ...one }) => ({
        ...one,
        bytes: await lend(async (bytes) => await Promise.resolve(decoder.decode(bytes))),
    })),
);
process.stdout.write(`${JSON.stringify(read)}\n`);
