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
    when: "the image's own guest runs, so it is neither deleted nor fetched again",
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
    repair: 'inspect any leftover guest or image in the hypervisor and resolve the reported cause before rebuilding',
    type: failed,
    when: 'a build step failed and an image, build guest or record may remain for manual recovery',
});

export const hostFailed = new Mode({
    code: 'image.host-failed',
    repair: 'check the reported cause and run `doctor` before trying again',
    type: failed,
    when: 'Spwn could not read or update the images on this Mac',
});
