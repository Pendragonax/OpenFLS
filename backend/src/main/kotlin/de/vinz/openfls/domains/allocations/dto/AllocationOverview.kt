package de.vinz.openfls.domains.allocations.dto

import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanPhase
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanHourMode
import de.vinz.openfls.domains.institutions.dto.InstitutionAllocationSettingsResponse
import java.time.LocalDate

enum class AllocationPlanStatus {
    /** Kein Zuteilungsstand für den Plan. */
    NONE,
    ASSIGNED,

    /** Ein Anteil liegt bei einer archivierten Person oder einer Person ohne gültiges Kontingent. */
    INVALID
}

enum class AllocationEmployeeStatus {
    OK,

    /** Kontingent übrig (Differenz ab der Schwelle). */
    FREE,

    /** Mehr zugeteilt als das Kontingent (Differenz ab der Schwelle). */
    OVER
}

/** Planungsfaktor eines Kalenderjahres. Ist [applied] false, gilt 1,0 und es zählen nur genehmigte Stunden. */
data class AllocationFactorResponse(
    val applied: Boolean,
    val year: Int,
    val factor: Double,
    val workdays: Int,
    val plannedAbsenceDays: Int
)

data class AllocationPlanRowResponse(
    val assistancePlanId: Long,
    val clientId: Long,
    val clientFirstname: String,
    val clientLastname: String,
    val start: LocalDate,
    val end: LocalDate,
    val phase: AssistancePlanPhase,
    val hourMode: AssistancePlanHourMode,
    val approvedWeeklyMinutes: Int,
    val plannedWeeklyMinutes: Int,
    val status: AllocationPlanStatus,
    /** Beginn des Stands, der heute (bzw. am Planbeginn) gilt. */
    val validFrom: LocalDate?,
    val shares: List<AllocationShareResponse>,
    /** Frühere, bereits abgelöste Stände (nach Beginn aufsteigend), damit sie bearbeitet werden können. */
    val earlier: List<AllocationSetResponse>,
    /** Spätere Stände, die erst nach dem aktuellen gelten. */
    val upcoming: List<AllocationSetResponse>,
    /** Nur bei beendeten Plänen: Personen mit Kontingent im Planzeitraum (für sie gilt nicht der heutige Stand der Mitarbeitenden). */
    val eligibleEmployees: List<AllocationEligibleEmployeeResponse>
)

data class AllocationEligibleEmployeeResponse(val employeeId: Long, val firstName: String, val lastName: String)

/** Stand heute, nur laufende Pläne; Wochenminuten. */
data class AllocationEmployeeRowResponse(
    val employeeId: Long,
    val firstName: String,
    val lastName: String,
    val archived: Boolean,
    val contingentWeeklyMinutes: Int,
    val allocatedApprovedWeeklyMinutes: Int,
    val allocatedPlannedWeeklyMinutes: Int,
    /** Kontingent minus zugeteilte Stunden (zu planende, sonst genehmigte); negativ = überschritten. */
    val differenceWeeklyMinutes: Int,
    val status: AllocationEmployeeStatus
)

data class AllocationSummaryResponse(
    val plansWithoutAllocation: Int,
    val plansInvalid: Int,
    val employeesFree: Int,
    val employeesOver: Int,
    val approvedWeeklyMinutes: Int,
    val plannedWeeklyMinutes: Int,
    val contingentWeeklyMinutes: Int,
    /** Zugeteilt in der Vergleichsbasis (zu planende Stunden, ohne Faktor genehmigte). */
    val allocatedWeeklyMinutes: Int,
    /** Vergleichsbasis der Pläne ohne Zuteilung. */
    val unallocatedWeeklyMinutes: Int
)

data class AllocationOverviewResponse(
    val institutionId: Long,
    val settings: InstitutionAllocationSettingsResponse,
    val factor: AllocationFactorResponse,
    val plans: List<AllocationPlanRowResponse>,
    val employees: List<AllocationEmployeeRowResponse>,
    val summary: AllocationSummaryResponse
)

sealed class AllocationOverviewResult {
    data class Success(val overview: AllocationOverviewResponse) : AllocationOverviewResult()
    data object InstitutionNotFound : AllocationOverviewResult()
    data object Forbidden : AllocationOverviewResult()
    data object Disabled : AllocationOverviewResult()
}
