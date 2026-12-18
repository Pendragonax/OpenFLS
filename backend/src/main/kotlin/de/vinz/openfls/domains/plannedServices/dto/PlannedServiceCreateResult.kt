package de.vinz.openfls.domains.plannedServices.dto

import java.time.LocalDate

sealed class PlannedServiceCreateResult {
    data class Success(val response: PlannedServiceSeriesResponse) : PlannedServiceCreateResult()
    data object Forbidden : PlannedServiceCreateResult()
    data object AssistancePlanNotFound : PlannedServiceCreateResult()
    data object ClientArchived : PlannedServiceCreateResult()
    data object HourTypeNotFound : PlannedServiceCreateResult()
    data object HourTypeNotInAssistancePlan : PlannedServiceCreateResult()
    data object EmployeeNotFound : PlannedServiceCreateResult()
    data object EmployeeWithoutWriteRight : PlannedServiceCreateResult()
    data object GoalNotFound : PlannedServiceCreateResult()
    data object CategoryNotFound : PlannedServiceCreateResult()
    data object InvalidTimeRange : PlannedServiceCreateResult()
    data object InvalidSeries : PlannedServiceCreateResult()
    data object OutsideAssistancePlan : PlannedServiceCreateResult()
    data class TooManyOccurrences(val max: Int) : PlannedServiceCreateResult()
    data class Overlap(val dates: List<LocalDate>) : PlannedServiceCreateResult()
}
