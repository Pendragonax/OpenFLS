package de.vinz.openfls.domains.institutions.dto

sealed class InstitutionDashboardResult {
    data class Success(val response: InstitutionDashboardResponse) : InstitutionDashboardResult()
    data object NotFound : InstitutionDashboardResult()
    /** Nur die Leitung des Bereichs und Admins dürfen den Hub abrufen. */
    data object Forbidden : InstitutionDashboardResult()
}
