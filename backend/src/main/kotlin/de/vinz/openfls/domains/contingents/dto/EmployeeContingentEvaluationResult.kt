package de.vinz.openfls.domains.contingents.dto

sealed class EmployeeContingentEvaluationResult {
    data class Success(val response: EmployeeContingentEvaluationDetailResponse) : EmployeeContingentEvaluationResult()

    /** Die Person hat in diesem Bereich und Jahr kein (sichtbares) Kontingent. */
    data object NotFound : EmployeeContingentEvaluationResult()
}
