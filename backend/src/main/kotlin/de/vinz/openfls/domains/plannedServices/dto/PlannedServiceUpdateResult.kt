package de.vinz.openfls.domains.plannedServices.dto

import java.time.LocalDate

sealed class PlannedServiceUpdateResult {
    data class Success(val response: PlannedServiceSeriesResponse) : PlannedServiceUpdateResult()
    data object NotFound : PlannedServiceUpdateResult()
    data object Forbidden : PlannedServiceUpdateResult()
    data object ClientArchived : PlannedServiceUpdateResult()
    /** Nur bei Geltungsbereich „dieser“: übernommene oder abgesagte Termine sind nicht änderbar. */
    data object NotEditable : PlannedServiceUpdateResult()
    data object HourTypeNotFound : PlannedServiceUpdateResult()
    data object HourTypeNotInAssistancePlan : PlannedServiceUpdateResult()
    data object EmployeeNotFound : PlannedServiceUpdateResult()
    data object EmployeeWithoutWriteRight : PlannedServiceUpdateResult()
    data object GoalNotFound : PlannedServiceUpdateResult()
    data object CategoryNotFound : PlannedServiceUpdateResult()
    data object InvalidTimeRange : PlannedServiceUpdateResult()
    data object InvalidSeries : PlannedServiceUpdateResult()
    data object OutsideAssistancePlan : PlannedServiceUpdateResult()
    data class TooManyOccurrences(val max: Int) : PlannedServiceUpdateResult()
    data class Overlap(val dates: List<LocalDate>) : PlannedServiceUpdateResult()
}
