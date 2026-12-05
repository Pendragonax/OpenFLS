package de.vinz.openfls.domains.institutions.dto

import de.vinz.openfls.domains.services.dto.ClientWeeklyMinutesResponse
import de.vinz.openfls.domains.services.dto.InstitutionLatestServiceResponse

/**
 * Alles, was der Bereichs-Hub auf einer Seite zeigt. Er enthält nur Namen, Zahlen und
 * Daten: keine Leistungsinhalte, keine Evaluationstexte, keine Kontaktdaten von Personen.
 */
data class InstitutionDashboardResponse(
    val institutionId: Long,
    val institutionName: String,
    val planSummary: InstitutionPlanSummaryResponse,
    val attentionItems: List<InstitutionAttentionItemResponse>,
    /** Leistungen außerhalb des Plan-Zeitraums („fehlerhafte Dokumentationen“). */
    val documentationErrorCount: Long,
    val year: Int,
    val month: Int,
    val contingents: List<InstitutionContingentRowResponse>,
    val weeklyMinutes: List<ClientWeeklyMinutesResponse>,
    /** Summe der bewilligten Wochenstunden der laufenden Pläne als Zeit-Double (h,mm). */
    val approvedHoursPerWeek: Double,
    val latestServices: List<InstitutionLatestServiceResponse>,
    val teamActivity: List<InstitutionTeamActivityResponse>
)
