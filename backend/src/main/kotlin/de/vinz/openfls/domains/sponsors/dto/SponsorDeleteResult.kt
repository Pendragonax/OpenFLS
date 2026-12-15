package de.vinz.openfls.domains.sponsors.dto

sealed class SponsorDeleteResult {
    data class Success(val response: SponsorWithUnprofessionalsResponse) : SponsorDeleteResult()
    data object NotFound : SponsorDeleteResult()

    /** Abhängige Daten verhindern das Löschen (Bezeichnung → Anzahl). */
    data class InUse(val usages: Map<String, Long>) : SponsorDeleteResult()
}
