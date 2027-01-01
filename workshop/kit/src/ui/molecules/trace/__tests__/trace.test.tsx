import { verify } from '../../../../../../src/__tests__/verify';
import story from '../__design__/trace.design';

verify('Trace', story, story.args);
