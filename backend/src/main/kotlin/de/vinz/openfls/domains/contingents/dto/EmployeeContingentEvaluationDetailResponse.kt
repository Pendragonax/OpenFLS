package de.vinz.openfls.domains.contingents.dto

/**
 * Auswertung einer Mitarbeiter:in in einem Bereich und Jahr. Die Soll-Minuten bis heute (Monat bzw. Jahr)
 * gibt es nur für das laufende Jahr, sonst sind sie `null`.
 */
data class EmployeeContingentEvaluationDetailResponse(
    val institutionId: Long,
    val year: Int,
    val month: Int,
    val evaluation: EmployeeContingentEvaluationResponse,
    val expectedMinutesMonth: Int?,
    val expectedMinutesYear: Int?
)
