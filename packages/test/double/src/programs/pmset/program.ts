import { defineModel } from '../../define.ts';
import { refused, said } from '../../program.ts';
import type { Respond } from '../../program.ts';

const battery: Respond = (state) => {
    const { power } = state;
    if (power.onBattery && !power.battery) {
        return [refused, state];
    }
    const [source, charge] = power.onBattery
        ? ['Battery Power', 'discharging']
        : ['AC Power', 'charged'];
    const held = power.battery
        ? ` -InternalBattery-0 (id=4653155)\t${power.percent}%; ${charge}; 0:00 remaining present: true\n`
        : '';
    return [said({ stdout: `Now drawing from '${source}'\n${held}` }), state];
};

export const program = defineModel({
    scenarios: [{ respond: battery, shape: '-g batt' }],
    description:
        "`pmset -g batt`, on the Mac alone: where the Mac draws its power from, and, for a Mac with a battery, the battery's charge on a line of its own. What it reads of a machine is its power.",
    observe: ({ power }) => [
        `battery=${power.battery} percent=${power.percent} on-battery=${power.onBattery}`,
    ],
    program: 'pmset',
});
