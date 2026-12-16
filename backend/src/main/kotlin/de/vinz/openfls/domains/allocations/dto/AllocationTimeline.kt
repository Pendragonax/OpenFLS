package de.vinz.openfls.domains.allocations.dto

import java.time.LocalDate

enum class AllocationGranularity { WEEK, MONTH, QUARTER, YEAR }

/** Summen in Minuten für einen Zeitraum (Arbeitstage), alle Zahlen vom heutigen Datenstand aus gerechnet, ohne Planungsfaktor. */
data class AllocationTimelinePeriodResponse(
    val start: LocalDate,
    val end: LocalDate,
    /** Genehmigte Stunden der Hilfepläne. */
    val approvedMinutes: Int,
    /** Kontingent nach Abwesenheit: eingetragene Tage bis heute, danach die noch offenen geplanten Tage. */
    val contingentMinutes: Int,
    /** Zugeteilte genehmigte Stunden. */
    val allocatedMinutes: Int
)

data class AllocationTimelineResponse(
    val granularity: AllocationGranularity,
    val periods: List<AllocationTimelinePeriodResponse>
)

sealed class AllocationTimelineResult {
    data class Success(val timeline: AllocationTimelineResponse) : AllocationTimelineResult()
    data object InstitutionNotFound : AllocationTimelineResult()
    data object Forbidden : AllocationTimelineResult()
    data object Disabled : AllocationTimelineResult()
    data object InvalidRange : AllocationTimelineResult()
}
