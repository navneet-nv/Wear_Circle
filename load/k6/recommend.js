import { sleep } from 'k6';
import { call, someUser, TARGETS } from './common.js';

// 10 people who ask for outfits. Only against an API with the fake AI: each request would cost money.
// A user has 20 a day, so 100 users allow 2000 requests.
export const options = { vus: 10, duration: __ENV.DURATION || '5m', thresholds: TARGETS };

export default function () {
  call('POST', '/api/v1/recommendations', someUser(), { text: 'Party with friends tonight' });
  sleep(1);
}
