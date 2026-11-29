package metro.core.orderedstops;

import static org.assertj.core.api.Assertions.assertThat;

import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

class JdbcNetworkRepositoryTest {

    private JdbcClient jdbc;
    private JdbcNetworkRepository repository;

    @BeforeEach
    void migrateFreshDatabase() {
        String url = "jdbc:h2:mem:network_" + System.nanoTime() + ";MODE=PostgreSQL;DB_CLOSE_DELAY=-1";
        DataSource dataSource = new DriverManagerDataSource(url, "sa", "");
        Flyway.configure()
                .dataSource(dataSource)
                .locations("classpath:db/migration")
                .load()
                .migrate();
        jdbc = JdbcClient.create(dataSource);
        repository = new JdbcNetworkRepository(jdbc);
    }

    @Test
    void readsSeededLinesAndTheirConfiguredStopPositions() {
        assertThat(repository.findAllLines())
                .containsExactly(new NetworkLine("line-1", "Line 1"), new NetworkLine("line-2", "Line 2"));

        assertThat(repository.findByLineId("line-1"))
                .extracting(StopOnLine::stopName)
                .containsExactly("Central Station", "Museum", "University");
        assertThat(repository.findByLineId("line-2"))
                .extracting(StopOnLine::stopName)
                .containsExactly("Central Station", "Harbour");
    }

    @Test
    void checksLineExistenceIndependentlyOfWhetherItHasStops() {
        jdbc.sql("INSERT INTO network_line (id, designation) VALUES ('line-empty', 'Empty line')").update();

        assertThat(repository.existsLine("line-empty")).isTrue();
        assertThat(repository.findByLineId("line-empty")).isEmpty();
        assertThat(repository.existsLine("line-missing")).isFalse();
    }
}
