package de.vinz.openfls.domains.clients.dto

import java.time.LocalDate

/** Mitarbeitende, die im laufenden Hilfeplan für die Klient:in dokumentiert haben (nur Name, keine Kontaktdaten). */
data class ClientTeamMemberResponse(
    val employeeId: Long,
    val firstName: String,
    val lastName: String,
    val archived: Boolean,
    val serviceCount: Long,
    val lastServiceDate: LocalDate
)
