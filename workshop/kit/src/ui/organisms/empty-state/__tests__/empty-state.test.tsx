import { verify } from '../../../../../../src/__tests__/verify';
import story from '../__design__/empty-state.design';

verify('EmptyState', story, story.args);
