package de.vinz.openfls.domains.goalTimeEvaluations.service

import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimeEvaluationCsvMetric
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimeEvaluationCsvView
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimePeriodGranularity
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimePeriodsCsvResult
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimePeriodsResult
import org.springframework.stereotype.Service

/** CSV-Export der Stundentabelle je Zeitraum (Woche, Monat, Quartal) eines Hilfeplans für Stundentyp und Jahr. */
@Service
class GoalTimePeriodsExportService(private val goalTimePeriodEvaluationService: GoalTimePeriodEvaluationService) {

    fun getCsv(
        assistancePlanId: Long,
        hourTypeId: Long,
        year: Int,
        granularity: GoalTimePeriodGranularity,
        view: GoalTimeEvaluationCsvView,
        metric: GoalTimeEvaluationCsvMetric
    ): GoalTimePeriodsCsvResult =
        when (val result = goalTimePeriodEvaluationService.getByAssistancePlanIdAndHourTypeIdAndYear(assistancePlanId, hourTypeId, year, granularity)) {
            is GoalTimePeriodsResult.Success -> GoalTimePeriodsCsvResult.Success(
                fileName = "hilfeplan_${assistancePlanId}_stunden_${year}_${granularity.fileName}_${view.fileName}_${metric.fileName}.csv",
                csv = GoalTimePeriodsCsv.format(result.response, view, metric)
            )
            GoalTimePeriodsResult.AssistancePlanNotFound -> GoalTimePeriodsCsvResult.AssistancePlanNotFound
            GoalTimePeriodsResult.Forbidden -> GoalTimePeriodsCsvResult.Forbidden
            GoalTimePeriodsResult.NoGoalFoundForHourType -> GoalTimePeriodsCsvResult.NoGoalFoundForHourType
        }
}
