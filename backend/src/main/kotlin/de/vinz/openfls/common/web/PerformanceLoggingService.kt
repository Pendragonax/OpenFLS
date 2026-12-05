package de.vinz.openfls.common.web

import de.vinz.openfls.logging.StructuredLog
import org.slf4j.Logger
import org.springframework.beans.factory.annotation.Value
import org.springframework.stereotype.Service

/**
 * Misst Controller-Aufrufe. Aufrufe ab `openfls.logging.slow-request-ms` stehen auf `INFO` im
 * Performance-Log (auch in Produktion), schnellere nur auf `DEBUG`.
 */
@Service
class PerformanceLoggingService(
    @param:Value("\${openfls.logging.slow-request-ms:500}") private val slowThresholdMs: Long,
) {

    fun logPerformance(method: String, startMs: Long, logger: Logger) {
        val elapsedMs = System.currentTimeMillis() - startMs
        StructuredLog.performance(logger, method, elapsedMs, slowThresholdMs)
    }
}
