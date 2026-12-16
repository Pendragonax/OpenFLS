package de.vinz.openfls.domains.allocations.dto

import java.time.LocalDate

data class AllocationSetResponse(
    val assistancePlanId: Long,
    val validFrom: LocalDate,
    val shares: List<AllocationShareResponse>
)

data class AllocationShareResponse(
    val employeeId: Long,
    val employeeFirstName: String,
    val employeeLastName: String,
    val percent: Int
)
