import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import { nearest } from '../../../../kernel/schema/wording.ts';
import { badSwitches, strangeName, switchesKey } from '../../contract/switches.ts';
import type { Check } from './planned.ts';

// value: what the key `extensions` of a file says, line by line: the switch of each extension of this build it names,
// or why its value is no switch; and the names it holds that are no extension of this build, each with the nearest this
// build has, empty when none is close.
export type Entries = {
    readonly said: ReadonlyMap<string, boolean | FailureError>;
    readonly strangers: readonly { readonly name: string; readonly near: string }[];
};

// value: what a file that says nothing under the key declares.
export const noEntry: Entries = { said: new Map(), strangers: [] };

function shown(value: unknown): string {
    return typeof value === 'string' ? value : JSON.stringify(value ?? '');
}

// invariant: what the key holds is a document of names; anything else is refused whole, since no line of it can be
// told apart. Each line is then read alone: one that cannot be read never decides for another.
export function entriesOf(wanted: string, names: readonly string[]): Entries {
    if (wanted === '' || wanted === 'null') {
        return noEntry;
    }
    let held: unknown;
    try {
        held = JSON.parse(wanted);
    } catch (error) {
        throw badSwitches.because(switchesKey, error);
    }
    if (typeof held !== 'object' || held === null || Array.isArray(held)) {
        throw badSwitches.because(
            switchesKey,
            new TypeError('json: the key holds no document of names'),
        );
    }
    const said = new Map<string, boolean | FailureError>();
    const strangers: { name: string; near: string }[] = [];
    for (const [name, value] of Object.entries(held).toSorted(([a], [b]) => (a < b ? -1 : 1))) {
        if (!names.includes(name)) {
            strangers.push({ name, near: nearest(name, names) });
        } else if (value === 'on' || value === 'off') {
            said.set(name, value === 'on');
        } else {
            said.set(name, badSwitches.of(`${name}: ${shown(value)}`));
        }
    }
    return { said, strangers };
}

// value: the refusal of the names a file holds that this build does not have, each with the nearest it does; none when
// it has them all. A newer Spwn is named only for one that is near none, since a near one is a slip of the hand.
export function strange(strangers: Entries['strangers']): FailureError | undefined {
    const said = strangers.map(({ name, near }) =>
        near === ''
            ? `\`${name}\`, which a newer Spwn may know`
            : `\`${name}\`, the nearest it has is \`${near}\``,
    );
    return said.length === 0
        ? undefined
        : strangeName.of(`no extension of this build: ${said.join('; ')}`);
}

// invariant: each line of a followed file that is not read is one need of its machine, whether or not the extension
// it names has a check: a stopped extension is never silent. A file that cannot be read
// whole leaves this check unread, which is a need too.
export function linesCheck(
    declared: (context: Context, machine: string) => Promise<readonly [file: string, Entries]>,
): Check {
    return {
        name: 'switches',
        read: async (context, machine) => {
            const [file, { said, strangers }] = await declared(context, machine);
            const unfollow = `or stop following the file: \`machinefile unfollow --on ${machine}\``;
            return [
                ...[...said]
                    .filter(([, on]) => typeof on !== 'boolean')
                    .map(([name]) => ({
                        repair: `write \`on\` or \`off\` after it, ${unfollow}`,
                        says: `${file}: \`${name}\` under \`${switchesKey}:\` is neither on nor off, so nothing of it starts here`,
                    })),
                ...strangers.map(({ name, near }) => ({
                    repair:
                        near === ''
                            ? `update Spwn if the file is written for a newer one, correct the name, ${unfollow}`
                            : `write \`${near}\`, the nearest name this build has, ${unfollow}`,
                    says: `${file}: \`${name}\` under \`${switchesKey}:\` is no extension of this build, so its line is not read`,
                })),
            ];
        },
    };
}
