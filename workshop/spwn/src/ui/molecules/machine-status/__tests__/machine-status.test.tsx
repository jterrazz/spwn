import { verify } from '../../../../../../src/__tests__/verify';
import story from '../__design__/machine-status.design';

verify('MachineStatus', story, story.args);
