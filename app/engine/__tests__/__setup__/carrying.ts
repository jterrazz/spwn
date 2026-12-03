import { shipped } from '../../guests.ts';

const decoder = new TextDecoder();

// value: a program built by a proof with files embedded: it prints, as one line of data, the guests it ships, read
// from what its build embedded, as the shipped engine reads them.
const shippedOnes = await shipped();
process.stdout.write(
    `${JSON.stringify(shippedOnes.map((one) => ({ ...one, bytes: decoder.decode(one.bytes) })))}\n`,
);
