package de.vinz.openfls.domains.allocations.dto

sealed class AllocationSaveResult {
    data class Success(val allocationSet: AllocationSetResponse) : AllocationSaveResult()
    data object PlanNotFound : AllocationSaveResult()
    data object Forbidden : AllocationSaveResult()

    /** Zuteilungen sind für den Bereich ausgeschaltet. */
    data object Disabled : AllocationSaveResult()

    /** Plan bereits beendet oder Klient:in archiviert. */
    data object PlanNotEditable : AllocationSaveResult()
    data object DateOutsidePlan : AllocationSaveResult()

    /** Ein Anteil liegt außerhalb von 1 bis 100. */
    data object InvalidPercent : AllocationSaveResult()
    data object DuplicateEmployee : AllocationSaveResult()
    data class SumNot100(val sum: Int) : AllocationSaveResult()

    /** Archiviert, unbekannt oder ohne heute oder später gültiges Kontingent in diesem Bereich. */
    data class EmployeeNotEligible(val employeeIds: List<Long>) : AllocationSaveResult()
}
