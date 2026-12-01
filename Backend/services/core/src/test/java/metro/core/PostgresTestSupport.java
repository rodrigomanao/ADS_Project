package metro.core;

import java.util.UUID;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationVersion;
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

    /**
     * Creates the V1/V2 schema and seeds the original V3 demo network, allowing forward-migration tests
     * to verify how already-migrated local databases are reconciled.
     */
    public static DataSource legacySeedDatabase() {
        String name = "legacy_" + UUID.randomUUID().toString().replace("-", "");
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
                .target(MigrationVersion.fromVersion("2"))
                .load()
                .migrate();

        String separator = url.contains("?") ? "&" : "?";
        DataSource dataSource = new DriverManagerDataSource(url + separator + "currentSchema=core",
                POSTGRES.getUsername(), POSTGRES.getPassword());
        try (var connection = dataSource.getConnection();
                var statement = connection.createStatement()) {
            statement.executeUpdate("""
                    INSERT INTO network_line (id, designation) VALUES
                        ('line-1', 'Line 1'),
                        ('line-2', 'Line 2')
                    """);
            statement.executeUpdate("""
                    INSERT INTO network_stop (id, name) VALUES
                        ('stop-central', 'Central Station'),
                        ('stop-museum', 'Museum'),
                        ('stop-university', 'University'),
                        ('stop-harbour', 'Harbour')
                    """);
            statement.executeUpdate("""
                    INSERT INTO stop_on_line (line_id, position, stop_id) VALUES
                        ('line-1', 1, 'stop-central'),
                        ('line-1', 2, 'stop-museum'),
                        ('line-1', 3, 'stop-university'),
                        ('line-2', 1, 'stop-central'),
                        ('line-2', 2, 'stop-harbour')
                    """);
        } catch (java.sql.SQLException e) {
            throw new IllegalStateException(e);
        }
        return dataSource;
    }
}
