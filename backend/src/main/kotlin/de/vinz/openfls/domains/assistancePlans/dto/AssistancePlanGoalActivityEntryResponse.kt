package de.vinz.openfls.domains.assistancePlans.dto

import java.time.LocalDate

/** Ziel eines Hilfeplans: in wie vielen sichtbaren Leistungen es vorkam und die letzte Evaluation. */
data class AssistancePlanGoalActivityEntryResponse(
    val id: Long,
    val serviceCount: Long,
    val lastServiceDate: LocalDate?,
    val lastEvaluation: AssistancePlanGoalEvaluationResponse?
)
