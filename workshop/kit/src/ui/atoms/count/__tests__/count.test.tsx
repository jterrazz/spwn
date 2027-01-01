import { verify } from '../../../../../../src/__tests__/verify';
import story from '../__design__/count.design';

verify('Count', story, story.args);
