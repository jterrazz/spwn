import { released, releases, stamp } from '../../../../packages/core/engine/memory/composition.ts';

// invariant: the check a release build runs first: the stamp of this build's memory is the head of the ledger of
// releases, or the build is refused, saying the release to append.
const said = released(stamp(), releases);
if (said === '') {
    process.stdout.write(
        `released: the memory of this build is the last release's, ${String(stamp())}\n`,
    );
} else {
    process.stderr.write(`refused: ${said}\n`);
    process.exitCode = 1;
}
