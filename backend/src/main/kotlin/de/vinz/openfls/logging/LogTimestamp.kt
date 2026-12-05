package de.vinz.openfls.logging

import java.time.Instant
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter

/** Einheitliches Zeitstempelformat der Logs: UTC, ISO-8601, immer mit Millisekunden (sortierbar als Text). */
object LogTimestamp {
    private val formatter = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'").withZone(ZoneOffset.UTC)

    fun format(instant: Instant): String = formatter.format(instant)
}
