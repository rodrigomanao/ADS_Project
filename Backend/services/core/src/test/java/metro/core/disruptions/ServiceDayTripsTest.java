package metro.core.disruptions;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import metro.core.PooledDatabase;
import metro.core.disruptions.ServiceDayTrips.Call;
import metro.core.disruptions.ServiceDayTrips.Trip;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 004 T008: which trips run on a date, on PostgreSQL with the official timetables (FR-003, FR-006). */
class ServiceDayTripsTest {

    private static final LocalDate WEEKDAY = LocalDate.parse("2026-12-03");
    private static final String WEEKDAY_TRIP = "mm-2026-11-28-s2-DU-1-647";
    private static final String LATE_TRIP = "mm-2026-11-28-s2-DU-0-585";
    private static final String SATURDAY_TRIP = "mm-2026-11-28-s1-Sab-0-370";

    private static ServiceDayTrips trips;

    @BeforeAll
    static void migrate() {
        JdbcClient jdbc = JdbcClient.create(PooledDatabase.migrated());
        trips = new ServiceDayTrips(jdbc);
        // A later version of one timetable, and a temporary one on top of it.
        addVersion(jdbc, "later", LocalDate.parse("2030-01-07"), null);
        addVersion(jdbc, "temporary", LocalDate.parse("2030-02-04"), LocalDate.parse("2030-02-08"));
    }

    @ParameterizedTest
    @CsvSource({"2026-12-03, 459", "2026-12-05, 302", "2026-12-06, 264", "2026-12-08, 264"})
    void categoryOfTheDateDecidesTheTrips(LocalDate date, int expected) {
        assertThat(trips.on(date)).hasSize(expected);
    }

    @Test
    void everyLineAndDirectionHasItsTrips() {
        Map<String, Long> counts = trips.on(WEEKDAY).stream().collect(
                Collectors.groupingBy(trip -> trip.lineId() + " " + trip.directionId(), Collectors.counting()));

        assertThat(counts).containsOnly(
                Map.entry("line-1 outbound", 71L), Map.entry("line-1 return", 77L),
                Map.entry("line-2 outbound", 84L), Map.entry("line-2 return", 78L),
                Map.entry("line-3 outbound", 72L), Map.entry("line-3 return", 77L));
    }

    @Test
    void tripOfAnotherCategoryOrBeforeTheFirstVersionDoesNotRun() {
        assertThat(ids(WEEKDAY)).contains(WEEKDAY_TRIP).doesNotContain(SATURDAY_TRIP);
        assertThat(ids(LocalDate.parse("2026-12-05"))).contains(SATURDAY_TRIP).doesNotContain(WEEKDAY_TRIP);
        assertThat(trips.on(LocalDate.parse("2026-11-27"))).isEmpty();
    }

    @Test
    void versionInForceReplacesTheEarlierOneOfItsLineAndDirectionOnly() {
        assertThat(ids(LocalDate.parse("2030-01-04"))).contains(LATE_TRIP).doesNotContain("later-trip");
        assertThat(ids(LocalDate.parse("2030-01-07"))).contains("later-trip", WEEKDAY_TRIP)
                .doesNotContain(LATE_TRIP, "temporary-trip");
        assertThat(ids(LocalDate.parse("2030-02-08"))).contains("temporary-trip")
                .doesNotContain("later-trip", LATE_TRIP);
        assertThat(ids(LocalDate.parse("2030-02-11"))).contains("later-trip")
                .doesNotContain("temporary-trip", LATE_TRIP);
    }

    @Test
    void callsAreInOrderWithTheirInstantsAfterMidnightToo() {
        Trip trip = trip(WEEKDAY, LATE_TRIP);

        assertThat(trip.lineId()).isEqualTo("line-1");
        assertThat(trip.directionId()).isEqualTo("outbound");
        assertThat(trip.calls()).hasSize(31);
        assertThat(trip.calls().getFirst())
                .isEqualTo(new Call("stop-republica", Instant.parse("2026-12-03T23:50:00Z")));
        assertThat(trip.calls().get(8))
                .isEqualTo(new Call("stop-norton-de-matos", Instant.parse("2026-12-04T00:00:56Z")));
        assertThat(trip.calls().getLast())
                .isEqualTo(new Call("stop-serpins", Instant.parse("2026-12-04T00:54:32Z")));
    }

    @Test
    void summerTimeIsTakenIntoAccount() {
        assertThat(trip(LocalDate.parse("2027-07-01"), LATE_TRIP).calls().getLast().scheduled())
                .isEqualTo("2027-07-01T23:54:32Z");
    }

    @ParameterizedTest
    @CsvSource({
        "2026-12-03, " + WEEKDAY_TRIP + ", true",
        "2026-12-05, " + WEEKDAY_TRIP + ", false",
        "2026-12-03, trip-9, false",
        "2030-01-07, " + LATE_TRIP + ", false",
        "2030-01-07, later-trip, true"
    })
    void oneTripIsFoundOnlyOnTheDatesItRuns(LocalDate date, String tripId, boolean runs) {
        assertThat(trips.find(date, tripId).isPresent()).isEqualTo(runs);
        trips.find(date, tripId).ifPresent(found -> assertThat(found).isEqualTo(trip(date, tripId)));
    }

    private static Trip trip(LocalDate date, String tripId) {
        return trips.on(date).stream().filter(trip -> trip.tripId().equals(tripId)).findFirst().orElseThrow();
    }

    private static List<String> ids(LocalDate date) {
        return trips.on(date).stream().map(Trip::tripId).toList();
    }

    private static void addVersion(JdbcClient jdbc, String name, LocalDate from, LocalDate to) {
        jdbc.sql("""
                INSERT INTO timetable_version (timetable_version_id, line_id, direction_id, service_day_type,
                    source_url, source_document_name, source_document_created_at, retrieved_at, effective_from,
                    effective_to)
                VALUES (:name, 'line-1', 'outbound', 'WEEKDAY', 'https://example.test', 'Test', now(), now(),
                    :from, CAST(:to AS DATE))
                """).param("name", name).param("from", from).param("to", to).update();
        jdbc.sql("""
                INSERT INTO scheduled_trip (trip_id, timetable_version_id, line_id, direction_id, sequence)
                VALUES (:trip, :name, 'line-1', 'outbound', 1)
                """).param("trip", name + "-trip").param("name", name).update();
        jdbc.sql("""
                INSERT INTO scheduled_stop_time (trip_id, line_id, direction_id, position, stop_id, local_time,
                    day_offset)
                VALUES (:trip, 'line-1', 'outbound', 1, 'stop-republica', '08:00', 0)
                """).param("trip", name + "-trip").update();
    }
}
