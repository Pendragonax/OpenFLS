package de.vinz.openfls.domains.clients.dto

sealed class ClientProjectionResult {
    data class Success(val response: ClientProjectionResponse) : ClientProjectionResult()
    data object NotFound : ClientProjectionResult()
    data object Forbidden : ClientProjectionResult()
}
