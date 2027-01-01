import { verify } from '../../../../../../src/__tests__/verify';
import story from '../__design__/row.design';

verify('Row', story, { ...story.args, children: story.args.children });
