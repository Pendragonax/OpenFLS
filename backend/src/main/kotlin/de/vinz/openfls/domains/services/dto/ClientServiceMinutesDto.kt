package de.vinz.openfls.domains.services.dto

import java.time.LocalDateTime

/** Beginn und Dauer einer Leistung, nur für Auswertungen innerhalb des Services. */
data class ClientServiceMinutesDto(
    val start: LocalDateTime,
    val minutes: Int
)
