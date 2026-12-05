package de.vinz.openfls.domains.documents.dto

sealed class CrisisPlanReviewResult {
    data class Success(val response: CrisisPlanResponse) : CrisisPlanReviewResult()
    data object NotFound : CrisisPlanReviewResult()
    data object ClientArchived : CrisisPlanReviewResult()
}
