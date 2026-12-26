import { Restated } from '../../../kernel/failure/restated.ts';
import { noImage } from './modes.ts';

// value: an image a make found as it claimed its machine, and that is gone as it makes it.
export const imageDeleted = new Restated(noImage, {
    repair: 'create the machine again: Spwn fetches the image first',
    when: 'the image was deleted while the machine was being made',
});
