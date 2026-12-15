package de.vinz.openfls.domains.evaluations.dto

import java.time.LocalDate

/** Datum der jüngsten Evaluation eines Ziels (bewusst ohne Inhalt). */
data class GoalEvaluationDto(val goalId: Long, val date: LocalDate)
