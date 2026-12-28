import { background } from '../../../../../kernel/confirmation/context.ts';
import { thrown } from '../../../../device/__tests__/device/mac.ts';
import { otherBuild } from '../../../../device/contract/modes.ts';
import { Enclave } from '../../../__tests__/engine/devices/enclave-door.adapter.ts';
import { login } from '../../../__tests__/engine/devices/mac.ts';
import { File } from '../../../__tests__/engine/devices/wrapped.adapter.ts';
import { Keychain } from '../../../__tests__/engine/keychain-door.adapter.ts';
import { devicesOf } from '../../../composition.ts';

const context = background();

describe('head', () => {
    test('the head is an item of the keychain: none is no head, a locked keychain an error, and one Spwn never wrote anchors nothing', async () => {
        // Given - a keychain with no head, and the anchor the engine makes of it
        const keychain = new Keychain();
        const { anchor } = devicesOf({ enclave: new Enclave(), keychain, kept: new File(), login });
        const head = { digest: 'c2Vh', generation: 9_007_199_254_740_993n };

        // When - the head is read, written and read, asked of a locked keychain, then read once it is no head
        const none = await anchor.read(context);
        await anchor.write(context, head);
        const kept = await anchor.read(context);
        keychain.locked = true;
        const locked = [
            await thrown(async () => await anchor.read(context)),
            await thrown(async () => {
                await anchor.write(context, head);
            }),
        ];
        keychain.locked = false;
        keychain.items.set('device.head', new TextEncoder().encode('{"generation":7}'));
        const planted = await anchor.read(context);

        // Then - each is answered as the book needs it, and the head is the one item of its name
        expect([none, kept, planted, locked, [...keychain.items.keys()]]).toStrictEqual([
            [{ digest: '', generation: 0n }, false],
            [head, true],
            [{ digest: '', generation: 0n }, true],
            ['device.unchecked', 'device.unchecked'],
            ['device.head'],
        ]);
    });

    test('an item another build of Spwn made is told as that, never as a locked keychain', async () => {
        // Given - an open keychain whose items another build made
        const keychain = new Keychain();
        keychain.foreign = true;
        const { anchor } = devicesOf({ enclave: new Enclave(), keychain, kept: new File(), login });

        // When - the head is read and written
        const refused = [
            await thrown(async () => await anchor.read(context)),
            await thrown(async () => {
                await anchor.write(context, { digest: 'c2Vh', generation: 1n });
            }),
        ];

        // Then - the cause is the build, and no word asks to unlock what is open
        expect(refused).toStrictEqual(['device.other-build', 'device.other-build']);
        expect(otherBuild.repair).not.toContain('unlock');
    });
});
