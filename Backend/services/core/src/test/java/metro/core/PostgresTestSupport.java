package metro.core;

import java.util.UUID;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * One PostgreSQL 17 container shared by the database tests (same major version as infra/dev/compose.yaml).
 * Requires Docker. Each test database is a fresh PostgreSQL database inside the container.
 */
public final class PostgresTestSupport {

    public static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");

    static {
        POSTGRES.start();
    }

    private PostgresTestSupport() {
    }

    /**
     * JDBC URL of the container's default database using 127.0.0.1: on Windows "localhost" may resolve to IPv6
     * first, and connections to the Docker port then time out before falling back.
     */
    public static String jdbcUrl() {
        return POSTGRES.getJdbcUrl().replace("//localhost:", "//127.0.0.1:");
    }

    /** Creates an empty database, applies core's migrations in schema core and returns a data source on it. */
    public static DataSource migratedDatabase() {
        String name = "test_" + UUID.randomUUID().toString().replace("-", "");
        try (var connection = java.sql.DriverManager.getConnection(
                jdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
                var statement = connection.createStatement()) {
            statement.execute("CREATE DATABASE " + name);
        } catch (java.sql.SQLException e) {
            throw new IllegalStateException(e);
        }
        String url = jdbcUrl().replaceFirst("/[^/?]+(\\?|$)", "/" + name + "$1");
        Flyway.configure()
                .dataSource(url, POSTGRES.getUsername(), POSTGRES.getPassword())
                .schemas("core")
                .defaultSchema("core")
                .createSchemas(true)
                .locations("classpath:db/migration")
                .load()
                .migrate();
        String separator = url.contains("?") ? "&" : "?";
        return new DriverManagerDataSource(url + separator + "currentSchema=core",
                POSTGRES.getUsername(), POSTGRES.getPassword());
    }
}
