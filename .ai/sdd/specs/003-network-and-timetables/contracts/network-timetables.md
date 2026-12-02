# Contract — Network and Timetables

**Version:** 1
**Producer:** `core`
**Consumer:** passenger web application and staff web application
**Requirements:** RF-01, RF-03, RF-04, RF-18 (network and timetable scope), Q-05, Q-06
**Access:** passenger reads are public; staff writes require the staff profile

The direction-aware line and stops operations are defined in [feature 001's v2 contract](../../001-query-sorted-stops/contracts/ordered-stops.md). These timetable operations use the same `lineId` and `directionId`.

## Passenger timetable consultation

```http
GET /api/v2/lines/{lineId}/timetables?directionId={directionId}&serviceDayType={type}
```

`serviceDayType` is one of `WEEKDAY`, `SATURDAY`, or `SUNDAY_OR_HOLIDAY`. The result is public and does not change data.

Successful response:

```json
{
  "lineId": "line-42",
  "directionId": "direction-42-outbound",
  "serviceDayType": "WEEKDAY",
  "source": {
    "documentName": "Metro Mondego suburban timetable",
    "url": "https://files.metromondego.pt/metro-mondego/1794840984_hkfcW5SYrxSdYMnBtTId"
  },
  "trips": [
    {
      "tripId": "trip-001",
      "stops": [
        { "stopId": "stop-a", "name": "Stop A", "scheduledTime": "06:00", "dayOffset": 0 },
        { "stopId": "stop-b", "name": "Stop B", "scheduledTime": "06:20", "dayOffset": 0 }
      ]
    }
  ]
}
```

The returned trip and stop order is authoritative. `scheduledTime` is local network time; `dayOffset` identifies the calendar day relative to the selected service day. A valid line, direction, and service-day category with no published service returns `200 OK` with `"trips": []`.
The selected version is the one effective on the current service date in the Europe/Lisbon network context. When no timetable version is effective for that date and category, the response has an empty `trips` array and omits `source`; when a source-backed version exists but publishes no trips, its `source` is returned with an empty array.

## Staff maintenance

Staff operations require a valid staff token. The planned operations are:

```http
PUT /api/v2/staff/lines/{lineId}/directions/{directionId}/stops
PUT /api/v2/staff/lines/{lineId}/directions/{directionId}/timetables/{serviceDayType}
```

The stop-order operation replaces the direction's configured sequence. The timetable operation accepts source-backed trips, their stop times, the confirmed `effectiveFrom` service date, and source reference. It must preserve prior versions and apply changes according to Q-06. A same-day operational change is a disruption, not a timetable replacement.

Successful changes return the saved version identifier and effective date. A timetable change must publish `ScheduleChanged` according to the separately approved U4 event contract; this contract does not define that event's payload.

### Replace a direction's stop sequence

```http
PUT /api/v2/staff/lines/{lineId}/directions/{directionId}/stops
Content-Type: application/json

{ "stops": [{ "stopId": "stop-republica" }, { "name": "Paço do Conde" }, { "stopId": "stop-serpins" }] }
```

Each entry names an existing stop (`stopId`), a new stop to create (`name`, at most 100 characters), or an existing stop and its new name (both, which renames the stop on every line that uses it). A new stop gets the identifier `stop-` and its name in lower case without accents, plus a number if that identifier is taken.

`200 OK` returns the saved sequence in the public stops shape (`lineId`, `directionId`, `stops[]` with `stopId` and `name`). The change applies at once, and staff may change the sequence freely (decision of 2026-12-02):
- published times follow their stop to its new position;
- the times of a removed stop are deleted from every timetable version of the direction;
- a trip left without times is deleted.

### Add a timetable version

```http
PUT /api/v2/staff/lines/{lineId}/directions/{directionId}/timetables/{serviceDayType}
Content-Type: application/json

{
  "effectiveFrom": "2026-12-10",
  "source": {
    "documentName": "Metro Mondego Metrobus timetables, weekdays",
    "url": "https://planearviagem.metromondego.pt/data/trips-DU.json",
    "documentCreatedAt": "2026-11-28T08:03:59Z",
    "retrievedAt": "2026-12-01T02:50:00Z"
  },
  "trips": [
    { "stops": [
      { "stopId": "stop-republica", "scheduledTime": "23:50", "dayOffset": 0 },
      { "stopId": "stop-serpins", "scheduledTime": "00:20", "dayOffset": 1 }
    ] }
  ]
}
```

`201 Created` returns `{ "timetableVersionId", "lineId", "directionId", "serviceDayType", "effectiveFrom" }`.

`source` is optional (decision of 2026-12-02): staff define the times as they choose, and the staff page does not send one. When given, `documentName` is required and `url`, `documentCreatedAt` and `retrievedAt` are optional. The passenger read returns `source` only for a version that has one, and `source.url` may be `null`.

- `effectiveFrom` must be after the current service date in Europe/Lisbon (Q-06); today or earlier is `EFFECTIVE_DATE_NOT_FUTURE`.
- Earlier versions are kept unchanged. The new version applies from `effectiveFrom` until a later version starts.
- Only one version may start on a given date for a line, direction and service-day category; a second one is `TIMETABLE_VERSION_EXISTS`.
- Trips keep the order given. Each trip lists stops of the direction in travel order (it may skip stops), with times that never go backwards when `dayOffset` is counted; otherwise `INVALID_TIMETABLE`. An empty `trips` array publishes a version with no service.
- Missing or malformed fields are `VALIDATION_FAILED`.

## Errors

Use the shared `ApiError` response shape (`code`, `message`, `correlationId`).

| Status | Code | Meaning |
|---|---|---|
| `400 Bad Request` | `INVALID_SERVICE_DAY_TYPE` | The requested day type is not supported. |
| `400 Bad Request` | `VALIDATION_FAILED` | A staff request has missing or malformed fields. |
| `400 Bad Request` | `EFFECTIVE_DATE_NOT_FUTURE` | A timetable version must start on a later service day (Q-06). |
| `400 Bad Request` | `INVALID_TIMETABLE` | A trip names stops out of the direction's order, or its times go backwards. |
| `400 Bad Request` | `INVALID_STOP_SEQUENCE` | A stop sequence names a stop identifier that does not exist. |
| `409 Conflict` | `TIMETABLE_VERSION_EXISTS` | A version already starts on that date. |
| `401 Unauthorized` | `UNAUTHENTICATED` | A staff write has no valid staff identity. |
| `403 Forbidden` | `FORBIDDEN` | The caller is authenticated but is not staff. |
| `404 Not Found` | `LINE_NOT_FOUND` | The requested line does not exist. |
| `404 Not Found` | `DIRECTION_NOT_FOUND` | The direction does not belong to the requested line. |
| `503 Service Unavailable` | `SERVICE_UNAVAILABLE` | `core` cannot serve the request temporarily. |

Unknown lines and directions must not be reported as a successful empty timetable. Transport failures and non-2xx responses must be shown as errors or unavailability, never as an empty result.
