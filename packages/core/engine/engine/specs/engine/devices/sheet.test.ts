import { asked, newMac, pairing } from '../../../__tests__/engine/devices/mac.ts';

describe('sheet', () => {
    test('the sheet is shown once at a pairing, with the device and its fingerprint, and at no other call', async () => {
        // Given - a Mac whose owner accepts, then refuses, then is not there
        const mac = newMac();

        // When - three devices are paired, the book listed and this Mac shown
        mac.enclave.answer = 'accepted';
        const accepted = await pairing(mac, 'phone');
        mac.enclave.answer = 'declined';
        const declined = await pairing(mac, 'tablet');
        mac.enclave.answer = 'absent';
        const absent = await pairing(mac, 'watch');
        const others = [await asked(mac, 'devices.list', {}), await asked(mac, 'devices.show', {})];
        const reasons = mac.enclave.asked.map((reason) => [
            reason.split(' (SHA256:')[0],
            reason.includes(') into this Mac by '),
        ]);

        // Then - only the sheet that recognised him let a device in, and each pairing showed one sheet, as the Go asks
        expect([accepted, declined, absent, others, reasons]).toStrictEqual([
            '',
            'device.presence-refused',
            'device.no-presence',
            ['', ''],
            [
                ['let phone', true],
                ['let tablet', true],
                ['let watch', true],
            ],
        ]);
    });
});
