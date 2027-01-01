import { verify } from '../../../../../../src/__tests__/verify';
import story from '../__design__/memory-usage.design';

verify('MemoryUsage', story, story.args);
