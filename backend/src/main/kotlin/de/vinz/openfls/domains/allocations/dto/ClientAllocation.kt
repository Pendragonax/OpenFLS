package de.vinz.openfls.domains.allocations.dto

import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanPhase
import java.time.LocalDate

/** Zuteilung eines laufenden oder kommenden Hilfeplans einer Klient:in: alle Stände mit Anteilen; Stunden pro Woche des ganzen Plans. */
data class ClientAllocationPlanResponse(
    val assistancePlanId: Long,
    val institutionId: Long,
    val institutionName: String,
    val start: LocalDate,
    val end: LocalDate,
    val phase: AssistancePlanPhase,
    val factor: AllocationFactorResponse,
    val approvedWeeklyMinutes: Int,
    /** Zu planende Stunden pro Woche (mit Faktor; ohne Faktor gleich genehmigt). */
    val plannedWeeklyMinutes: Int,
    /** Beginn des Stands, der heute (bzw. am Planbeginn) gilt; null ohne Zuteilung. */
    val currentValidFrom: LocalDate?,
    /** Alle Stände nach Beginn aufsteigend. */
    val stands: List<AllocationSetResponse>
)

sealed class ClientAllocationResult {
    data class Success(val plans: List<ClientAllocationPlanResponse>) : ClientAllocationResult()
    data object Forbidden : ClientAllocationResult()
}
