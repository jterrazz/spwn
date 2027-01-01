import { verify } from '../../../../../../src/__tests__/verify';
import story from '../__design__/health-count.design';

verify('HealthCount', story, story.args);
