import { program } from '../../../../kernel/configuration/place.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import { noKeychain } from '../../contract/modes.ts';
import type { Copy, Granted, Revoked } from '../../contract/vault.ts';
import { grantee } from '../domain/book.ts';
import { fileOf, rooming, usedBy } from '../domain/placing.ts';

type Of<Machine extends string> = Readonly<Record<'secret' | Machine, string>>;

// value: why a secret did not reach a machine, in declared words that name neither.
export function whenOf(error: unknown): string {
    return held(error)?.mode.when ?? 'the machine did not take it';
}

// value: why the secrets of a start did not reach their machine, none when all did: one by its reason, several by their
// count and each reason once, with how many had it when they differ. It names no secret, since a locked screen may show it.
export function unarrived(reasons: readonly string[]): string | undefined {
    if (reasons.length < 2) {
        return reasons[0];
    }
    const each = [...new Set(reasons)];
    const said = each.map((reason) => {
        const count = reasons.filter((one) => one === reason).length;
        return each.length === 1 ? reason : `${reason} (${String(count)})`;
    });
    return `${String(reasons.length)} secrets did not arrive: ${said.join('; ')}`;
}

export function reasonOf(error: unknown): string {
    const failure = held(error);
    return failure === undefined ? whenOf(error) : `${failure.mode.when}: ${failure.subject}`;
}

// value: what became of the copy of a secret in a machine it is approved for, as it was read there.
export const kept = 'ready on the machine';
export const gone = 'lost, given again at the next start';
export const resting = 'given at the next start';
export const unknownYet = 'not read';

// value: the same for a secret whose removal was cut short, which no start hands to a machine again.
export const takenBack = 'taken back';
export const stoppedWith = 'none, the machine is stopped';

// value: what a person does of a removal cut short, naming the machines that still hold a copy, or may.
export function unfinishedNext(name: string, left: readonly Copy[]): string {
    const named = (copy: string): string =>
        left
            .filter((one) => one.copy === copy)
            .map(({ machine }) => machine)
            .join(', ');
    const [holding, unread] = [named(kept), named(unknownYet)];
    return [
        `its removal is not finished: run \`${program} vault remove ${name} --yes\` again`,
        ...(holding === '' ? [] : [`still held in ${holding}, until then or until it is stopped`]),
        ...(unread === '' ? [] : [`could not be read in ${unread}, which may still hold it`]),
    ].join('; ');
}

// value: why an approval an earlier Spwn wrote gives its machines nothing, and what a person does to give it.
export function approvedBefore(name: string, machines: readonly string[]): string {
    const again = machines.map((one) => `\`${program} vault grant ${name} --to ${one}\``);
    return `approved for ${machines.join(', ')} by an earlier Spwn, which hands nothing: run ${again.join(', then ')}`;
}

// value: the steps of an addition, once its value is asked.
export function addSteps(name: string): readonly string[] {
    return ["keep it in this Mac's keychain", `write ${name} in the book of the vault`];
}

// value: a value kept in the keychain whose name the book did not take.
export function unwritten(name: string): FailureError {
    return noKeychain.of(name, `\`${program} vault list\` before you add or remove ${name} again`);
}

// value: the steps of an approval, for a machine that runs or not.
export function grantSteps(secret: string, machine: string, runs: boolean): readonly string[] {
    const when = runs ? 'now, and each time Spwn starts it' : 'each time Spwn starts it';
    return [
        `ask you at this Mac to approve ${machine} for ${secret}`,
        'write your approval in the book of the vault',
        `as root in ${machine}, ${rooming.does}, ${when}`,
        `write the value in the memory of ${machine}, in ${fileOf(secret)}, ${when}`,
    ];
}

// value: what became of an approval: the machine runs and holds the value, holds it once started, or failed to take it.
export function grantOf({ secret, to }: Of<'to'>, runs: boolean, failed?: string): Granted {
    const answer = { secret, to, use: usedBy(secret) };
    if (failed !== undefined) {
        const note = `your approval is recorded, but ${to} does not hold the value yet: ${failed}. Solve it, then restart ${to}`;
        return { ...answer, left: [to], note };
    }
    const note = runs
        ? `${to} holds it in its memory now, and again each time Spwn starts it`
        : `${to} is stopped: it holds it in its memory each time Spwn starts it`;
    return { ...answer, note };
}

function back(secret: string, creations: readonly string[]): readonly string[] {
    return creations.map(
        (creation) =>
            `delete ${fileOf(secret)} from the memory of ${grantee(creation)}, if it runs`,
    );
}

export function revokeSteps(
    secret: string,
    machine: string,
    creations: readonly string[],
): readonly string[] {
    return [
        ...back(secret, creations),
        `end your approval for ${machine} to use ${secret} in the book of the vault`,
    ];
}

export function removeSteps(
    secret: string,
    ended: readonly string[],
    creations: readonly string[],
): readonly string[] {
    return [
        ...back(secret, creations),
        `remove the value of ${secret} from this Mac's keychain`,
        ...ended.map((machine) => `end your approval for ${machine} to use ${secret}`),
        `remove ${secret} from the book of the vault`,
    ];
}

// value: an approval ended: what became of the copy. One a program already read is beyond Spwn, so the person is told what
// ends it. An approval no value ever followed says so.
export function revokeOf(
    { from, secret }: Of<'from'>,
    handed: boolean,
    left: readonly string[],
): Revoked {
    if (!handed) {
        return { from, note: `${from} was handed no value under this approval`, secret };
    }
    const read =
        'What a program already read stays with it: change the secret at its service to end that';
    return left.length === 0
        ? { from, note: `${from} no longer holds it. ${read}`, secret }
        : {
              from,
              left,
              note: `your approval is over, but the copy in the memory of ${from} could not be deleted: stop ${from}, and it goes. ${read}`,
              secret,
          };
}
