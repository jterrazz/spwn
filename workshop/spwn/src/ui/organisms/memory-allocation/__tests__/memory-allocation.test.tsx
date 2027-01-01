import { verify } from '../../../../../../src/__tests__/verify';
import story from '../__design__/memory-allocation.design';

verify('MemoryAllocation', story, story.args);
