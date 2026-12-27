import { actOf } from '../../../../apps/desktop/src/application/fleet/acts.ts';
import { commandOf, readOf } from '../../../../apps/desktop/src/application/fleet/commands.ts';
import { rulesOf } from '../../../../apps/desktop/src/infrastructure/outbound/engine/fleet/observed.ts';

// value: the same read and gestures as the window, with the channel baked in by this run.
const answer: unknown = JSON.parse(process.argv[2] ?? '');
const rules = rulesOf(answer);
if (rules === undefined) {
    throw new Error('the running channel must list its rules');
}
const built = () => true;
const lines: string[] = [];
for (const [at, rule] of rules.rules.entries()) {
    if (rule.caveat === undefined) {
        continue;
    }
    const act = actOf(
        { name: 'rules.enable', inputs: { rule: String(at + 1) } },
        { devices: [], library: [], operations: [], now: 0, rules },
        built,
    );
    if (!('line' in act.command)) {
        throw new Error('no approval command');
    }
    lines.push(act.command.line);
}
const batch = commandOf({ name: 'machines.stop', inputs: { names: ['one', 'two'] } }, built);
const need = commandOf({ name: 'machines.start', inputs: { need: 'xyz' } }, built);
if (!('line' in batch && 'line' in need)) {
    throw new Error('no machine commands');
}
process.stdout.write([...lines, batch.line, need.line, readOf('network', 'dev')].join('\n'));
