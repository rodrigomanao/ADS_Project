# Quickstart: Occupancy

Scenarios to verify feature 008 on the local stack (`make up`) or the development VM. Results go to
`validation.md`. Until feature 007 publishes `TicketValidated`, events are published by hand (R-07).

## Publish a validation by hand

From the RabbitMQ container, with `rabbitmqadmin` 2.x (shipped in `rabbitmq:4.1-management-alpine`; long option
names, because `-p` means the password before the command and the properties after it):

```bash
docker compose -p metro-local -f infra/dev/compose.yaml -f infra/local/compose.override.yaml exec \
  -e RABBITMQADMIN_PASSWORD="$(cat .local/rabbitmq-password)" rabbitmq \
  rabbitmqadmin --username metro --non-interactive publish message \
  --exchange metro.events --routing-key ticket.validated.v1 \
  --properties '{"content_type":"application/json","delivery_mode":2}' \
  --payload '{"eventId":"<uuid>","eventType":"TicketValidated","version":1,"occurredAt":"<now>","producer":"ticketing","data":{"validationId":"<uuid>","validationRequestId":"<uuid>","ticketId":"<uuid>","ticketType":"SINGLE","tripId":"<a trip of today>","serviceDate":"<today>","lineId":"line-1","directionId":"outbound","stopId":"stop-portagem","validatedAt":"<now>"}}'
```

The exchange exists once `ticketing` has started (it declares it). Take a trip identifier from the planner or from `core`'s timetable API for today's service day.

## Scenarios

1. **Counting (US1, FR-002, SC-001)**: publish one validation; within 5 seconds the staff page shows 1 of 80
   for that trip, `Low`.
2. **Duplicates (FR-003, SC-002)**: publish the same message 10 times; the count stays at the value before plus
   one, and the queue of a test consumer bound to `occupancy.changed.v1` received one event.
3. **Levels at the boundaries (FR-004, SC-003)**: bring a trip to 39, 40, 68 and 69 boardings; the staff page
   and the passenger label show Low, Medium, Medium, High.
4. **Above capacity (FR-005)**: 81 boardings show 81 of 80 (101%) to staff and High to passengers.
5. **Unknown trip (FR-013)**: publish a validation for a trip that does not exist; it is not counted, the log
   names its `validationId`, and the next valid message is counted.
6. **Staff only (FR-010)**: the staff page and `GET /api/ticketing/api/v1/occupancy/trips` refuse a passenger
   and an anonymous visitor.
7. **Passengers (US3, FR-011, SC-005)**: the stop card and the planner show the level of the trip, and no
   response to the browser contains `boardings`.
8. **`ticketing` down (FR-012, SC-004)**: stop `ticketing`; the map, the stop card and the planner work without
   levels; publish validations; start `ticketing`; they are counted.
