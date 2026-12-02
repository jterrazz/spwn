import { defineModel } from '../../define.ts';
import { compare, said } from '../../program.ts';
import type { Respond } from '../../program.ts';

// value: the format dpkg-query is asked for, a field of its own between `${` and `}`, written so.

const format = ['--showformat=$', String.raw`{Version}\n`].join('');

const version: Respond = (state, words) => {
    const named = words.name ?? '';
    const held = state.packages[named];
    if (held === undefined) {
        return [
            said({ exit: 1, stderr: `dpkg-query: no packages found matching ${named}\n` }),
            state,
        ];
    }
    return [said({ stdout: `${held}\n` }), state];
};

export const program = defineModel({
    scenarios: [{ respond: version, shape: `--show ${format} <name>` }],
    description:
        '`dpkg-query --show`, the version of a package the state holds, or that none was found, exit 1; it reads every package and its version.',
    observe: (state) =>
        Object.entries(state.packages)
            .toSorted(([a], [b]) => compare(a, b))
            .map(([named, held]) => `${named}=${held}`),
    program: 'dpkg-query',
});
