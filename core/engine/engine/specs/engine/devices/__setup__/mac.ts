import { given } from '../../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../../kernel/record/process.ts';
import { compose } from '../../../../../device/composition.ts';
import type { Device } from '../../../../../device/composition.ts';
import { clock } from '../../../../../device/specs/device/__setup__/fake.ts';
import { device } from '../../../../../device/specs/device/__setup__/lines.ts';
import { ask, code, families } from '../../../../../device/specs/device/__setup__/mac.ts';
import { devicesOf } from '../../../../composition.ts';
import { Keychain } from '../../__setup__/keychain-door.adapter.ts';
import { Enclave } from './enclave-door.adapter.ts';
import { File } from './wrapped.adapter.ts';

export const login = '/Users/you/Library/Keychains/login.keychain-db';

// value: one real Mac as a proof holds it: the door's enclave, the file of its device key and its keychain, each in
// the memory of the process, and the devices composed over the three doors the engine makes of them.
export type Mac = {
    readonly brick: Device;
    readonly enclave: Enclave;
    readonly file: File;
    readonly keychain: Keychain;
};

// value: the same Mac with its engine opened, or opened again: the devices composed anew over what it holds.
export function started(mac: Omit<Mac, 'brick'>): Mac {
    const doors = devicesOf({
        enclave: mac.enclave,
        keychain: mac.keychain,
        kept: mac.file,
        login,
    });
    return {
        ...mac,
        brick: compose({ ...doors, clock, families: () => families, shelf: inProcess() }),
    };
}

export function newMac(): Mac {
    return started({ enclave: new Enclave(), file: new File(), keychain: new Keychain() });
}

// value: a call asked at this Mac, the owner having given his word: the code of its refusal, empty when it answered.
export async function asked(mac: Mac, name: string, input: unknown): Promise<string> {
    const told = await ask(mac.brick.calls, given(background()), name, input);
    return code(told.error);
}

export async function pairing(mac: Mac, name: string): Promise<string> {
    return await asked(mac, 'devices.pair', { channels: '', key: device(), name });
}
