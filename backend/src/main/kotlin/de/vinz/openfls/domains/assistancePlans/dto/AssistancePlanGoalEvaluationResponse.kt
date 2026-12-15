package de.vinz.openfls.domains.assistancePlans.dto

import java.time.LocalDate

/** Letzte Evaluation eines Ziels: nur Datum und Tage seit dann (ohne Inhalt). */
data class AssistancePlanGoalEvaluationResponse(val date: LocalDate, val daysSince: Long)
