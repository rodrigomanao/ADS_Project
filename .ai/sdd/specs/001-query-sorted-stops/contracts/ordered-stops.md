# Contract — Consult a Line's Ordered Stops

**Version:** 1  
**Producer:** `core`  
**Consumer:** passenger web application  
**Requirements:** RF-02; FR-001, FR-002; feature 005 FR-006  
**Access:** public; no bearer token required

## Available lines

The passenger web application uses this supporting `RF-01` operation to populate the line-selection list:

```http
GET /api/v1/lines
```

Return `200 OK` with an array of lines, each containing `lineId` and `designation`. An empty array means no
lines are currently available. The response order has no functional meaning. The initial fictitious records
are installed by the `core` seed migration.

## Request

```http
GET /api/v1/lines/{lineId}/stops
```

`lineId` is the stable identifier of the line. The operation has no request body or query parameters and does not change data. The passenger reaches it through the line's **View stops** action.

## Successful response

For an existing line, respond with `200 OK`:

```json
{
  "lineId": "line-42",
  "stops": [
    { "stopId": "stop-a", "name": "Stop A" },
    { "stopId": "stop-b", "name": "Stop B" },
    { "stopId": "stop-c", "name": "Stop C" }
  ]
}
```

The `stops` array is ordered by the configured position for that line, ascending. The array order is authoritative; the web application must not sort it. If the line exists but has no configured stops, return `200 OK` with `"stops": []`. This is distinct from an unknown line; this contract does not establish a separate data-quality rule for publishing such a line.

## Error responses

Errors use the shared `ApiError` shape: `code`, `message`, and `correlationId`. `X-Correlation-Id` is propagated when supplied; otherwise the service generates one.

| Status | Code | Meaning |
|---|---|---|
| `404 Not Found` | `LINE_NOT_FOUND` | No line exists with the requested `lineId`. |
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

The service must determine line existence independently of whether the stop query returns rows. A specific not-found condition maps to `LINE_NOT_FOUND` (using the shared structured-error handling); do not catch a generic exception or infer that the line is missing from an empty stop list. A transient dependency failure may map to `SERVICE_UNAVAILABLE`; unexpected exceptions remain `INTERNAL_ERROR`.

If `core` cannot be reached and returns no HTTP response, or a gateway returns `502`/`503`, the web application shows an unavailable/error state. It must not treat a transport failure or any non-2xx response as a successful empty sequence.
