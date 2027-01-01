import { verify } from '../../../../../../src/__tests__/verify';
import story from '../__design__/section.design';

verify('Section', story, { ...story.args, children: story.args.children });
