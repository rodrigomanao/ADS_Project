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
        assertThat(repository.findAllLines()).containsExactly(
                new NetworkLine("line-1", "República – Serpins"),
                new NetworkLine("line-2", "Coimbra-B – Serpins"),
                new NetworkLine("line-3", "Coimbra-B – República"));

        assertThat(repository.findByLineId("line-1"))
                .hasSize(31)
                .extracting(StopOnLine::stopName)
                .startsWith("República", "Mercado", "Câmara", "Loja de Cidadão", "Portagem")
                .endsWith("Casal de Santo António", "Serpins");
        assertThat(repository.findByLineId("line-2"))
                .hasSize(32)
                .extracting(StopOnLine::stopName)
                .startsWith("Coimbra-B", "Casa do Sal", "Açude", "Arnado", "Aeminium", "Portagem")
                .endsWith("Serpins");
        // line-3 (U3) does not stop at Aeminium: official timetables, corrected by V6.
        assertThat(repository.findByLineId("line-3"))
                .extracting(StopOnLine::stopName)
                .containsExactly("Coimbra-B", "Casa do Sal", "Açude", "Arnado",
                        "Loja de Cidadão", "Câmara", "Mercado", "República");
        assertThat(repository.findByLineId("line-3"))
                .extracting(StopOnLine::position)
                .containsExactly(1, 2, 3, 4, 5, 6, 7, 8);
    }

    @Test
    void checksLineExistenceIndependentlyOfWhetherItHasStops() {
        jdbc.sql("INSERT INTO network_line (id, designation) VALUES ('line-empty', 'Empty line')").update();

        assertThat(repository.existsLine("line-empty")).isTrue();
        assertThat(repository.findByLineId("line-empty")).isEmpty();
        assertThat(repository.existsLine("line-missing")).isFalse();
    }
}
