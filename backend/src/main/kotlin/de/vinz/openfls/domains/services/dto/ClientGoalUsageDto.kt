package de.vinz.openfls.domains.services.dto

import java.time.LocalDateTime

/** In wie vielen Leistungen ein Ziel vorkommt und wann zuletzt (Abfrage-Ergebnis). */
data class ClientGoalUsageDto(
    val goalId: Long,
    val serviceCount: Long,
    val lastStart: LocalDateTime
)
