package de.vinz.openfls.domains.plannedServices.dto

sealed class PlannedServiceGetResult {
    data class Success(val response: PlannedServiceDetailResponse) : PlannedServiceGetResult()
    data object NotFound : PlannedServiceGetResult()
    data object Forbidden : PlannedServiceGetResult()
}
