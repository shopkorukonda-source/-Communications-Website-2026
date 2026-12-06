import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

const errors = new Rate('http_errors');
const latency = new Trend('page_latency', true);
const base = (__ENV.BASE_URL || '').replace(/\/$/, '');
const maxVus = Number(__ENV.MAX_VUS || 100);

export const options = {
  stages: [
    { duration: '1m', target: Math.min(25, maxVus) },
    { duration: '1m', target: Math.min(50, maxVus) },
    { duration: '2m', target: maxVus },
    { duration: '1m', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.02'],
    http_req_duration: ['p(95)<2500'],
    http_errors: ['rate<0.02'],
  },
};

export default function () {
  const paths = ['/', '/pan/app/'];
  for (const path of paths) {
    const response = http.get(base + path, {
      tags: { page: path },
      timeout: '20s',
    });
    latency.add(response.timings.duration);
    const ok = check(response, {
      'status is 2xx/3xx': (r) => r.status >= 200 && r.status < 400,
      'HTML response returned': (r) => String(r.headers['Content-Type'] || '').includes('text/html'),
    });
    errors.add(!ok);
  }
  sleep(1);
}
