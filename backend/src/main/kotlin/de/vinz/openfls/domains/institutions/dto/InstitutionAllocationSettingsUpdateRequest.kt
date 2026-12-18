package de.vinz.openfls.domains.institutions.dto

import jakarta.validation.constraints.Max
import jakarta.validation.constraints.Min

data class InstitutionAllocationSettingsUpdateRequest(
    val enabled: Boolean = true,
    val factorEnabled: Boolean = true,
    @field:Min(0) @field:Max(366)
    val plannedVacationDays: Int = 30,
    @field:Min(0) @field:Max(366)
    val plannedSickDays: Int = 15,
    /** Wochenminuten. */
    @field:Min(0) @field:Max(6000)
    val thresholdMinutes: Int = 30,
    /** Wochenminuten. */
    @field:Min(0) @field:Max(6000)
    val coverageThresholdMinutes: Int = 30
)
