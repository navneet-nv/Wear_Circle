import http from 'k6/http';
import { check } from 'k6';

export const API = __ENV.API || 'http://localhost:4200';
const USERS = 100;

/** Every virtual user is somebody else, and on every round the next one. */
export const someUser = () => `load-${(__VU * 37 + __ITER) % USERS}`;

export function call(method, path, user, body) {
  const headers = { Authorization: `Bearer e2e:${user}`, 'Content-Type': 'application/json' };
  // One line in the report for each route, not for each address
  const tags = { name: `${method} ${path.split('?')[0].replace(/[0-9a-f]{24}/, ':id')}` };
  const res = http.request(method, `${API}${path}`, body ? JSON.stringify(body) : null, {
    headers,
    tags,
  });
  const isFine = check(res, { 'no error': ({ status }) => status >= 200 && status < 300 });
  // Status 0 means that no answer came at all; `error` then says why
  if (!isFine)
    console.error(`${tags.name}: ${res.status} ${res.error} ${String(res.body).slice(0, 200)}`);
  return res;
}

/** The targets of S5.2: 95 of 100 answers within 300 ms, fewer than 1 in 200 fail. */
export const TARGETS = {
  http_req_duration: ['p(95)<300'],
  http_req_failed: ['rate<0.005'],
};
