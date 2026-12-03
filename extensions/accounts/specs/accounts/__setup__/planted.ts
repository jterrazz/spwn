import {
    background,
    defineSystem,
    given,
    macos,
    newMachine,
    systemOf,
    ubuntu,
} from '@spwn/core/engine/extensiontest';
import type { Machine, SystemDefinition } from '@spwn/core/engine/extensiontest';
import type { Finding, Step } from '@spwn/core/extension';
import { accounts } from '@spwn/extensions/accounts';

// value: a system of the kit whose home holds the files a proof lays, each by its path below the home, and whose
// services take the tokens a proof names, each as the account it names.
export function grounded(
    definition: SystemDefinition,
    files: Readonly<Record<string, string>>,
    signed: Readonly<Record<string, string>>,
): ReturnType<typeof systemOf> {
    const home = definition.ground.home ?? '';
    const laid = Object.entries(files).map(([below, content]): readonly [string, string] => [
        `${home}/${below}`,
        content,
    ]);
    const ground = { ...definition.ground, files: Object.fromEntries(laid), signed: { ...signed } };
    return systemOf(defineSystem({ ...definition, ground }));
}

// value: a machine of each system of the kit, its home holding the planted token of one kind in the file its program
// keeps it in, which its service takes as the account named, or refuses when none is.
export function planted(keeps: string, line: string, token: string, account: string): Machine[] {
    const signed = account === '' ? {} : { [token]: account };
    return [ubuntu, macos].map((definition) =>
        newMachine('dev', accounts()).on(grounded(definition, { [keeps]: line }, signed)),
    );
}

// value: the Accounts page drawn from what `accounts.list` answered, as JSON.
export function drawn(answered: string): string {
    const blocks = accounts().pages?.[0]?.blocks;
    if (blocks === undefined) {
        throw new Error('accounts draws no page of blocks');
    }
    return JSON.stringify(blocks(answered));
}

// value: the findings of the check `expired` on a machine.
export async function findings(dev: Machine): Promise<readonly Finding[]> {
    const check = accounts().checks?.[0];
    if (check === undefined) {
        throw new Error('accounts has no check');
    }
    return await check.read(given(background()), dev);
}

// value: the steps the key `signins` plans on a machine for a wanted document.
export async function planned(dev: Machine, wanted: string): Promise<readonly Step[]> {
    const plan = accounts().keys?.[0]?.plan;
    if (plan === undefined) {
        throw new Error('accounts has no key that plans');
    }
    return await plan(given(background()), dev, wanted);
}

function said(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

async function found(dev: Machine): Promise<readonly string[]> {
    try {
        const read = await findings(dev);
        return read.flatMap((finding) => [finding.says, finding.repair]);
    } catch (error) {
        return [said(error)];
    }
}

async function steps(dev: Machine): Promise<readonly string[]> {
    try {
        const plan = await planned(dev, '["gh","npm"]');
        return plan.flatMap((step) => [step.does(), step.run().join(' ')]);
    } catch (error) {
        return [said(error)];
    }
}

// value: what a machine answers, as every face is handed it: the command's document and its refusal, the page folded
// from the answer, the check's findings, the key's plan, and every command the machine was asked to run.
export async function everything(dev: Machine): Promise<string> {
    const [exit, answered, refused] = await dev.command('accounts', 'list', '--on', 'dev');
    const page = exit === 0 ? [drawn(answered)] : [];
    const told = [answered, refused, ...page, ...(await found(dev)), ...(await steps(dev))];
    return [...told, ...dev.ran].join('\n');
}
