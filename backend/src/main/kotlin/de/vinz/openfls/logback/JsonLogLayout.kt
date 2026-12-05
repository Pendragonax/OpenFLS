package de.vinz.openfls.logback

import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.classic.spi.IThrowableProxy
import ch.qos.logback.core.LayoutBase
import com.fasterxml.jackson.databind.ObjectMapper
import de.vinz.openfls.logging.ExceptionMessageSanitizer
import de.vinz.openfls.logging.LogTimestamp

/**
 * Schreibt jedes Ereignis als eine JSON-Zeile (JSON Lines). Feste Felder, MDC-Einträge
 * (`correlation_id`, `http.*`) und SLF4J-Key-Value-Paare (`event_name`, `outcome`, …) werden
 * flach nebeneinander ausgegeben. Zeilenumbrüche stehen nur maskiert im JSON, dadurch kann
 * keine Eingabe zusätzliche Logzeilen erzeugen.
 */
class JsonLogLayout : LayoutBase<ILoggingEvent>() {
    override fun doLayout(event: ILoggingEvent): String {
        val json = LinkedHashMap<String, Any?>()
        json["timestamp"] = LogTimestamp.format(event.instant)
        json["level"] = event.level.levelStr
        json["service"] = SERVICE
        json["logger"] = event.loggerName
        json["thread"] = event.threadName
        json["message"] = event.formattedMessage
        event.mdcPropertyMap?.forEach { (key, value) -> putField(json, key, value) }
        event.keyValuePairs?.forEach { putField(json, it.key, it.value) }
        event.throwableProxy?.let { proxy ->
            json["exception.type"] = proxy.className
            json["exception.root_type"] = rootOf(proxy).className
            json["exception.stacktrace"] = renderStacktrace(proxy)
        }
        return MAPPER.writeValueAsString(json) + "\n"
    }

    private fun putField(json: MutableMap<String, Any?>, key: String, value: Any?) {
        if (key in RESERVED) return
        json[key] = if (value is Number || value is Boolean) value else value?.toString()
    }

    /**
     * Stacktrace wie `ThrowableProxyUtil.asString`, aber mit maskierten bzw. gekuerzten Exception-Meldungen
     * (siehe [ExceptionMessageSanitizer]). Unterdrueckte Exceptions werden nicht ausgegeben.
     */
    private fun renderStacktrace(proxy: IThrowableProxy): String {
        val out = StringBuilder()
        var current: IThrowableProxy? = proxy
        var depth = 0
        while (current != null && depth <= MAX_CAUSE_DEPTH) {
            if (depth > 0) out.append("Caused by: ")
            out.append(current.className)
            ExceptionMessageSanitizer.sanitize(current.className, current.message)?.let { out.append(": ").append(it) }
            out.append('\n')
            val steps = current.stackTraceElementProxyArray
            val shown = steps.size - current.commonFrames
            for (i in 0 until shown) out.append('\t').append(steps[i].steAsString).append('\n')
            if (current.commonFrames > 0) out.append("\t... ").append(current.commonFrames).append(" common frames omitted\n")
            current = current.cause
            depth++
        }
        return out.toString().trimEnd()
    }

    private fun rootOf(proxy: IThrowableProxy): IThrowableProxy {
        var current = proxy
        var depth = 0
        while (current.cause != null && depth < MAX_CAUSE_DEPTH) {
            current = current.cause
            depth++
        }
        return current
    }

    private companion object {
        const val SERVICE = "open-fls-backend"
        const val MAX_CAUSE_DEPTH = 20
        val MAPPER = ObjectMapper()
        val RESERVED = setOf(
            "timestamp", "level", "service", "logger", "thread", "message",
            "exception.type", "exception.root_type", "exception.stacktrace"
        )
    }
}
