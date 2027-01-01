import { verify } from '../../../../../src/__tests__/verify';
import story from '../__design__/machine-overview-view.design';

verify('MachineOverview', story, {
    ...story.args,
    onInspect: story.args.onInspect ?? (() => undefined),
});
