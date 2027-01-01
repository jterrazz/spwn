import { verify } from '../../../../../../src/__tests__/verify';
import story from '../__design__/ghost.design';

verify('Ghost', story, story.args);
