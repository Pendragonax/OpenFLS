package de.vinz.openfls.domains.documents.dto

sealed class CrisisPlanDeleteResult {
    data class Success(val response: CrisisPlanResponse) : CrisisPlanDeleteResult()
    data object NotFound : CrisisPlanDeleteResult()
    data object ClientArchived : CrisisPlanDeleteResult()
}
