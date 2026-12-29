import { sleep } from 'k6';
import { call, someUser, TARGETS } from './common.js';

// A link goes around: from nobody to 200 people within half a minute
export const options = {
  stages: [
    { duration: '30s', target: 200 },
    { duration: __ENV.HOLD || '30s', target: 200 },
    { duration: '5s', target: 0 },
  ],
  thresholds: TARGETS,
};

export default function () {
  call('GET', '/health', 'nobody');
  call('GET', '/api/v1/items', someUser());
  sleep(1);
}
