import { ending } from './assigned.ts';

// value: the words an address asks a build by: its system, its processor, its library of C, its channel.
const known = new Set(
    [
        'alpine android apple darwin debian fedora freebsd ios linux mac macos osx pc ubuntu unknown win32 win64 windows',
        '64 aarch64 amd64 arm arm64 armhf armv6 armv7 armv7l i386 i686 riscv64 universal x64 x86',
        'gnu gnueabihf musl msvc',
        'alpha beta canary development installer latest nightly preview production release stable',
    ].flatMap((line) => line.split(' ')),
);

const version = /^v?\d{1,4}(?:\.\d{1,4}){1,3}(?:[-+](?:alpha|beta|dev|pre|rc)(?:\.?\d{1,4})?)?$/iu;
const secretly = new RegExp(`${ending}$`, 'iu');

// invariant: what cannot be a secret of an address, decided here alone: a piece of its query, under no name of a
// secret, that is a version, or made of the words above and of nothing else. Any other may be one, a word of a
// dictionary included, since a password can be one, and is hidden.
export function ordinary(name: string, value: string): boolean {
    return (
        !secretly.test(name) &&
        (version.test(value) ||
            value
                .toLowerCase()
                .split(/[-_]/u)
                .every((word) => known.has(word)))
    );
}
