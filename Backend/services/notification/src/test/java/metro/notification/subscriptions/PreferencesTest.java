package metro.notification.subscriptions;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import metro.notification.ContainersSupport;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/** 009 T012: which changes a passenger wants to hear about, against PostgreSQL (FR-007). */
@SpringBootTest
class PreferencesTest {

    @DynamicPropertySource
    static void containers(DynamicPropertyRegistry registry) {
        ContainersSupport.register(registry);
    }

    @Autowired
    private PreferenceRepository preferences;

    @Autowired
    private JdbcClient jdbc;

    private final UUID account = UUID.randomUUID();
    private final UUID other = UUID.randomUUID();

    @Test
    void allStartOnWithoutRows() {
        assertThat(preferences.of(account)).containsExactly(
                new Preference(ChangeType.DELAY, true), new Preference(ChangeType.CANCELLATION, true),
                new Preference(ChangeType.DIVERSION, true), new Preference(ChangeType.STOP, true),
                new Preference(ChangeType.SCHEDULE, true));
        assertThat(rows(account)).isZero();
    }

    @ParameterizedTest
    @EnumSource(ChangeType.class)
    void changesRepeatsAndChangesBack(ChangeType type) {
        preferences.set(account, type, false);
        preferences.set(account, type, false);
        assertThat(preferences.of(account)).hasSize(5)
                .allSatisfy(one -> assertThat(one.enabled()).isEqualTo(one.changeType() != type));

        preferences.set(account, type, true);
        assertThat(preferences.of(account)).allMatch(Preference::enabled);
        assertThat(rows(account)).isEqualTo(1);
    }

    @RepeatedTest(10)
    void tenAtOnceOfAllTypesLeaveOneRowEach() throws Exception {
        CyclicBarrier start = new CyclicBarrier(50);
        List<Future<?>> results = new ArrayList<>();
        try (ExecutorService threads = Executors.newFixedThreadPool(50)) {
            for (int i = 0; i < 50; i++) {
                int number = i;
                results.add(threads.submit(() -> {
                    start.await();
                    preferences.set(account, ChangeType.values()[number % 5], number % 10 < 5);
                    return null;
                }));
            }
        }
        for (Future<?> result : results) {
            result.get();
        }
        assertThat(rows(account)).isEqualTo(5);
        Arrays.stream(ChangeType.values()).forEach(type -> preferences.set(account, type, false));
        assertThat(preferences.of(account)).noneMatch(Preference::enabled);
    }

    @Test
    void twoPassengersAreIndependent() {
        preferences.set(account, ChangeType.DELAY, false);

        assertThat(preferences.of(other)).allMatch(Preference::enabled);
        assertThat(rows(other)).isZero();
    }

    private int rows(UUID passenger) {
        return jdbc.sql("SELECT count(*) FROM preference WHERE account_id = :account").param("account", passenger)
                .query(Integer.class).single();
    }
}
