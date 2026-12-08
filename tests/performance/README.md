# Performance test (RNF-09, TD-05)

`rnf-09.k6.js` checks RNF-09: under normal load of **10 concurrent users for 15 minutes**, at least 95% of
consultations answer in under **2 s** and at least 95% of ticket validations in under **1 s**. It belongs to feature
012 (integration and resilience tests). The tool, [k6](https://k6.io), runs in Docker: nothing is installed and the
project gains no dependency. The choice of k6 is a proposal (2026-12-07) for the team to confirm in
`.ai/steering/tech-stack.md`.

## What a virtual user does

Each of the 10 users acts as a passenger, in a loop, with a pause of about 12 s (8 to 16 s) between actions:

| Share | Action | Request (through the gateway) | Counted as |
| --- | --- | --- | --- |
| 25% | the next departures of a stop, then **validates** its ticket on the first one | `GET /api/departures?stopId=…`, `POST /api/ticketing/api/v1/validations` | consultation, validation |
| 15% | the home page | `GET /` | consultation |
| 15% | the network | `GET /api/network` | consultation |
| 15% | a journey between two stops, from now | `GET /api/journeys?from=…&to=…&day=…&after=HH:mm` | consultation |
| 10% | the timetables page | `GET /timetables?from=…` | consultation |
| 10% | the tickets page | `GET /tickets` | consultation |
| 10% | the ticket types | `GET /api/ticketing/api/v1/ticket-types` | consultation |

Before the users start, the test signs in once as a test passenger and buys one 24-hour pass that every user
validates. A validation answers 201 or 200 whether it is accepted or refused (a pass already used on that trip is
refused): both are decisions, and their time is what RNF-09 measures. The web's own validator calls `ticketing` from
the server; the test calls the same endpoint through the gateway, without that extra hop.

**The gateway's rate limit.** The gateway allows each client address 60 requests a minute (RNF-11, PR #105). All
users of one run come from one address, so the pause keeps the whole run at about 50 requests a minute. A 429 is
counted apart (`rate_limited`) and fails the run, as it is the gateway refusing, not a slow answer. Ten real
passengers come from ten addresses and are not limited together.

## Run it

You need Docker and, for the VMs, the DEI VPN. Use a passenger account made for the test (an `@example.test` address);
never put its password in the repository.

```sh
cd tests/performance
export PASSENGER_EMAIL='load-test-…@example.test' PASSENGER_PASSWORD='…'
docker run --rm -i -e BASE_URL=https://10.17.0.203 -e K6_INSECURE_SKIP_TLS_VERIFY=true -e PASSENGER_EMAIL -e PASSENGER_PASSWORD \
  grafana/k6:0.57.0 run - < rnf-09.k6.js
```

`BASE_URL` defaults to the local stack (`http://localhost:8000`). `USERS`, `DURATION` and `PACE` (seconds between
actions) change the load, for a short trial: `-e USERS=2 -e DURATION=60s -e PACE=6`. The run ends with a summary and
exits with a non-zero status when a threshold fails:

- `consultation_duration` p(95) < 2000 ms
- `validation_duration` p(95) < 1000 ms
- `rate_limited` = 0 and `failed_answers` = 0

## Results

| Date | Target | Commit deployed | Users, duration | Consultations, p95 | Validations, p95 | 429 / failed | Result |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-08 | development VM, `http://10.17.0.203`, from a laptop on the DEI VPN | `a5ef7ce` (merge of #106) | 10, 15 min (912 s) | 748, **p95 136 ms** (median 56, max 414) | 178, **p95 108 ms** (median 34, max 137) | 0 / 0 | **pass** |
| 2026-12-08, 22:05 UTC | development VM, `https://10.17.0.203` (HTTPS, rate limits active, monitoring running), from a laptop on the DEI VPN | `cfeaf2c` (merge of #113) | 10, 15 min (918 s) | 755, **p95 157 ms** (median 71, max 861) | 164, **p95 125 ms** (median 43, max 643) | 0 / 0 | **pass** |

Notes on the second run of 2026-12-08:

- **Conditions:** it ran on the system as it is delivered, with HTTPS since #107, the gateway's limits active (checked
  after #107), and monitoring and backups running (013).
- **TLS:** the VM's certificate is self-signed, so k6 ran with `-e K6_INSECURE_SKIP_TLS_VERIFY=true`. The test file was
  not changed.
- **Result:** still no 429 and no failed answer, so the pace stays under the limits. The p95s are about 20 ms higher
  than in the first run (TLS and the monitoring stack on the same VM), still far under the targets.

Notes on the first run of 2026-12-08:

- A first run on 2026-12-07 is not counted: the laptop lost the VPN after 9 minutes (every request then refused at
  the network) and the run never ended; it was stopped and run again with `caffeinate` keeping the laptop awake.
- The gateway's rate limits were **not active** on the development VM during this run (see `Documentation/Pipeline.md`
  §11, "Gateway configuration"), so the pace, not the gateway, kept the load at about 1 request a second
  (930 requests in 912 s). With the limits active the pace stays under them.
- The validations used one 24-hour pass of a test passenger (`load-test-…@example.test`, made on the development VM
  for this run). Whether each was accepted or refused (a pass already used on a trip is refused) was not counted;
  both are decisions, and their time is what is measured.
