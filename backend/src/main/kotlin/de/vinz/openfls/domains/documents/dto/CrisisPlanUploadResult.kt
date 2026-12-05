package de.vinz.openfls.domains.documents.dto

sealed class CrisisPlanUploadResult {
    data class Success(val response: CrisisPlanResponse) : CrisisPlanUploadResult()
    data object ClientNotFound : CrisisPlanUploadResult()
    data object ClientArchived : CrisisPlanUploadResult()
    data object EmptyFile : CrisisPlanUploadResult()
    data object TooLarge : CrisisPlanUploadResult()
    data object NotPdf : CrisisPlanUploadResult()
    data object IssuedOnInFuture : CrisisPlanUploadResult()
}
