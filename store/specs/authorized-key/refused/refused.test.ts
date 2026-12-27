import { effect } from '../../../machines/plugins/authorized-key/effect.ts';
import { refusal } from '../../__setup__/said.ts';
import { pub } from '../__setup__/keys.ts';

const holds = ['PRIVATE', 'KEY'].join(' ');
const privateKey = [
    '-----BEGIN OPENSSH ',
    holds,
    '-----\nb3Blbn\n-----END OPENSSH ',
    holds,
    '-----',
].join('');

describe('refused', () => {
    test('testAnythingButOnePublicKeyIsRefused', () => {
        // Given - what is no one public key, each with the sentence it is refused with
        const refused: readonly (readonly [string, string])[] = [
            [privateKey, 'it is a private key, and only a public key is ever written'],
            [
                `${pub('ssh-ed25519')}\n${pub('ssh-rsa')}`,
                'it is more than one line: one public key, as `ssh-keygen` writes it',
            ],
            [
                `command="/bin/sh" ${pub('ssh-ed25519')}`,
                'its first word is no kind of key the sign-in server reads: options in front of a key are never written',
            ],
            ['ssh-ed25519', 'it is no public key: a kind, a body and at most a comment'],
            [
                `${pub('ssh-ed25519')} a b`,
                'it is no public key: a kind, a body and at most a comment',
            ],
            [
                `ssh-ed25519 ${pub('ssh-rsa').slice('ssh-rsa '.length)}`,
                'its body is not a key of the kind it names',
            ],
            ['ssh-ed25519 not*base64', 'its body is not a key of the kind it names'],
            [`${pub('ssh-ed25519')}.`, 'its body is not a key of the kind it names'],
        ];

        // When - each is handed to the effect
        const said = refused.map(([value]) => refusal(() => effect().blocks?.(value)));

        // Then - each is refused in its sentence, which never repeats what it was given
        expect(said).toStrictEqual(refused.map(([, sentence]) => sentence));
    });
});
