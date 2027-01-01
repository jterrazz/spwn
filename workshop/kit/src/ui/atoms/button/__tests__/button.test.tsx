import { verify } from '../../../../../../src/__tests__/verify';
import story from '../__design__/button.design';

verify('Button', story, { ...story.args, children: story.args.children });
