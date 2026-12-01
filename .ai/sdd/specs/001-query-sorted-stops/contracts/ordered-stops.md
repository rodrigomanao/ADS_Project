# Contract — Consult Direction-Specific Ordered Stops

**Version:** 2
**Producer:** `core`  
**Consumer:** passenger web application  
**Requirements:** RF-01, RF-02; FR-001, FR-002; feature 005 FR-006; feature 003 RF-04
**Access:** public; no bearer token required

**Status:** Target contract for the direction support approved on 2026-11-30. The current implementation supports only one sequence per line; feature 003 must plan the compatible schema and API extension.

## Available lines and directions

The passenger web application uses this supporting `RF-01` operation to populate the line-selection list:

```http
GET /api/v2/lines
```

Return `200 OK` with an array of lines, each containing `lineId`, `designation`, and its available directions.
Each direction contains a stable `directionId` and passenger-readable origin and destination labels. An empty
array means no lines are currently available. The response order has no functional meaning.

## Request

```http
GET /api/v2/lines/{lineId}/stops?directionId={directionId}
```

`lineId` and `directionId` are stable identifiers. `directionId` is required and identifies one of the
requested line's published directions. The operation has no request body and does not change data. The
passenger reaches it through the line's **View stops** action after selecting a direction.

## Successful response

For an existing line, respond with `200 OK`:

```json
{
  "lineId": "line-42",
  "directionId": "direction-42-outbound",
  "stops": [
    { "stopId": "stop-a", "name": "Stop A" },
    { "stopId": "stop-b", "name": "Stop B" },
    { "stopId": "stop-c", "name": "Stop C" }
  ]
}
```

The `stops` array is ordered by the configured position for that line and direction, ascending. The array
order is authoritative; the web application must not sort it. If the line and direction exist but have no
configured stops, return `200 OK` with `"stops": []`. This is distinct from an unknown line or direction.

## Error responses

Errors use the shared `ApiError` shape: `code`, `message`, and `correlationId`. `X-Correlation-Id` is propagated when supplied; otherwise the service generates one.

| Status | Code | Meaning |
|---|---|---|
| `404 Not Found` | `LINE_NOT_FOUND` | No line exists with the requested `lineId`. |
| `404 Not Found` | `DIRECTION_NOT_FOUND` | The line exists, but the requested `directionId` does not belong to it. |
| `503 Service Unavailable` | `SERVICE_UNAVAILABLE` | `core` is reachable but temporarily unable to serve this read. |
| `500 Internal Server Error` | `INTERNAL_ERROR` | An unexpected error occurred; it must not be reported as a missing line. |

Example `404`:

```json
{
  "code": "LINE_NOT_FOUND",
  "message": "The requested line does not exist.",
  "correlationId": "c0a8..."
}
```

The service must determine line and direction existence independently of whether the stop query returns rows.
Specific not-found conditions map to their corresponding codes (using the shared structured-error handling);
do not infer that a line or direction is missing from an empty stop list. A transient dependency failure may
map to `SERVICE_UNAVAILABLE`; unexpected exceptions remain `INTERNAL_ERROR`.

If `core` cannot be reached and returns no HTTP response, or a gateway returns `502`/`503`, the web
application shows an unavailable/error state. It must not treat a transport failure or any non-2xx response
as a successful empty sequence. This version replaces the line-only v1 contract because direction is now a
required part of the ordered-stop request.
