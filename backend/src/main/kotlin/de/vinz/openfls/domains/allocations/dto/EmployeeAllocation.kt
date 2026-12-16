package de.vinz.openfls.domains.allocations.dto

import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanPhase
import java.time.LocalDate

/** Eigener Anteil einer Person an einem Hilfeplan; Stunden pro Woche nur für ihren Anteil. */
data class EmployeeAllocationPlanResponse(
    val assistancePlanId: Long,
    val clientId: Long,
    val clientFirstname: String,
    val clientLastname: String,
    val start: LocalDate,
    val end: LocalDate,
    val phase: AssistancePlanPhase,
    val percent: Int,
    val validFrom: LocalDate,
    /** Genehmigte Stunden pro Woche des Anteils. */
    val approvedWeeklyMinutes: Int,
    /** Zu planende Stunden pro Woche des Anteils (mit Faktor; ohne Faktor gleich genehmigt). */
    val plannedWeeklyMinutes: Int
)

data class EmployeeAllocationResponse(
    val institutionId: Long,
    val institutionName: String,
    val factor: AllocationFactorResponse,
    /** Kontingent der Person in diesem Bereich heute, Wochenminuten. */
    val contingentWeeklyMinutes: Int,
    /** Heute übernommene genehmigte Stunden pro Woche (nur laufende Pläne). */
    val allocatedApprovedWeeklyMinutes: Int,
    /** Heute zu planende Stunden pro Woche (mit Faktor; ohne Faktor gleich genehmigt). */
    val allocatedPlannedWeeklyMinutes: Int,
    /** Kontingent minus zu planende (mit Faktor) bzw. genehmigte Stunden; negativ = überschritten. */
    val differenceWeeklyMinutes: Int,
    val status: AllocationEmployeeStatus,
    val plans: List<EmployeeAllocationPlanResponse>
)

sealed class EmployeeAllocationResult {
    data class Success(val institutions: List<EmployeeAllocationResponse>) : EmployeeAllocationResult()
    data object EmployeeNotFound : EmployeeAllocationResult()
    data object Forbidden : EmployeeAllocationResult()
}
