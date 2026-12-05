package de.vinz.openfls.domains.logging.service

import de.vinz.openfls.domains.logging.dto.LogQueryRequest
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.io.TempDir
import java.io.ByteArrayOutputStream
import java.nio.file.Files
import java.nio.file.Path
import java.time.LocalDate
import java.util.zip.ZipInputStream

class LogAdministrationServiceTest {

    @TempDir
    lateinit var logDir: Path
    private lateinit var service: LogAdministrationService
    private val day: String = LocalDate.now().toString()

    private val messageLine =
        "2026-08-30T10:00:00.000+0000 [main] ERROR d.v.o.Demo - event_name=demo.request.failed exception.type=java.lang.RuntimeException"
    private val stacktraceLines = listOf(
        "java.lang.RuntimeException: demo failed to load evaluation overview",
        "\tat de.vinz.openfls.Demo.run(Demo.kt:12)",
        "Caused by: java.lang.IllegalStateException: demo datasource connection pool exhausted",
        "\t... 1 common frames omitted"
    )
    private val plainLine =
        "2026-08-30T10:00:01.000+0000 [main] INFO  d.v.o.Demo - event_name=demo.heartbeat outcome=success"

    @BeforeEach
    fun setUp() {
        service = LogAdministrationService(logDir.toString())
    }

    private fun writeLogFile(vararg lines: String) {
        Files.writeString(logDir.resolve("open-fls-backend.$day.log"), lines.joinToString("\n") + "\n")
    }

    @Test
    fun page_exceptionEntry_separatesStacktraceFromMessageWhileKeepingMessageIntact() {
        // Given
        writeLogFile(messageLine, *stacktraceLines.toTypedArray())

        // When
        val content = service.page(LogQueryRequest(all = true), 0, 100).content

        // Then
        assertThat(content).hasSize(1)
        val entry = content.single()
        assertThat(entry.level).isEqualTo("ERROR")
        assertThat(entry.message)
            .isEqualTo("event_name=demo.request.failed exception.type=java.lang.RuntimeException")
        assertThat(entry.message).doesNotContain("\n")
        assertThat(entry.stacktrace).isEqualTo(stacktraceLines.joinToString("\n"))
    }

    @Test
    fun page_plainEntry_hasNoStacktrace() {
        // Given
        writeLogFile(plainLine)

        // When
        val entry = service.page(LogQueryRequest(all = true), 0, 100).content.single()

        // Then
        assertThat(entry.stacktrace).isNull()
    }

    @Test
    fun page_freeTextQuery_matchesTokenThatOnlyExistsInsideStacktrace() {
        // Given
        writeLogFile(messageLine, *stacktraceLines.toTypedArray())

        // When
        val matching = service.page(LogQueryRequest(all = true, query = "connection pool exhausted"), 0, 100).content
        val notMatching = service.page(LogQueryRequest(all = true, query = "no-such-token-anywhere"), 0, 100).content

        // Then
        assertThat(matching).hasSize(1)
        assertThat(notMatching).isEmpty()
    }

    @Test
    fun streamExport_keepsTheStacktraceAttachedToItsEntry() {
        // Given
        writeLogFile(messageLine, *stacktraceLines.toTypedArray())
        val buffer = ByteArrayOutputStream()

        // When
        service.streamExport(LogQueryRequest(all = true), buffer)

        // Then
        val exported = firstZipEntryAsString(buffer.toByteArray())
        assertThat(exported).contains("event_name=demo.request.failed")
        stacktraceLines.forEach { assertThat(exported).contains(it) }
        assertThat(exported.indexOf("Caused by: java.lang.IllegalStateException"))
            .isGreaterThan(exported.indexOf("event_name=demo.request.failed"))
    }

    private val jsonLine =
        """{"timestamp":"2026-12-13T10:00:00.000Z","level":"WARN","service":"open-fls-backend","logger":"de.vinz.openfls.http","thread":"exec-1","message":"GET /api/x -> 401 in 17 ms","correlation_id":"corr-1","event_name":"http.request.completed","outcome":"denied","user_id":"7","http.method":"GET","http.path":"/api/x","http.status":401,"duration_ms":17}"""
    private val jsonErrorLine =
        """{"timestamp":"2026-12-13T10:00:01.000Z","level":"ERROR","service":"open-fls-backend","logger":"de.vinz.openfls.A","thread":"exec-2","message":"a.b failed","correlation_id":"corr-2","event_name":"a.b","outcome":"failure","exception.type":"java.lang.RuntimeException","exception.root_type":"java.lang.IllegalStateException","exception.stacktrace":"java.lang.RuntimeException: x\n\tat A.b(A.kt:1)"}"""

    @Test
    fun page_jsonEntry_exposesStructuredFields() {
        // Given
        writeLogFile(jsonLine, jsonErrorLine)

        // When
        val content = service.page(LogQueryRequest(all = true), 0, 100).content

        // Then
        val http = content.single { it.eventName == "http.request.completed" }
        assertThat(http.httpMethod).isEqualTo("GET")
        assertThat(http.httpPath).isEqualTo("/api/x")
        assertThat(http.httpStatus).isEqualTo(401)
        assertThat(http.durationMs).isEqualTo(17)
        assertThat(http.userId).isEqualTo("7")
        assertThat(http.correlationId).isEqualTo("corr-1")
        val error = content.single { it.level == "ERROR" }
        assertThat(error.stacktrace).contains("at A.b(A.kt:1)")
        assertThat(error.exceptionRootType).isEqualTo("java.lang.IllegalStateException")
    }

    @Test
    fun page_legacyTextEntry_fillsStructuredFieldsFromMessage() {
        // Given
        writeLogFile(plainLine)

        // When
        val entry = service.page(LogQueryRequest(all = true), 0, 100).content.single()

        // Then
        assertThat(entry.eventName).isEqualTo("demo.heartbeat")
        assertThat(entry.outcome).isEqualTo("success")
        assertThat(entry.timestamp).isEqualTo("2026-08-30T10:00:01.000Z")
    }

    @Test
    fun page_structuredFilters_matchByEventPrefixOutcomeUserAndCorrelation() {
        // Given
        writeLogFile(jsonLine, jsonErrorLine, plainLine)

        // When / Then
        fun count(query: LogQueryRequest) = service.page(query, 0, 100).totalElements
        assertThat(count(LogQueryRequest(all = true, eventName = "http."))).isEqualTo(1)
        assertThat(count(LogQueryRequest(all = true, outcome = "failure"))).isEqualTo(1)
        assertThat(count(LogQueryRequest(all = true, userId = "7"))).isEqualTo(1)
        assertThat(count(LogQueryRequest(all = true, correlationId = "corr-2"))).isEqualTo(1)
        assertThat(count(LogQueryRequest(all = true, correlationId = "unknown"))).isEqualTo(0)
    }

    @Test
    fun page_onlyApplication_hidesFrameworkLoggers() {
        // Given
        val appLine = "2026-08-30T10:00:01.000+0000 [main] INFO  de.vinz.openfls.Demo - app entry"
        val frameworkLine = "2026-08-30T10:00:02.000+0000 [main] INFO  org.springframework.Foo - framework noise"
        writeLogFile(appLine, frameworkLine)

        // When
        val all = service.page(LogQueryRequest(all = true), 0, 100).totalElements
        val appOnly = service.page(LogQueryRequest(all = true, onlyApplication = true), 0, 100).content

        // Then
        assertThat(all).isEqualTo(2)
        assertThat(appOnly.map { it.logger }).containsExactly("de.vinz.openfls.Demo")
    }

    @Test
    fun streamExport_jsonEntries_areWrittenUnchanged() {
        // Given
        writeLogFile(jsonLine, jsonErrorLine)
        val buffer = ByteArrayOutputStream()

        // When
        service.streamExport(LogQueryRequest(all = true), buffer)

        // Then
        assertThat(firstZipEntryAsString(buffer.toByteArray()).lines().filter { it.isNotBlank() })
            .containsExactly(jsonLine, jsonErrorLine)
    }

    private fun jsonAt(day: LocalDate, hour: Int, message: String) =
        """{"timestamp":"${day}T${"%02d".format(hour)}:00:00.000Z","level":"INFO","logger":"de.vinz.openfls.Demo","thread":"t","message":"$message"}"""

    private fun writeDay(day: LocalDate, vararg lines: String) {
        Files.writeString(logDir.resolve("open-fls-backend.$day.log"), lines.joinToString("\n") + "\n")
    }

    private fun fileExists(day: LocalDate) = Files.exists(logDir.resolve("open-fls-backend.$day.log"))

    @Test
    fun deleteFrom_all_deletesPastDaysButNeverTodaysFile() {
        // Given
        val today = LocalDate.now()
        writeDay(today.minusDays(2), jsonAt(today.minusDays(2), 12, "old"))
        writeDay(today.minusDays(1), jsonAt(today.minusDays(1), 12, "yesterday"))
        writeDay(today, jsonAt(today, 12, "today"))

        // When
        val result = service.deleteFrom(null)

        // Then
        assertThat(result.deletedFiles).isEqualTo(2)
        assertThat(result.todayKept).isTrue()
        assertThat(fileExists(today.minusDays(2))).isFalse()
        assertThat(fileExists(today.minusDays(1))).isFalse()
        assertThat(Files.readString(logDir.resolve("open-fls-backend.$today.log"))).contains("today")
    }

    @Test
    fun deleteFrom_entryOfPastDay_rewritesThatDayAndKeepsNewerDaysUntouched() {
        // Given
        val today = LocalDate.now()
        val day = today.minusDays(2)
        writeDay(day.minusDays(1), jsonAt(day.minusDays(1), 12, "older day"))
        writeDay(day, jsonAt(day, 8, "early"), jsonAt(day, 12, "cut"), jsonAt(day, 18, "late"))
        writeDay(today.minusDays(1), jsonAt(today.minusDays(1), 12, "newer day"))

        // When
        val result = service.deleteFrom(java.time.Instant.parse("${day}T12:00:00Z"))

        // Then
        assertThat(result.deletedFiles).isEqualTo(1)
        assertThat(result.rewrittenFiles).isEqualTo(1)
        assertThat(result.todayKept).isFalse()
        assertThat(fileExists(day.minusDays(1))).isFalse()
        val rewritten = Files.readString(logDir.resolve("open-fls-backend.$day.log"))
        assertThat(rewritten).contains("late").doesNotContain("early").doesNotContain("cut")
        assertThat(Files.readString(logDir.resolve("open-fls-backend.${today.minusDays(1)}.log"))).contains("newer day")
        assertThat(logDir.toFile().list()!!.filter { it.endsWith(".tmp") }).isEmpty()
    }

    @Test
    fun deleteFrom_entryOfToday_deletesOlderDaysAndLeavesTodaysFileUntouched() {
        // Given
        val today = LocalDate.now()
        writeDay(today.minusDays(1), jsonAt(today.minusDays(1), 12, "yesterday"))
        writeDay(today, jsonAt(today, 8, "early"), jsonAt(today, 12, "noon"))
        val before = Files.readString(logDir.resolve("open-fls-backend.$today.log"))

        // When
        val result = service.deleteFrom(java.time.Instant.parse("${today}T12:00:00Z"))

        // Then
        assertThat(result.deletedFiles).isEqualTo(1)
        assertThat(result.todayKept).isTrue()
        assertThat(Files.readString(logDir.resolve("open-fls-backend.$today.log"))).isEqualTo(before)
    }

    @Test
    fun page_scanBudgetExceeded_readsNewestDaysFirstAndReportsLimit() {
        // Given
        val today = LocalDate.now()
        writeDay(today, jsonAt(today, 12, "new"))
        writeDay(today.minusDays(1), jsonAt(today.minusDays(1), 12, "old"))
        val limited = LogAdministrationService(logDir.toString(), maxScanBytes = 10)

        // When
        val result = limited.page(LogQueryRequest(all = true), 0, 100)

        // Then
        assertThat(result.limited).isTrue()
        assertThat(result.oldestScannedDay).isEqualTo(today.toString())
        assertThat(result.content.map { it.message }).containsExactly("new")
    }

    @Test
    fun page_withinBudget_isNotLimited() {
        // Given
        val today = LocalDate.now()
        writeDay(today, jsonAt(today, 12, "new"))
        writeDay(today.minusDays(1), jsonAt(today.minusDays(1), 12, "old"))

        // When
        val result = service.page(LogQueryRequest(all = true), 0, 100)

        // Then
        assertThat(result.limited).isFalse()
        assertThat(result.oldestScannedDay).isNull()
        assertThat(result.content).hasSize(2)
    }

    private fun firstZipEntryAsString(bytes: ByteArray): String =
        ZipInputStream(bytes.inputStream()).use { zip ->
            zip.nextEntry ?: error("export contained no zip entry")
            zip.readBytes().toString(Charsets.UTF_8)
        }
}
