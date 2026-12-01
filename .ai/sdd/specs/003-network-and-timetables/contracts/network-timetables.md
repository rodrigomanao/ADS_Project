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

## Errors

Use the shared `ApiError` response shape (`code`, `message`, `correlationId`).

| Status | Code | Meaning |
|---|---|---|
| `400 Bad Request` | `INVALID_SERVICE_DAY_TYPE` | The requested day type is not supported. |
| `401 Unauthorized` | `UNAUTHENTICATED` | A staff write has no valid staff identity. |
| `403 Forbidden` | `FORBIDDEN` | The caller is authenticated but is not staff. |
| `404 Not Found` | `LINE_NOT_FOUND` | The requested line does not exist. |
| `404 Not Found` | `DIRECTION_NOT_FOUND` | The direction does not belong to the requested line. |
| `503 Service Unavailable` | `SERVICE_UNAVAILABLE` | `core` cannot serve the request temporarily. |

Unknown lines and directions must not be reported as a successful empty timetable. Transport failures and non-2xx responses must be shown as errors or unavailability, never as an empty result.
