import { sleep } from 'k6';
import { call, someUser, TARGETS } from './common.js';

// 50 people who look around: the wardrobe, the next page, one piece, the history
export const options = {
  vus: 50,
  duration: __ENV.DURATION || '5m',
  thresholds: {
    ...TARGETS,
    // Asks for a line of its own in the report
    'http_req_duration{name:GET /api/v1/items}': ['p(95)<300'],
    'http_req_duration{name:GET /api/v1/items/summary}': ['p(95)<300'],
    'http_req_duration{name:GET /api/v1/items/:id}': ['p(95)<300'],
    'http_req_duration{name:GET /api/v1/recommendations}': ['p(95)<300'],
  },
};

export default function () {
  const user = someUser();
  call('GET', '/api/v1/me', user);
  const page = call('GET', '/api/v1/items', user).json();
  call('GET', '/api/v1/items/summary', user);
  sleep(1 + Math.random());
  if (page.nextCursor) call('GET', `/api/v1/items?cursor=${page.nextCursor}`, user);
  if (page.data.length > 0) call('GET', `/api/v1/items/${page.data[0].id}`, user);
  sleep(1 + Math.random());
  call('GET', '/api/v1/recommendations', user);
  sleep(1 + Math.random());
}
