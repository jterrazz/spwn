import { verify } from '../../../../../../src/__tests__/verify';
import story from '../__design__/machine-identity.design';

verify('MachineIdentity', story, story.args);
