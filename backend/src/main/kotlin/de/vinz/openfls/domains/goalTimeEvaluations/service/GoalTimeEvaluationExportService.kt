package de.vinz.openfls.domains.goalTimeEvaluations.service

import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimeEvaluationCsvMetric
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimeEvaluationCsvResult
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimeEvaluationCsvView
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimeEvaluationResult
import org.springframework.stereotype.Service

/** CSV-Export der Stundentabelle (Zeitauswertung) eines Hilfeplans für Stundentyp und Jahr. */
@Service
class GoalTimeEvaluationExportService(private val goalTimeEvaluationService: GoalTimeEvaluationService) {

    fun getCsv(
        assistancePlanId: Long,
        hourTypeId: Long,
        year: Int,
        view: GoalTimeEvaluationCsvView,
        metric: GoalTimeEvaluationCsvMetric
    ): GoalTimeEvaluationCsvResult =
        when (val result = goalTimeEvaluationService.getByAssistancePlanIdAndHourTypeIdAndYear(assistancePlanId, hourTypeId, year)) {
            is GoalTimeEvaluationResult.Success -> GoalTimeEvaluationCsvResult.Success(
                fileName = "hilfeplan_${assistancePlanId}_stunden_${year}_${view.fileName}_${metric.fileName}.csv",
                csv = GoalTimeEvaluationCsv.format(result.response, view, metric)
            )
            GoalTimeEvaluationResult.AssistancePlanNotFound -> GoalTimeEvaluationCsvResult.AssistancePlanNotFound
            GoalTimeEvaluationResult.Forbidden -> GoalTimeEvaluationCsvResult.Forbidden
            GoalTimeEvaluationResult.NoGoalFoundForHourType -> GoalTimeEvaluationCsvResult.NoGoalFoundForHourType
        }
}
