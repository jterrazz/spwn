import { background } from '../../../../../kernel/confirmation/context.ts';
import { device } from '../../../__tests__/device/lines.ts';
import { asked, list, newMac, paired, restarted } from '../../../__tests__/device/mac.ts';
import type { Mac } from '../../../__tests__/device/mac.ts';
import { otherBuild, rolledBack, unchecked } from '../../../contract/modes.ts';

const context = background();

async function why(mac: Mac): Promise<string> {
    const told = await mac.brick.closed(context);
    return told?.says ?? '';
}

describe('closed', () => {
    test('a book that lets its devices in, and one the keychain does not check while it lists none, tell nothing', async () => {
        // Given - a Mac that paired none, its keychain open then locked, and one that paired a phone
        const mac = newMac();
        const open = await why(mac);
        mac.anchor.locked = true;
        const locked = await why(mac);
        const phoned = newMac();
        await paired(phoned, 'phone', device());

        // Then - nothing is said
        expect([open, locked, await why(phoned)]).toStrictEqual(['', '', '']);
    });

    test('a book put back from before is told as changed, with the pairing that starts it again', async () => {
        // Given - a Mac that paired two devices and forgot one, and the book from before written back
        const mac = newMac();
        await paired(mac, 'phone', device());
        await paired(mac, 'tablet', device());
        const [before] = await mac.shelf.get(context, 'device.book', 'book');
        await asked(mac, 'devices.forget', { device: 'phone' });
        mac.shelf.plant('device.book', 'book', before);

        // When - it is asked while the engine runs, then after a restart
        const { writes } = mac.anchor;
        const told = await mac.brick.closed(context);
        const after = await why(restarted(mac));

        // Then - it says no device is let in and writes nothing, and the engine opened again says the book changed
        expect(told?.says).toBe(`no paired device is let in: ${rolledBack.when}`);
        expect([told?.repair, mac.anchor.writes - writes]).toStrictEqual([rolledBack.repair, 0]);
        expect(after).toContain('so it was changed outside Spwn');
    });

    test('a book a locked keychain, or one that keeps it from this build, does not check is told with that cause', async () => {
        // Given - a Mac that paired a phone
        const mac = newMac();
        await paired(mac, 'phone', device());

        // When - its keychain is locked, then open but another build's
        mac.anchor.locked = true;
        const locked = await mac.brick.closed(context);
        mac.anchor.locked = false;
        mac.anchor.foreign = true;
        const foreign = await mac.brick.closed(context);
        const listed = await list(mac);

        // Then - each is told with its own cause and repair, and the list says it is not checked
        expect([locked?.repair, foreign?.repair]).toStrictEqual([
            unchecked.repair,
            otherBuild.repair,
        ]);
        expect(foreign?.says).toContain(otherBuild.when);
        expect(listed.unchecked).toBe(true);
    });
});
