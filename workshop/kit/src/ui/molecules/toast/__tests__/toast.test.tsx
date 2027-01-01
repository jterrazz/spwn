import { verify } from '../../../../../../src/__tests__/verify';
import story from '../__design__/toast.design';

verify('Toast', story, { ...story.args, children: story.args.children });
