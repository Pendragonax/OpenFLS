package de.vinz.openfls.domains.plannedServices.dto

sealed class PlannedServiceCancelResult {
    data class Success(val response: PlannedServiceScopeResponse) : PlannedServiceCancelResult()
    data object NotFound : PlannedServiceCancelResult()
    data object Forbidden : PlannedServiceCancelResult()
    data object ClientArchived : PlannedServiceCancelResult()
    /** Nur bei Geltungsbereich „dieser“: der Termin ist übernommen oder schon abgesagt. */
    data object NotCancellable : PlannedServiceCancelResult()
}
