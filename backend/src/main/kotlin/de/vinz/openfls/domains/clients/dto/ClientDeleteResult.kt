package de.vinz.openfls.domains.clients.dto

sealed class ClientDeleteResult {
    data class Success(val response: ClientDetailResponse) : ClientDeleteResult()
    data object NotFound : ClientDeleteResult()
    data object Archived : ClientDeleteResult()

    /** Abhängige Daten verhindern das Löschen (Bezeichnung → Anzahl). */
    data class InUse(val usages: Map<String, Long>) : ClientDeleteResult()
}
