package de.vinz.openfls.domains.allocations.dto

import java.time.LocalDate

enum class AllocationCoverageStatus {
    OK,

    /** Geleistet plus offen Geplantes liegt um mindestens die Schwelle unter dem Soll. */
    UNDER,

    /** Geleistet plus offen Geplantes liegt um mindestens die Schwelle über dem Soll. */
    OVER
}

/**
 * Wochenplanung eines Anteils: Soll (zu planende Stunden mit Anteil, gekürzt um Abwesenheit, Feiertage und Planzeitraum), Geleistet,
 * offen Geplantes (nur Zuweisung an die Person, ab jetzt) und die Differenz; alles in Minuten.
 */
data class AllocationCoverageShareResponse(
    val employeeId: Long,
    val firstName: String,
    val lastName: String,
    val percent: Int,
    val targetMinutes: Int,
    val doneMinutes: Int,
    val openMinutes: Int,
    /** Offene Termine ohne Uhrzeit: Sie haben keine Dauer und zählen nicht in [openMinutes]. */
    val openWithoutTimeCount: Int,
    /** Geleistet plus offen minus Soll. */
    val differenceMinutes: Int,
    val status: AllocationCoverageStatus
)

/** Wochenplanung eines Hilfeplans über alle Personen, inklusive Leistungen und Termine von Personen ohne Anteil und nicht zugewiesener Termine. */
data class AllocationCoveragePlanResponse(
    val assistancePlanId: Long,
    val clientId: Long,
    val clientFirstname: String,
    val clientLastname: String,
    val start: LocalDate,
    val end: LocalDate,
    val targetMinutes: Int,
    val doneMinutes: Int,
    val openMinutes: Int,
    /** Davon keiner Person zugewiesen. */
    val unassignedOpenMinutes: Int,
    val openWithoutTimeCount: Int,
    val differenceMinutes: Int,
    val status: AllocationCoverageStatus,
    val shares: List<AllocationCoverageShareResponse>
)

data class AllocationCoverageResponse(
    val institutionId: Long,
    val weekStart: LocalDate,
    val weekEnd: LocalDate,
    val thresholdMinutes: Int,
    val plans: List<AllocationCoveragePlanResponse>
)

/** Eigener Anteil an einem Hilfeplan in der Woche (nie die Anteile anderer). */
data class EmployeeCoveragePlanResponse(
    val assistancePlanId: Long,
    val clientId: Long,
    val clientFirstname: String,
    val clientLastname: String,
    val start: LocalDate,
    val end: LocalDate,
    val percent: Int,
    val targetMinutes: Int,
    val doneMinutes: Int,
    val openMinutes: Int,
    val openWithoutTimeCount: Int,
    val differenceMinutes: Int,
    val status: AllocationCoverageStatus
)

data class EmployeeCoverageResponse(
    val institutionId: Long,
    val institutionName: String,
    val weekStart: LocalDate,
    val weekEnd: LocalDate,
    val thresholdMinutes: Int,
    val plans: List<EmployeeCoveragePlanResponse>
)

sealed class AllocationCoverageResult {
    data class Success(val coverage: AllocationCoverageResponse) : AllocationCoverageResult()
    data object InstitutionNotFound : AllocationCoverageResult()
    data object Forbidden : AllocationCoverageResult()
    data object Disabled : AllocationCoverageResult()
}

sealed class EmployeeCoverageResult {
    data class Success(val institutions: List<EmployeeCoverageResponse>) : EmployeeCoverageResult()
    data object EmployeeNotFound : EmployeeCoverageResult()
    data object Forbidden : EmployeeCoverageResult()
}
