import { verify } from '../../../../../../src/__tests__/verify';
import story from '../__design__/keycap.design';

verify('Keycap', story, { ...story.args, children: story.args.children ?? '⌘' });
