import { failed, notFound, refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';

export const noImage = new Mode({
    code: 'image.no-image',
    repair: 'name an image as `spwn images list` names it',
    type: notFound,
    when: 'this build knows no image of that name, or this Mac does not hold it',
});

export const running = new Mode({
    code: 'image.running',
    repair: 'stop what runs it, then ask again',
    type: refused,
    when: "the image's own guest runs, so it is neither deleted nor replaced",
});

export const occupied = new Mode({
    code: 'image.occupied',
    repair: 'read what `spwn images list` says of that name, then ask again; the machines made from an image keep their own disks',
    type: refused,
    when: 'something that is not a whole image Spwn made has that name on this Mac, so nothing was deleted or replaced',
});

export const unproved = new Mode({
    code: 'image.unproved',
    repair: 'rename that guest with Tart first, to keep it; at a terminal or in the window, Spwn asks its name',
    type: refused,
    when: 'Spwn cannot tell whether it made that guest, so it deletes nothing until a person types its name for that',
});

export const noRoom = new Mode({
    code: 'image.no-room',
    repair: 'free disk space, then ask again. To go without the image meanwhile, choose `spwn images delete <image> --confirm <image>` first; if what follows fails, no image is left',
    type: refused,
    when: 'the new image is made beside the old one, and this Mac has no room for both at the most the new one may take, so nothing was fetched and the old one is as it was',
});

export const nameHeld = new Mode({
    code: 'image.name-held',
    repair: 'give the Machinefile another filename; if a machine has that name, `spwn machines delete <machine> --confirm <machine>` frees it, and if another image has it, `spwn images delete <image> --confirm <image>` does',
    type: refused,
    when: 'a machine, or a guest Spwn did not make, has the name this image needs, so nothing was made or removed',
});

export const noRecipe = new Mode({
    code: 'image.no-recipe',
    repair: 'check the path under `machines/` and set `vm.image.from` to a base image pinned by digest',
    type: refused,
    when: 'Spwn could not read an image recipe from this Machinefile',
});

export const unpinned = new Mode({
    code: 'image.unpinned',
    repair: 'name the base by its digest, never by a tag that moves',
    type: refused,
    when: "the base a Machinefile's `vm.image.from` names is no `<repository>@sha256:<digest>`, so nothing is fetched",
});

export const buildFailed = new Mode({
    code: 'image.build-failed',
    repair: 'resolve the reported cause, then build again; an image held before is as it was. If the name is said occupied, `spwn images delete <image> --confirm <image>` removes what was left',
    type: failed,
    when: 'a build step failed, and an image or a build guest may remain',
});

export const buildLeft = new Mode({
    code: 'image.build-left',
    repair: 'read what `spwn images list` says of that guest',
    type: refused,
    when: 'a guest has the name Spwn makes this image in, and Spwn cannot prove that it made that guest, so nothing was removed',
});

export const hostFailed = new Mode({
    code: 'image.host-failed',
    repair: 'check the reported cause and run `spwn doctor` before trying again',
    type: failed,
    when: 'Spwn could not read or update the images on this Mac',
});
