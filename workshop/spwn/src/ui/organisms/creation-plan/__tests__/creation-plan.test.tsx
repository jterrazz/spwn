import { verify } from '../../../../../../src/__tests__/verify';
import story from '../__design__/creation-plan.design';

verify('CreationPlan', story, story.args);
