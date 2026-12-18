package de.vinz.openfls.domains.services.dto

import java.time.LocalDateTime

/** Kompakter Eintrag für den Planungskalender: nur Zeit, Titel und Beteiligte, nie der Inhalt. */
data class ServicePlanningCalendarDto(
    val id: Long,
    val start: LocalDateTime,
    val end: LocalDateTime,
    val title: String,
    val clientId: Long,
    val clientFirstName: String,
    val clientLastName: String,
    val institutionId: Long,
    val assistancePlanId: Long,
    val employeeId: Long,
    val employeeFirstname: String,
    val employeeLastname: String
)
