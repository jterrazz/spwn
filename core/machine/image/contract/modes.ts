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
    repair: 'name a Machinefile whose `vm.image.from` names the base its image starts from',
    type: refused,
    when: "the Machinefile makes no image: it cannot be read, it says no `vm.image.from` or a word of `vm` a build does not read, or its name is no image's",
});

export const unpinned = new Mode({
    code: 'image.unpinned',
    repair: 'name the base by its digest, never by a tag that moves',
    type: refused,
    when: "the base a Machinefile's `vm.image.from` names is no `<repository>@sha256:<digest>`, so nothing is fetched",
});

export const buildFailed = new Mode({
    code: 'image.build-failed',
    repair: 'read the cause, then build again',
    type: failed,
    when: 'a step of the build did not end, and it left no image, no build guest and no record of either',
});

export const hostFailed = new Mode({
    code: 'image.host-failed',
    repair: 'read the cause, then ask again',
    type: failed,
    when: 'the hypervisor or the memory of the engine could not be read or did not do what was asked',
});
