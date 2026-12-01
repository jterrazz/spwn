// usage: bun measure/cold.ts <runs> <program> [args...]   the median, least and most of the wall time of a program run cold, in ms
const [runs = '50', ...command] = process.argv.slice(2);
const taken: number[] = [];
let exit = 0;
for (let run = 0; run < Number(runs); run += 1) {
    const from = performance.now();
    const child = Bun.spawnSync(command, { env: process.env, stderr: 'ignore', stdout: 'ignore' });
    taken.push(performance.now() - from);
    exit = child.exitCode;
}
taken.sort((one, other) => one - other);
const at = (part: number): string => (taken[Math.floor((taken.length - 1) * part)] ?? 0).toFixed(1);
console.log(
    `runs=${taken.length} exit=${exit} median_ms=${at(0.5)} least_ms=${at(0)} p90_ms=${at(0.9)}`,
);
