package de.vinz.openfls.domains.assistancePlans.dto

import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanHourMode
import java.time.LocalDate

/**
 * Wochenstunden-Basis eines Hilfeplans für die Zuteilungen: Summe aller Stundentypen des Plans, bei Zielstunden-Plänen
 * die Summe aller Zielstunden, bei Korridor-Plänen der Mittelwert von/bis. Ganze Wochenminuten.
 */
data class AssistancePlanWeeklyBasisDto(
    val assistancePlanId: Long,
    val clientId: Long,
    val clientFirstname: String,
    val clientLastname: String,
    val clientArchived: Boolean,
    val institutionId: Long,
    val institutionName: String,
    val start: LocalDate,
    val end: LocalDate,
    val hourMode: AssistancePlanHourMode,
    val weeklyMinutes: Int
)
