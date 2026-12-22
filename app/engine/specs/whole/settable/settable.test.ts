import { settable } from '@spwn/core/engine/engine';
import { effects } from '@spwn/store';

const body = Buffer.concat([Buffer.from([0, 0, 0, 11]), Buffer.from('ssh-ed25519')]);
const key = `ssh-ed25519 ${body.toString('base64')}`;

describe('settable', () => {
    test('the settings the store ships write one file of a machine, the public keys, and the door takes no other', () => {
        // Given - every setting of the store that keeps a block in a file
        const writing = effects.filter((one) => one.blocks !== undefined);
        const files = writing.flatMap((one) => one.blocks?.(key) ?? []).map((one) => one.file);

        // Then - a file added here passes as words of a command, so it must never hold a secret
        expect(writing.map((one) => one.name)).toStrictEqual(['authorized-key']);
        expect([files, settable]).toStrictEqual([
            ['.ssh/authorized_keys'],
            ['.ssh/authorized_keys'],
        ]);
    });
});
