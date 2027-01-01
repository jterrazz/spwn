import { verify } from '../../../../../../src/__tests__/verify';
import story from '../__design__/chip.design';

verify('Chip', story, { ...story.args, children: story.args.children });
