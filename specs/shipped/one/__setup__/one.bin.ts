import { roleOf } from './role.ts';

// invariant: an experiment, built by `measure.sh` alone and shipped nowhere, since the check of every shipped program
// refuses this folder: the command line and the engine in one program, which loads the one entry its words name.
await ((await roleOf(Bun.argv.slice(2))) === 'engine'
    ? import('../../../../apps/engine/engine.bin.ts')
    : import('../../../../apps/cli/spwn.bin.ts'));
