// RNF-09 / TD-05: under normal load of 10 concurrent users for 15 minutes, at least 95% of consultations answer in
// under 2 s and at least 95% of ticket validations in under 1 s. Feature 012 (integration and resilience tests).
//
// Run (k6 in Docker, nothing to install; see README.md next to this file):
//   docker run --rm -i -e BASE_URL -e PASSENGER_EMAIL -e PASSENGER_PASSWORD grafana/k6:0.57.0 run - < rnf-09.k6.js
//
// Each virtual user acts like a passenger: it looks at the network, a stop's next departures, a journey, the
// timetables and tickets pages and the ticket types, and from time to time validates its ticket on a departing
// trip. Between actions it reads for a few seconds, as a person does. The gateway limits each client address to
// 60 requests a minute (RNF-11, PR #105); all virtual users of one run share one address, so the pace keeps the run
// under that limit (about 50 requests a minute in all). A 429 is counted apart and fails the run: it is the
// gateway refusing, not the service being slow.

import http from "k6/http";
import { check, sleep } from "k6";
import { Counter, Trend } from "k6/metrics";

const BASE = (__ENV.BASE_URL || "http://localhost:8000").replace(/\/$/, "");
const USERS = Number(__ENV.USERS || 10);
const DURATION = __ENV.DURATION || "15m";
// Seconds between two actions of one user: USERS / PACE ≈ requests per second in all (10 / 12 ≈ 0.83, 50 a minute).
const PACE = Number(__ENV.PACE || 12);

const consultation = new Trend("consultation_duration", true);
const validation = new Trend("validation_duration", true);
const limited = new Counter("rate_limited");
const failed = new Counter("failed_answers");

export const options = {
  scenarios: {
    passengers: { executor: "constant-vus", vus: USERS, duration: DURATION, gracefulStop: "30s" },
  },
  summaryTrendStats: ["count", "avg", "med", "p(90)", "p(95)", "max"],
  thresholds: {
    consultation_duration: ["p(95)<2000"],
    validation_duration: ["p(95)<1000"],
    rate_limited: ["count==0"],
    failed_answers: ["count==0"],
  },
};

// k6's JavaScript has no time zones: Portugal is UTC, one hour ahead from the last Sunday of March to the last Sunday
// of October (from 01:00 UTC on both).
function lastSunday(year, month) {
  const last = new Date(Date.UTC(year, month + 1, 0, 1));
  return new Date(last.getTime() - last.getUTCDay() * 86400000);
}
function lisbon() {
  const now = new Date();
  const year = now.getUTCFullYear();
  const summer = now >= lastSunday(year, 2) && now < lastSunday(year, 9);
  return new Date(now.getTime() + (summer ? 3600000 : 0));
}
const today = () => lisbon().toISOString().slice(0, 10);
const nowHHmm = () => lisbon().toISOString().slice(11, 16);
const dayType = () => ["SUNDAY_OR_HOLIDAY", "WEEKDAY", "WEEKDAY", "WEEKDAY", "WEEKDAY", "WEEKDAY", "SATURDAY"][lisbon().getUTCDay()];
const uuid = () =>
  "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
const pick = (list) => list[Math.floor(Math.random() * list.length)];

function record(response, trend, name) {
  if (response.status === 429) {
    limited.add(1, { name });
    return false;
  }
  const ok = response.status >= 200 && response.status < 400;
  if (!ok) {
    failed.add(1, { name, status: String(response.status) });
    console.warn(`${name}: ${response.status} ${String(response.body).slice(0, 160)}`);
  }
  trend.add(response.timings.duration, { name });
  check(response, { [`${name} answered`]: () => ok });
  return ok;
}

/** Once: sign in as the test passenger and buy one 24-hour pass for every user to validate. */
export function setup() {
  if (!__ENV.PASSENGER_EMAIL || !__ENV.PASSENGER_PASSWORD) throw new Error("PASSENGER_EMAIL and PASSENGER_PASSWORD are required");
  const signIn = http.post(
    `${BASE}/api/session`,
    JSON.stringify({ email: __ENV.PASSENGER_EMAIL, password: __ENV.PASSENGER_PASSWORD }),
    { headers: { "Content-Type": "application/json" } },
  );
  const token = signIn.cookies.metro_session?.[0]?.value;
  if (signIn.status !== 200 || !token) throw new Error(`sign-in failed: ${signIn.status}`);
  const auth = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

  const types = http.get(`${BASE}/api/ticketing/api/v1/ticket-types`).json();
  const pass = types.find((type) => type.code === "PASS_24H");
  if (!pass) throw new Error("no 24-hour pass on sale");
  const bought = http.post(
    `${BASE}/api/ticketing/api/v1/tickets`,
    JSON.stringify({ purchaseRequestId: uuid(), ticketType: "PASS_24H", priceCents: pass.priceCents }),
    { headers: auth },
  );
  if (bought.status !== 201 && bought.status !== 200) throw new Error(`purchase failed: ${bought.status}`);

  const network = http.get(`${BASE}/api/network`).json();
  const stops = [...new Set(network.lines.flatMap((line) => line.stops.map((stop) => stop.stopId)))];
  sleep(5); // what setup used of the rate limit comes back before the users start
  return { token, ticketId: bought.json().id, stops };
}

export default function (data) {
  const stop = pick(data.stops);
  const roll = Math.random();
  if (roll < 0.25) {
    // A passenger at a stop validates on the next trip leaving it.
    const answer = http.get(`${BASE}/api/departures?stopId=${stop}`, { tags: { name: "departures" } });
    record(answer, consultation, "departures");
    const next = answer.status === 200 ? answer.json().departures?.[0] : undefined;
    if (next) {
      sleep(PACE / 2);
      const decision = http.post(
        `${BASE}/api/ticketing/api/v1/validations`,
        JSON.stringify({
          validationRequestId: uuid(),
          ticketId: data.ticketId,
          lineId: next.lineId,
          directionId: next.directionId,
          tripId: next.tripId,
          stopId: stop,
        }),
        { headers: { Authorization: `Bearer ${data.token}`, "Content-Type": "application/json" }, tags: { name: "validation" } },
      );
      record(decision, validation, "validation");
      sleep(PACE / 2);
      return;
    }
  } else if (roll < 0.4) {
    record(http.get(`${BASE}/`, { tags: { name: "home page" } }), consultation, "home page");
  } else if (roll < 0.55) {
    record(http.get(`${BASE}/api/network`, { tags: { name: "network" } }), consultation, "network");
  } else if (roll < 0.7) {
    const to = pick(data.stops.filter((other) => other !== stop));
    const url = `${BASE}/api/journeys?from=${stop}&to=${to}&day=${dayType()}&after=${nowHHmm()}`;
    record(http.get(url, { tags: { name: "journeys" } }), consultation, "journeys");
  } else if (roll < 0.8) {
    record(http.get(`${BASE}/timetables?from=${stop}`, { tags: { name: "timetables page" } }), consultation, "timetables page");
  } else if (roll < 0.9) {
    record(http.get(`${BASE}/tickets`, { tags: { name: "tickets page" } }), consultation, "tickets page");
  } else {
    record(http.get(`${BASE}/api/ticketing/api/v1/ticket-types`, { tags: { name: "ticket types" } }), consultation, "ticket types");
  }
  sleep(PACE * (0.7 + Math.random() * 0.6));
}

export function handleSummary(data) {
  const metric = (name, stat) => data.metrics[name]?.values?.[stat];
  const ms = (value) => (value === undefined ? "n/a" : `${Math.round(value)} ms`);
  const lines = [
    `RNF-09 run against ${BASE} on ${today()}: ${USERS} users for ${DURATION}`,
    `consultations: ${metric("consultation_duration", "count") ?? 0}, p95 ${ms(metric("consultation_duration", "p(95)"))} (target < 2000 ms)`,
    `validations:   ${metric("validation_duration", "count") ?? 0}, p95 ${ms(metric("validation_duration", "p(95)"))} (target < 1000 ms)`,
    `rate limited (429): ${metric("rate_limited", "count") ?? 0}; failed answers: ${metric("failed_answers", "count") ?? 0}`,
    `thresholds: ${Object.entries(data.metrics).filter(([, m]) => m.thresholds).map(([n, m]) => `${n} ${Object.values(m.thresholds).every((t) => t.ok) ? "pass" : "FAIL"}`).join(", ")}`,
  ];
  return { stdout: `${lines.join("\n")}\n`, "rnf-09-summary.json": JSON.stringify(data, null, 2) };
}
