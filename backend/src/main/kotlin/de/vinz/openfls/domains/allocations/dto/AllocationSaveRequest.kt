package de.vinz.openfls.domains.allocations.dto

import jakarta.validation.Valid
import jakarta.validation.constraints.NotNull
import java.time.LocalDate

/** Neuer Zuteilungsstand eines Hilfeplans: gilt ab [validFrom]; ein Stand mit gleichem Datum wird ersetzt. */
data class AllocationSaveRequest(
    @field:NotNull
    val validFrom: LocalDate? = null,
    @field:Valid
    val shares: List<AllocationShareRequest> = emptyList()
)

data class AllocationShareRequest(
    val employeeId: Long = 0,
    /** Ganze Prozent, 1 bis 100. */
    val percent: Int = 0
)
