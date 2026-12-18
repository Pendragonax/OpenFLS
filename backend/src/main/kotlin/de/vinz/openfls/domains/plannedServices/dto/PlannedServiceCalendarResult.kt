package de.vinz.openfls.domains.plannedServices.dto

sealed class PlannedServiceCalendarResult {
    data class Success(val response: PlannedServiceCalendarResponse) : PlannedServiceCalendarResult()
    data object NotFound : PlannedServiceCalendarResult()
    data object Forbidden : PlannedServiceCalendarResult()
}
