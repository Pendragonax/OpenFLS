package de.vinz.openfls.domains.plannedServices.dto

import de.vinz.openfls.domains.services.dto.ServiceWithGoalsAndCategoriesResponse

sealed class PlannedServiceTakeOverResult {
    data class Success(val response: ServiceWithGoalsAndCategoriesResponse) : PlannedServiceTakeOverResult()
    data object NotFound : PlannedServiceTakeOverResult()
    data object Forbidden : PlannedServiceTakeOverResult()
    data object AlreadyTakenOver : PlannedServiceTakeOverResult()
    data object Cancelled : PlannedServiceTakeOverResult()
    data object ClientArchived : PlannedServiceTakeOverResult()
    data object InvalidTimeRange : PlannedServiceTakeOverResult()
    /** Stundentyp, Ziel oder Kategorie der Leistung existiert nicht. */
    data class ReferenceNotFound(val message: String) : PlannedServiceTakeOverResult()
}
