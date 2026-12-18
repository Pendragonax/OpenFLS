package de.vinz.openfls.domains.plannedServices.dto

import java.time.LocalDate

sealed class PlannedServiceReactivateResult {
    data class Success(val response: PlannedServiceScopeResponse) : PlannedServiceReactivateResult()
    data object NotFound : PlannedServiceReactivateResult()
    data object Forbidden : PlannedServiceReactivateResult()
    data object ClientArchived : PlannedServiceReactivateResult()
    /** Nur bei Geltungsbereich „dieser“: der Termin ist nicht abgesagt. */
    data object NotCancelled : PlannedServiceReactivateResult()
    data class Overlap(val dates: List<LocalDate>) : PlannedServiceReactivateResult()
}
