import { accounts } from '@spwn/extensions/accounts';
import {
    defineSystem,
    given,
    background,
    macos,
    newMachine,
    systemOf,
    ubuntu,
} from '@spwn/core/engine/extensiontest';
import type { Machine, SystemDefinition } from '@spwn/core/engine/extensiontest';

// value: a system of the kit whose home holds the files a proof lays, each by its path below the home, and whose
// services take the tokens a proof names, each as the account it names.
export function grounded(
    definition: SystemDefinition,
    files: Readonly<Record<string, string>>,
    signed: Readonly<Record<string, string>>,
): ReturnType<typeof systemOf> {
    const home = definition.ground.home ?? '';
    return systemOf(
        defineSystem({
            ...definition,
            ground: {
                ...definition.ground,
                files: Object.fromEntries(
                    Object.entries(files).map(([below, content]) => [`${home}/${below}`, content]),
                ),
                signed: { ...signed },
            },
        }),
    );
}

// value: a machine of each system of the kit, its home holding the planted token of one kind in the file its program
// keeps it in, which its service takes as the account named, or refuses when none is.
export function planted(keeps: string, line: string, token: string, account: string): Machine[] {
    return [ubuntu, macos].map((definition) =>
        newMachine('dev', accounts()).on(
            grounded(definition, { [keeps]: line }, account === '' ? {} : { [token]: account }),
        ),
    );
}

// value: what a machine answers, as every face is handed it: the command's document and its refusal, the page folded
// from the answer, the check's findings, the key's plan, and every command the machine was asked to run.
export async function everything(dev: Machine): Promise<string> {
    const e = accounts();
    const context = given(background());
    const [exit, answered, refused] = await dev.command('accounts', 'list', '--on', 'dev');
    const said = [answered, refused];
    if (exit === 0) {
        said.push(JSON.stringify(e.pages[0].blocks(answered)));
    }
    try {
        for (const finding of await e.checks[0].read(context, dev)) {
            said.push(finding.says, finding.repair);
        }
    } catch (error) {
        said.push(error instanceof Error ? error.message : String(error));
    }
    try {
        for (const step of await e.keys[0].plan?.(context, dev, '["gh","npm"]') ?? []) {
            said.push(step.does(), step.run().join(' '));
        }
    } catch (error) {
        said.push(error instanceof Error ? error.message : String(error));
    }
    return [...said, ...dev.ran].join('\n');
}
