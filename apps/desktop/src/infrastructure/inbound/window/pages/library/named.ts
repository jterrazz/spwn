import type { Image } from '../../../../../application/fleet/model.ts';

const OPEN =
    'The public password of its base may still open it. Update builds it again, closed. A machine made from it is closed at its next start.';

// value: what is said of an image still open: its update asks its name when Spwn cannot be sure it made it.
export function openOf({ unproved }: Pick<Image, 'unproved'>): string {
    return unproved ? `${OPEN} It asks you to type its name first.` : OPEN;
}
