package de.vinz.openfls.domains.logging.service

import com.fasterxml.jackson.core.JsonProcessingException
import com.fasterxml.jackson.databind.JsonNode
import com.fasterxml.jackson.databind.ObjectMapper
import de.vinz.openfls.domains.logging.dto.LogEntryResponse
import de.vinz.openfls.logging.LogTimestamp
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter

/**
 * Liest den Anfang eines Logeintrags: JSON-Zeilen (aktuelles Format, siehe `JsonLogLayout`)
 * und Textzeilen älterer Logdateien (`key=value` in der Message). Fortsetzungszeilen
 * (Stacktrace-Teile alter Textdateien) liefern `null`.
 */
object LogEntryParser {
    private val mapper = ObjectMapper()
    private val legacyStart = Regex("^(\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}[+-]\\d{4}) \\[(.*)] (TRACE|DEBUG|INFO|WARN|ERROR)\\s+(.+?) - (.*)$")
    private val legacyTimestamp = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSSZ")
    private val keyValue = Regex("(?<![\\w.])([a-z_]+(?:\\.[a-z_]+)*)=(\\S+)")

    fun parseStart(line: String): LogEntryResponse? =
        if (line.startsWith("{")) parseJson(line) else parseLegacy(line)

    private fun parseJson(line: String): LogEntryResponse? {
        val node = try {
            mapper.readTree(line)
        } catch (_: JsonProcessingException) {
            return null
        }
        val timestamp = node.text("timestamp") ?: return null
        val level = node.text("level") ?: return null
        return LogEntryResponse(
            timestamp = timestamp,
            level = level,
            logger = node.text("logger") ?: "",
            thread = node.text("thread") ?: "",
            message = node.text("message") ?: "",
            stacktrace = node.text("exception.stacktrace"),
            eventName = node.text("event_name"),
            outcome = node.text("outcome"),
            correlationId = node.text("correlation_id"),
            userId = node.text("user_id"),
            objectType = node.text("object_type"),
            objectId = node.text("object_id"),
            httpMethod = node.text("http.method"),
            httpPath = node.text("http.path"),
            httpStatus = node.text("http.status")?.toIntOrNull(),
            durationMs = node.text("duration_ms")?.toLongOrNull(),
            exceptionType = node.text("exception.type"),
            exceptionMessage = node.text("exception.message"),
            exceptionRootType = node.text("exception.root_type"),
        )
    }

    private fun parseLegacy(line: String): LogEntryResponse? {
        val match = legacyStart.matchEntire(line) ?: return null
        val message = match.groupValues[5]
        val fields = keyValue.findAll(message).associate { it.groupValues[1] to it.groupValues[2] }
        return LogEntryResponse(
            timestamp = LogTimestamp.format(OffsetDateTime.parse(match.groupValues[1], legacyTimestamp).toInstant()),
            level = match.groupValues[3],
            logger = match.groupValues[4],
            thread = match.groupValues[2],
            message = message,
            eventName = fields["event_name"],
            outcome = fields["outcome"],
            correlationId = fields["correlation_id"],
            userId = fields["user_id"],
            objectType = fields["object_type"],
            objectId = fields["object_id"],
            httpMethod = fields["http.method"],
            httpPath = fields["http.path"],
            httpStatus = fields["http.status"]?.toIntOrNull(),
            durationMs = fields["duration_ms"]?.toLongOrNull(),
            exceptionType = fields["exception.type"],
            exceptionMessage = fields["exception.message"],
            exceptionRootType = fields["exception.root_type"],
        )
    }

    private fun JsonNode.text(field: String): String? = get(field)?.takeIf { !it.isNull }?.asText()
}
