import { verify } from '../../../../../../src/__tests__/verify';
import story from '../__design__/machinefile-card.design';

verify('MachinefileCard', story, story.args);
