package de.vinz.openfls.domains.services.dto

import java.time.LocalDateTime

/** Mitarbeitende, die für eine Klient:in dokumentiert haben, mit Anzahl und letztem Beginn (Abfrage-Ergebnis). */
data class ClientTeamMemberDto(
    val employeeId: Long,
    val firstName: String,
    val lastName: String,
    val archived: Boolean,
    val serviceCount: Long,
    val lastStart: LocalDateTime
)
