package de.vinz.openfls.domains.logging.service

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.LoggerContext
import de.vinz.openfls.domains.logging.dto.LogDeleteResponse
import de.vinz.openfls.domains.logging.dto.LogEntryResponse
import de.vinz.openfls.domains.logging.dto.LogLevelResponse
import de.vinz.openfls.domains.logging.dto.LogPageResponse
import de.vinz.openfls.domains.logging.dto.LogQueryRequest
import de.vinz.openfls.domains.logging.dto.LogSettingsResponse
import org.slf4j.LoggerFactory
import org.slf4j.Logger
import org.springframework.beans.factory.annotation.Value
import org.springframework.stereotype.Service
import jakarta.annotation.PostConstruct
import java.io.OutputStream
import java.nio.charset.StandardCharsets
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.StandardCopyOption
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream
import java.util.PriorityQueue

@Service
class LogAdministrationService(
    @param:Value("\${openfls.logging.directory:./logs}") private val logDirectory: String,
    /** Obergrenze der pro Abfrage gelesenen Logdaten; darueber hinaus werden aeltere Tage nicht mehr durchsucht. */
    @param:Value("\${openfls.logging.max-scan-bytes:268435456}") private val maxScanBytes: Long = DEFAULT_MAX_SCAN_BYTES
) {
    private var startupRootLevel: Level = Level.INFO
    private var startupClassLevels: Map<String, Level?> = emptyMap()
    private val zone = ZoneId.systemDefault()

    @PostConstruct
    @Suppress("UnusedPrivateFunction")
    private fun captureStartupLevels() {
        val context = LoggerFactory.getILoggerFactory() as LoggerContext
        startupRootLevel = context.getLogger(Logger.ROOT_LOGGER_NAME).level ?: Level.INFO
        startupClassLevels = context.loggerList.filter { it.name != Logger.ROOT_LOGGER_NAME }
            .associate { it.name to it.level }
    }

    fun availableDays(): List<String> = Files.list(logPath()).use { stream ->
        stream.filter { it.fileName.toString().matches(Regex("open-fls-backend\\.\\d{4}-\\d{2}-\\d{2}\\.log")) }
            .map { it.fileName.toString().removePrefix("open-fls-backend.").removeSuffix(".log") }
            .sorted { a, b -> b.compareTo(a) }.toList()
    }

    fun entries(query: LogQueryRequest): List<LogEntryResponse> {
        return page(query, 0, 5_000).content
    }

    fun page(query: LogQueryRequest, page: Int, size: Int): LogPageResponse {
        val safePage = page.coerceAtLeast(0)
        // Keep the legacy non-paginated endpoint capped at 5,000 while the
        // paginated UI normally requests a much smaller page.
        val safeSize = size.coerceIn(1, 5_000)
        val offset = safePage.toLong() * safeSize
        val retained = PriorityQueue<LogEntryResponse>(compareBy { it.timestamp })
        var total = 0L
        var scannedBytes = 0L
        var limited = false
        var oldestScanned: String? = null
        // Neueste Tage zuerst; ist das Datenbudget aufgebraucht, werden aeltere Tage nicht mehr gelesen.
        for (day in selectedDays(query)) {
            val path = logPath().resolve("open-fls-backend.$day.log")
            val size = if (Files.exists(path)) Files.size(path) else 0L
            if (scannedBytes > 0 && scannedBytes + size > maxScanBytes) {
                limited = true
                break
            }
            scannedBytes += size
            oldestScanned = day
            streamEntries(path) { entry, _ ->
                if (!matches(entry, query)) return@streamEntries
                total++
                retained.add(entry)
                while (retained.size > offset + safeSize) retained.poll()
            }
        }
        val content = retained.toList().sortedByDescending { it.timestamp }
            .drop(offset.coerceAtMost(Int.MAX_VALUE.toLong()).toInt()).take(safeSize)
        val totalPages = if (total == 0L) 0 else ((total + safeSize - 1) / safeSize).toInt()
        return LogPageResponse(
            content, safePage, safeSize, total, totalPages, (safePage + 1) < totalPages,
            limited, oldestScanned.takeIf { limited }
        )
    }

    /**
     * Loescht technische Logs bis einschliesslich [from] (ohne [from]: alle). Die Datei des heutigen Tages
     * wird nie angefasst, weil Logback darin schreibt: ein Neuschreiben wuerde parallel geschriebene
     * Eintraege verlieren. Aeltere Tage werden als ganze Datei geloescht oder atomar neu geschrieben.
     */
    fun deleteFrom(from: Instant?): LogDeleteResponse {
        val today = LocalDate.now(zone)
        val cutoff = from?.atZone(zone)?.toLocalDate()
        var deleted = 0
        var rewritten = 0
        availableDays().forEach { day ->
            val date = LocalDate.parse(day)
            if (!date.isBefore(today)) return@forEach
            val file = logPath().resolve("open-fls-backend.$day.log")
            when {
                cutoff == null || date.isBefore(cutoff) -> {
                    Files.deleteIfExists(file)
                    deleted++
                }
                date == cutoff -> {
                    val kept = parse(file).filter { (entry, _) -> Instant.parse(entry.timestamp).isAfter(from) }
                    if (kept.isEmpty()) {
                        Files.deleteIfExists(file)
                        deleted++
                    } else {
                        val temp = file.resolveSibling(file.fileName.toString() + ".tmp")
                        Files.writeString(temp, kept.joinToString("") { (_, raw) -> "$raw\n" })
                        Files.move(temp, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE)
                        rewritten++
                    }
                }
            }
        }
        val todayKept = availableDays().contains(today.toString()) && (cutoff == null || !cutoff.isBefore(today))
        return LogDeleteResponse(deleted, rewritten, todayKept)
    }

    fun streamExport(query: LogQueryRequest, output: OutputStream) {
        ZipOutputStream(output).use { zip ->
            selectedDays(query).sorted().forEach { day ->
                val path = logPath().resolve("open-fls-backend.$day.log")
                if (!Files.exists(path)) return@forEach
                zip.putNextEntry(ZipEntry("open-fls-backend.$day.log"))
                streamEntries(path) { entry, raw ->
                    if (matches(entry, query)) {
                        zip.write(raw.toByteArray(StandardCharsets.UTF_8))
                        zip.write('\n'.code)
                    }
                }
                zip.closeEntry()
            }
        }
    }

    fun settings(): LogSettingsResponse {
        val context = LoggerFactory.getILoggerFactory() as LoggerContext
        return LogSettingsResponse(context.getLogger(Logger.ROOT_LOGGER_NAME).level.levelStr,
            context.loggerList.filter { it.level != null && it.name != "ROOT" }.map { LogLevelResponse(it.name, it.level.levelStr) }.sortedBy { it.logger })
    }

    fun setLevel(logger: String, level: String?) {
        val target = (LoggerFactory.getILoggerFactory() as LoggerContext).getLogger(if (logger == "ROOT") Logger.ROOT_LOGGER_NAME else logger)
        target.level = level?.takeIf { it.isNotBlank() }?.uppercase()?.let(Level::valueOf)
    }

    fun resetLevel(logger: String) {
        val context = LoggerFactory.getILoggerFactory() as LoggerContext
        if (logger == "ROOT") {
            context.getLogger(Logger.ROOT_LOGGER_NAME).level = startupRootLevel
            return
        }
        context.getLogger(logger).level = startupClassLevels[logger]
    }

    fun resetLevels() {
        val context = LoggerFactory.getILoggerFactory() as LoggerContext
        context.loggerList.filter { it.name != Logger.ROOT_LOGGER_NAME }
            .forEach { it.level = startupClassLevels[it.name] }
        context.getLogger(Logger.ROOT_LOGGER_NAME).level = startupRootLevel
    }

    private fun selectedDays(query: LogQueryRequest): List<String> {
        val all = availableDays()
        if (query.all) return all
        val today = LocalDate.now(zone)
        val from = query.from?.let(LocalDate::parse) ?: today
        val to = query.to?.let(LocalDate::parse) ?: from
        return all.filter { day -> LocalDate.parse(day) in from..to }
    }

    private fun parse(path: Path): List<Pair<LogEntryResponse, String>> {
        val result = mutableListOf<Pair<LogEntryResponse, String>>()
        streamEntries(path) { entry, raw -> result.add(entry to raw) }
        return result
    }

    /** Streams entries together with their unchanged original text (needed for lossless export and delete). */
    private fun streamEntries(path: Path, consumer: (LogEntryResponse, String) -> Unit) {
        if (!Files.exists(path)) return
        var current: LogEntryResponse? = null
        val raw = StringBuilder()
        fun flush() {
            current?.let { consumer(it, raw.toString()) }
            current = null
            raw.setLength(0)
        }
        Files.newBufferedReader(path, StandardCharsets.UTF_8).use { reader ->
            reader.forEachLine { line ->
                val start = LogEntryParser.parseStart(line)
                if (start != null) {
                    flush()
                    current = start
                    raw.append(line)
                } else if (current != null) {
                    // Continuation lines of legacy text files (stacktrace, "Caused by", "... N more")
                    // are kept separately so the UI can hide them behind a per-entry toggle.
                    current = current!!.copy(stacktrace = current!!.stacktrace?.let { "$it\n$line" } ?: line)
                    raw.append('\n').append(line)
                }
            }
        }
        flush()
    }

    private fun matches(entry: LogEntryResponse, query: LogQueryRequest) = listOfNotNull(
        query.query?.let {
            entry.message.contains(it, true) || entry.logger.contains(it, true) ||
                entry.eventName?.contains(it, true) == true || entry.stacktrace?.contains(it, true) == true
        },
        query.level?.let { entry.level.equals(it, true) },
        query.logger?.let { entry.logger.contains(it, true) },
        query.thread?.let { entry.thread.contains(it, true) },
        query.eventName?.let { entry.eventName?.startsWith(it, true) == true },
        query.outcome?.let { entry.outcome.equals(it, true) },
        query.userId?.let { entry.userId == it },
        query.correlationId?.let { entry.correlationId == it },
        query.onlyApplication.takeIf { it }?.let { entry.logger.startsWith(APPLICATION_LOGGER_PREFIX) },
    ).all { it }

    private companion object {
        const val APPLICATION_LOGGER_PREFIX = "de.vinz.openfls"
        const val DEFAULT_MAX_SCAN_BYTES = 256L * 1024 * 1024
    }

    private fun logPath(): Path = Path.of(logDirectory).also { Files.createDirectories(it) }
}
