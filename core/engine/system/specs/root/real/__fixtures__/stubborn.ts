import { writeFileSync } from 'node:fs';

// invariant: a step that ignores SIGTERM and does its work late: four seconds after it starts, it writes the file its
// one word names, then ends, whatever it was told meanwhile.
process.on('SIGTERM', () => {
    process.stdout.write('');
});
await Bun.sleep(4000);
writeFileSync(process.argv[2] ?? '', 'written late\n');
