package de.vinz.openfls.domains.allocations.dto

sealed class AllocationDeleteResult {
    data object Success : AllocationDeleteResult()
    data object PlanNotFound : AllocationDeleteResult()
    data object Forbidden : AllocationDeleteResult()

    /** Zuteilungen sind für den Bereich ausgeschaltet. */
    data object Disabled : AllocationDeleteResult()

    /** Plan bereits beendet oder Klient:in archiviert. */
    data object PlanNotEditable : AllocationDeleteResult()

    /** Es gibt keinen Stand mit diesem Beginn. */
    data object StandNotFound : AllocationDeleteResult()
}
