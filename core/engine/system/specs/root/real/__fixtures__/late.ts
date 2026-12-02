import { writeFileSync } from 'node:fs';

// invariant: a step that does its work late: five seconds after it starts, it writes the file its one word names, then
// ends; a step ended before then writes nothing.
await Bun.sleep(5000);
writeFileSync(process.argv[2] ?? '', 'written late\n');
