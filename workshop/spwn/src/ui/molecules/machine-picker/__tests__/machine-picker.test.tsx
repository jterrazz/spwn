import { verify } from '../../../../../../src/__tests__/verify';
import story from '../__design__/machine-picker.design';

verify('MachinePicker', story, {
    ...story.args,
    onSelect: story.args.onSelect ?? (() => undefined),
});
