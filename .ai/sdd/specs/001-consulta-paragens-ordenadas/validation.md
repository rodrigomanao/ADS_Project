# Validation — Ordered Stops Consultation (RF-02)

## Scope and traceability

**Selected minimum scenario:** Spec scenario 1 — a passenger consults a line configured with stops A, B, and C, and sees A, B, and C in that order.

| Requirement / scenario | Task IDs | Expected observable result | Source |
| --- | --- | --- | --- |
| FR-001 / acceptance scenario 1 / SC-001 | T005, T008; T006, T007, T009, T010 for the complete passenger journey | The selected line's displayed stops are A, B, C in configured order; consultation does not change data. | RF-02, project statement Technical Description p. 7; `Documentation/Structure.md` |

**Needed path:** passenger web app → `core` consultation operation → line/stop sequence owned by `core`. Ticketing and notification are not dependencies of this scenario. D-01 (selecting a line) remains a proposed interaction; use it only as the minimal interaction needed to exercise the scenario, without treating it as an official statement requirement.

**Dependencies and readiness:** T005 depends on T004; the end-to-end journey also needs the consultation contract (T002), T006, and T007. `Backend/services/core/` contains only the provisional Maven/JUnit scaffold and test-first query seam; no persisted line/stop data, consultation API, or passenger interface is implemented. The exact API details remain unknown. No notification or unrelated project-wide design decision is needed for this scenario.

**PL6 artifact refinements:** none in Part 1. Existing spec, plan, tasks, and review already identify the scenario, expected order, dependencies, and pending assumptions. This file records the PL7 validation target and current execution-evidence placeholders.

## Part 2 — Test derivation and initial execution

### Reviewed tests

| Test | Setup and action | Assertions | Traceability |
| --- | --- | --- | --- |
| `returnsStopsInConfiguredOrder` | Call the real `OrderedStopsQuery` with a repository-boundary test double returning A/B/C records in a shuffled row order with positions 1/2/3. | Returns exactly `[A, B, C]`. | FR-001, scenario 1, SC-001; T005, T008 |
| `usesConfiguredPositionInsteadOfAlphabeticalOrder` | Call the real `OrderedStopsQuery` with Zeta at position 1, Alpha at 2, and Mu at 3. | Returns `[Zeta, Alpha, Mu]`, so alphabetical sorting cannot satisfy the assertion. | RF-02 configured-order rule; T005, T008 |

**Review:** Both tests invoke `OrderedStopsQuery`; only its repository boundary is replaced by a small test double. The first maps directly to the selected A/B/C scenario. The second is a discriminating fixture for the same configured-order requirement, not a new business rule. These are core-level tests; a passenger-visible end-to-end test remains for T009 once the web app and API contract exist. The test source is `Backend/services/core/src/test/java/metro/core/orderedstops/OrderedStopsQueryTest.java`.

**Test-first seam:** Added `StopOnLine`, `StopSequenceRepository`, and `OrderedStopsQuery` under `src/main/java` so the tests compile against production code. `OrderedStopsQuery` is intentionally a placeholder returning an empty list; it does not implement ordering and T005 remains incomplete. This allows the assertions to express the required behavior before the feature implementation.

### Initial execution baseline

Working directory: `C:\DEI\MEI\ADS\ADS_Project\Backend\services\core`

- Runtime: portable Eclipse Temurin JDK `21.0.13+9` and Apache Maven `3.10.0`, downloaded to a temporary directory from their official sources and checksum-verified. Nothing was installed globally.
- Command: `mvn -B -ntp test` with `JAVA_HOME` set to the portable JDK and the portable Maven `bin` directory on `PATH`.
- Result: `BUILD FAILURE`; `Tests run: 2, Failures: 2, Errors: 0, Skipped: 0`.
- Behavioral failures:
  - `returnsStopsInConfiguredOrder`: expected `[A, B, C]`, got `[]`.
  - `usesConfiguredPositionInsteadOfAlphabeticalOrder`: expected `[Zeta, Alpha, Mu]`, got `[]`.
- Classification: both are assertion failures caused by the intentionally empty `OrderedStopsQuery` placeholder. The test engine, dependencies, compilation, and execution all started successfully. This is the requested failing baseline before implementing the ordered query.
- Limitation: this baseline covers the real core query seam with a repository-boundary test double. It does not yet cover a real persistence adapter, API contract, or passenger-visible web journey.

## AI assistance and human decisions

- Tool/model: Codex assistant; exact model not recorded. Representative instruction: create a test framework for RF-02 after confirming the repository has no application or test infrastructure.
- Human review and significant decision(s): The tests were checked against FR-001 and acceptance scenario 1. The user clarified that this is an RF-02-only exercise; the Maven/JUnit scaffold is explicitly provisional and does not claim to represent the official project stack. The tests run against the production query seam, with only the repository boundary replaced. Team review is still needed.

## T003/T004 — Data source, position rule, and persistence foundation

- **Operational source:** RF-18 identifies operations staff as maintainers of network information, and the plan assigns that data to `core`. The official-versus-demonstration origin for the initial dataset remains open under Q-08; controlled fixtures are sufficient for these tests, so that open question does not block the schema.
- **Position decision for this exercise:** `position` is an integer ordinal on each line-stop association, ordered ascending and unique within a line. This is a provisional implementation invariant to make the sequence unambiguous, not an official statement requirement. The base index and whether positions must be contiguous remain unspecified.
- **T004 schema:** Flyway migration `V1__create_network_line_stop_sequence.sql` adds `network_line`, `network_stop`, and `stop_on_line`; the association has foreign keys and `(line_id, position)` as its primary key. There is no uniqueness rule on `(line_id, stop_id)`, so a stop may be reused across lines or at different positions on one line.
- **Verification command:** `mvn -B -ntp test` from `Backend/services/core`, using the temporary Maven 3.10.0 and Temurin JDK 21.0.13+9 toolchain recorded above.
- **Observed result after T004:** 4 tests run, 2 passed, 2 failed, 0 errors. Both `StopOnLineMigrationTest` tests passed: shared stops across lines are accepted, and duplicate positions within one line are rejected. The two remaining failures are the T005 query tests, which still receive an empty list from the deliberate placeholder.
- **Database limitation:** the migration was exercised with isolated H2 databases in PostgreSQL compatibility mode because no local PostgreSQL server or Docker daemon was available. The production PostgreSQL datasource is not configured in this repository yet; H2 execution is not evidence that PostgreSQL itself has applied the migration.

## T005 — Ordered query implementation and final run

- **Change:** `OrderedStopsQuery.findStopsForLine` now sorts repository rows by ascending `position` and maps them to stop names. It does not sort by name or add business rules.
- **Command:** `mvn -B -ntp test` from `Backend/services/core`, using the temporary Temurin JDK `21.0.13+9` and Maven `3.10.0` toolchain.
- **Result:** `BUILD SUCCESS`; 4 tests run, 0 failures, 0 errors, 0 skipped. Both ordered-query tests and both migration tests passed.
- Maven emitted a non-fatal metadata warning for the Flyway community-support repository; dependencies resolved and all tests completed successfully.

### Diagnostic rerun — 2026-11-03

- **Working directory:** `Backend/services/core`
- **Command:** `mvn -B -ntp test` with the temporary Temurin JDK `21.0.13+9` and Maven `3.10.0` on `JAVA_HOME`/`PATH`.
- **Actual result:** `BUILD SUCCESS`; 4 tests run, 0 failures, 0 errors, 0 skipped. Surefire reports 2 passing `OrderedStopsQueryTest` tests and 2 passing `StopOnLineMigrationTest` tests.
- **Failure diagnosis:** there were no behavioral failures, compilation failures, or test execution/configuration errors to correct. Compilation was up to date; JUnit Platform was discovered and the H2 migration tests ran.
- **Non-fatal warning:** Maven received HTTP 401 while attempting to fetch `/.meta/prefixes.txt` from `flyway-community-db-support`. The warning concerns repository metadata only; required artifacts resolved, the test suite ran, and the build succeeded. No code or test change is warranted by this warning.

## Limitations and reflection

The ordered `core` query and migration checks pass in the configured test suite. The tests cover the service query and schema constraints using a repository boundary test double and H2; they do not cover a PostgreSQL runtime, the consultation API, or the passenger-facing web journey. Those remain for T006–T010 and the application setup.
