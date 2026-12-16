package de.vinz.openfls.domains.institutions.dto

sealed class InstitutionAllocationSettingsUpdateResult {
    data class Success(val settings: InstitutionAllocationSettingsResponse) : InstitutionAllocationSettingsUpdateResult()
    data object NotFound : InstitutionAllocationSettingsUpdateResult()

    /** Geplante Urlaubs- und Krankheitstage ergeben zusammen nicht weniger als die Arbeitstage des Jahres. */
    data class TooManyAbsenceDays(val workdays: Int) : InstitutionAllocationSettingsUpdateResult()
}
