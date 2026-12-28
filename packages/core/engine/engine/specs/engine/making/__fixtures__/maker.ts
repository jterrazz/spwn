import { join } from 'node:path';

import { given } from '../../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../../kernel/record/process.ts';
import { compose } from '../../../../../device/composition.ts';
import { clock } from '../../../../../device/__tests__/device/fake.ts';
import { device } from '../../../../../device/__tests__/device/lines.ts';
import { ask, code } from '../../../../../device/__tests__/device/mac.ts';
import { createSystem, realKernel } from '../../../../../system/composition.ts';
import { devicesOf, keptIn } from '../../../../composition.ts';
import { Keychain } from '../../../../__tests__/engine/keychain-door.adapter.ts';
import { Enclave } from '../../../../__tests__/engine/devices/enclave-door.adapter.ts';

// value: the devices of an engine in a program of its own, over the real files of the state of the home it is handed
// and an enclave held in its memory, whose wrapping any other program opens. It says `making` once its enclave is
// asked for a key, having found no file, and makes it once its input ends; then it says what it was asked.

// value: whether an answer says its asking made the key; none for one that says nothing of it.
function madeIn(out: unknown): boolean | undefined {
    return typeof out === 'object' && out !== null && 'made' in out ? out.made === true : undefined;
}

const [, , home = '', act = ''] = process.argv;
const state = join(home, '.local/state/spwn-next');
const told = await createSystem(
    realKernel((exit) => {
        throw new Error('the process was asked to end', { cause: exit });
    }),
).opened(state, home);
if ('refused' in told) {
    throw new Error(told.refused);
}
const { local } = told;

class Waiting extends Enclave {
    override async create(): ReturnType<Enclave['create']> {
        console.log('making');
        await Bun.stdin.text();
        return await super.create();
    }
}

const kept = keptIn(
    async () => await local.files(state),
    async (name) => {
        const folder = await local.held(state);
        if (typeof folder === 'string') {
            throw new TypeError(folder);
        }
        try {
            return { owner: local.uid, stat: await folder.stat(name) };
        } finally {
            await folder.close();
        }
    },
);
const doors = devicesOf({ enclave: new Waiting(), keychain: new Keychain(), kept, login: '' });
const brick = compose({ ...doors, clock, families: () => ['devices'], shelf: inProcess() });
const context = given(background());
const asked =
    act === 'pair'
        ? await ask(brick.calls, context, 'devices.pair', {
              channels: '',
              key: device(),
              name: 'phone',
          })
        : await ask(brick.calls, context, 'devices.key', {});
const key = asked.error === undefined ? await brick.own(context) : '';
console.log(JSON.stringify({ key, made: madeIn(asked.out), refused: code(asked.error) }));
