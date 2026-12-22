import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Value } from '../../../../kernel/secret/value.ts';
import { presentedBy } from '../../../device/contract/presented.ts';
import { noField, noKeychain, noSignIn } from '../../contract/modes.ts';
import type { AddInput } from '../../contract/vault.ts';
import type { Field, Keychain, SignIns } from './gateway/gateway.ts';

type Inputs = {
    readonly field: Field;
    readonly keychain: Keychain;
    readonly signIns: SignIns;
};

async function supported(check: () => unknown): Promise<boolean> {
    try {
        return (await check()) === true;
    } catch {
        return false;
    }
}

export async function supportedInput(
    given: Inputs,
    context: Context,
    input: AddInput,
): Promise<void> {
    const { field, signIns, keychain } = given;
    const service = input['from-sign-in'];
    const local = presentedBy(context) === undefined && !context.signal.aborted;
    const asked = async (): Promise<boolean> =>
        service === '' ? await field.available() : signIns.available(service);
    if (!local || !(await supported(asked))) {
        throw service === '' ? noField.of('this Mac') : noSignIn.of(service);
    }
    if (!(await supported(() => keychain.available?.() ?? true))) {
        throw noKeychain.of(input.name);
    }
}

export async function entered(given: Inputs, context: Context, input: AddInput): Promise<Value> {
    const service = input['from-sign-in'];
    try {
        const value =
            service === ''
                ? await given.field.typed(
                      context,
                      `the value of ${input.name}, kept in this Mac's vault`,
                  )
                : await given.signIns.token(context, service);
        if (context.signal.aborted) {
            value.wipe();
            context.signal.throwIfAborted();
        }
        return value;
    } catch {
        throw service === '' ? noField.of('this Mac') : noSignIn.of(service);
    }
}
