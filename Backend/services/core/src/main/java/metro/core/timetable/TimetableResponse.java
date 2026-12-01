package metro.core.timetable;

import java.time.format.DateTimeFormatter;
import java.util.List;

/** Public passenger response for one line, direction, and service-day category. */
public record TimetableResponse(
        String lineId, String directionId, ServiceDayType serviceDayType, TimetableSource source, List<Trip> trips) {

    private static final DateTimeFormatter TIME_FORMAT = DateTimeFormatter.ofPattern("HH:mm");

    public static TimetableResponse from(
            String lineId, String directionId, ServiceDayType serviceDayType, TimetableSnapshot snapshot) {
        if (snapshot == null) {
            return new TimetableResponse(lineId, directionId, serviceDayType, null, List.of());
        }
        List<Trip> trips = snapshot.trips().stream()
                .map(trip -> new Trip(
                        trip.tripId(),
                        trip.stops().stream()
                                .map(stop -> new StopTime(
                                        stop.stopId(),
                                        stop.stopName(),
                                        stop.localTime().format(TIME_FORMAT),
                                        stop.dayOffset()))
                                .toList()))
                .toList();
        return new TimetableResponse(lineId, directionId, serviceDayType, snapshot.source(), trips);
    }

    /** One scheduled journey. */
    public record Trip(String tripId, List<StopTime> stops) {
    }

    /** One published stop time, preserving its service-day offset. */
    public record StopTime(String stopId, String name, String scheduledTime, int dayOffset) {
    }
}
