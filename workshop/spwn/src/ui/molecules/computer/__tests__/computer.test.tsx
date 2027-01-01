import { verify } from '../../../../../../src/__tests__/verify';
import story from '../__design__/computer.design';

verify('Computer', story, story.args);
