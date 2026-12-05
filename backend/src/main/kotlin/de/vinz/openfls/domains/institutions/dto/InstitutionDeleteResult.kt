package de.vinz.openfls.domains.institutions.dto

sealed class InstitutionDeleteResult {
    data class Success(val response: InstitutionWithPermissionsResponse) : InstitutionDeleteResult()
    data object NotFound : InstitutionDeleteResult()

    /** Abhängige Daten verhindern das Löschen (Bezeichnung → Anzahl). */
    data class InUse(val usages: Map<String, Long>) : InstitutionDeleteResult()
}
