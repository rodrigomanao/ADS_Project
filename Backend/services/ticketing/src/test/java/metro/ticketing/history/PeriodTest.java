package metro.ticketing.history;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import metro.ticketing.security.ApiException;
import org.junit.jupiter.api.Test;

/** 011 T002: the period and cursor of the history (FR-003, research H-04). */
class PeriodTest {

    private static final LocalDate DAY = LocalDate.of(2030, 1, 1);

    @Test
    void acceptsOneToThirtyOneServiceDays() {
        assertThat(Period.of(DAY, DAY).to()).isEqualTo(DAY);
        assertThat(Period.of(DAY, DAY.plusDays(30)).to()).isEqualTo(DAY.plusDays(30));
    }

    @Test
    void refusesMissingReversedOrLongerPeriods() {
        assertThatThrownBy(() -> Period.of(null, DAY)).isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> Period.of(DAY, null)).isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> Period.of(DAY, DAY.minusDays(1))).isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> Period.of(DAY, DAY.plusDays(31))).isInstanceOf(ApiException.class);
    }

    @Test
    void aCursorReadsBackAndABadOneIsRefused() {
        Cursor cursor = new Cursor(Instant.parse("2030-01-01T10:00:00.123456Z"), UUID.randomUUID());
        assertThat(Cursor.decode(cursor.encode())).isEqualTo(cursor);
        assertThat(Cursor.decode(null)).isNull();
        assertThat(Cursor.decode(" ")).isNull();
        assertThatThrownBy(() -> Cursor.decode("not-a-cursor")).isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> Cursor.decode("x".repeat(201))).isInstanceOf(ApiException.class);
    }
}
