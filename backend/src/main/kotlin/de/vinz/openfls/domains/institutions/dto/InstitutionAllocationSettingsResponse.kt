package de.vinz.openfls.domains.institutions.dto

data class InstitutionAllocationSettingsResponse(
    val enabled: Boolean,
    val factorEnabled: Boolean,
    val plannedVacationDays: Int,
    val plannedSickDays: Int,
    val thresholdMinutes: Int,
    val coverageThresholdMinutes: Int
)
