import type { Image } from '../../../../../application/fleet/model.ts';

const SYSTEMS: Readonly<Record<string, string>> = {
    darwin: 'macOS',
    linux: 'Linux',
    macos: 'macOS',
};

// value: the image that something left was meant for, by the name of what was left.
export const meant = (name: string): string => name.replace(/^(?:build|next)-/u, '');

// value: even a local image can lack a declared system. What an interrupted build or update left has its image's, or
// value: none to say.
export function systemOf(
    image: Image,
    images: readonly Image[] = [],
): { readonly known: boolean; readonly said: string } {
    const left = image.state === 'interrupted';
    const system =
        image.system === '' && left
            ? (images.find((one) => one.name === meant(image.name))?.system ?? '')
            : image.system;
    return system === ''
        ? { known: false, said: left ? '' : 'Unknown' }
        : { known: true, said: SYSTEMS[system] ?? system };
}
