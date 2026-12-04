package metro.ticketing.validation;

/** Why an attempt was refused, in the order the checks are made (007 FR-002, data-model.md). */
public enum Reason {
    TICKET_NOT_FOUND,
    TRIP_CHECK_UNAVAILABLE,
    TRIP_NOT_SCHEDULED,
    STOP_NOT_ON_TRIP,
    TICKET_USED,
    TICKET_EXPIRED,
    ALREADY_VALIDATED_ON_TRIP
}
