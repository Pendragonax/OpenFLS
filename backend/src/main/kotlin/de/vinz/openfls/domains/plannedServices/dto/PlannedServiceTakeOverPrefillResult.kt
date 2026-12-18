package de.vinz.openfls.domains.plannedServices.dto

sealed class PlannedServiceTakeOverPrefillResult {
    data class Success(val response: PlannedServiceTakeOverPrefillResponse) : PlannedServiceTakeOverPrefillResult()
    data object NotFound : PlannedServiceTakeOverPrefillResult()
    data object Forbidden : PlannedServiceTakeOverPrefillResult()
    data object AlreadyTakenOver : PlannedServiceTakeOverPrefillResult()
    data object Cancelled : PlannedServiceTakeOverPrefillResult()
}
