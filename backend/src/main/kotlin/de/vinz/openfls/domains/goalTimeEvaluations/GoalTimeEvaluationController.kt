package de.vinz.openfls.domains.goalTimeEvaluations

import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimeEvaluationCsvMetric
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimeEvaluationCsvResult
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimeEvaluationCsvView
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimeEvaluationResult
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimePeriodGranularity
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimePeriodsCsvResult
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimePeriodsResult
import de.vinz.openfls.domains.goalTimeEvaluations.service.GoalTimePeriodEvaluationService
import de.vinz.openfls.domains.goalTimeEvaluations.service.GoalTimePeriodsExportService
import de.vinz.openfls.domains.goalTimeEvaluations.service.GoalTimeEvaluationExportService
import de.vinz.openfls.domains.goalTimeEvaluations.service.GoalTimeEvaluationService
import de.vinz.openfls.logging.StructuredLog
import de.vinz.openfls.common.web.ExceptionResponseService
import de.vinz.openfls.common.web.PerformanceLoggingService
import org.slf4j.Logger
import org.slf4j.LoggerFactory
import org.springframework.http.ContentDisposition
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.*

@RestController
@RequestMapping("/goal_evaluation")
class GoalTimeEvaluationController(
        private val goalTimeEvaluationService: GoalTimeEvaluationService,
        private val goalTimeEvaluationExportService: GoalTimeEvaluationExportService,
        private val goalTimePeriodEvaluationService: GoalTimePeriodEvaluationService,
        private val goalTimePeriodsExportService: GoalTimePeriodsExportService,
        private val performanceLoggingService: PerformanceLoggingService
) {
    private val logger: Logger = LoggerFactory.getLogger(GoalTimeEvaluationController::class.java)

    @GetMapping("{assistancePlanId}/{hourTypeId}/{year}")
    fun getByAssistancePlanIdAndHourTypeIdAndYear(@PathVariable assistancePlanId: Long,
                                                  @PathVariable hourTypeId: Long,
                                                  @PathVariable year: Int): Any {
        val startMs = System.currentTimeMillis()

        return try {
            when (val result = goalTimeEvaluationService
                    .getByAssistancePlanIdAndHourTypeIdAndYear(assistancePlanId, hourTypeId, year)) {
                is GoalTimeEvaluationResult.Success -> ResponseEntity.ok(result.response)
                GoalTimeEvaluationResult.AssistancePlanNotFound -> assistancePlanNotFound(assistancePlanId)
                GoalTimeEvaluationResult.Forbidden -> forbidden()
                GoalTimeEvaluationResult.NoGoalFoundForHourType -> noGoalFoundForHourType(hourTypeId)
            }
        } catch (ex: Exception) {
            StructuredLog.error(logger, "goalTimeEvaluation.read.failed", ex)
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("getByAssistancePlanIdAndHourTypeIdAndYear", startMs, logger)
        }
    }

    @GetMapping("{assistancePlanId}/{hourTypeId}/{year}/csv")
    fun getCsvByAssistancePlanIdAndHourTypeIdAndYear(@PathVariable assistancePlanId: Long,
                                                     @PathVariable hourTypeId: Long,
                                                     @PathVariable year: Int,
                                                     @RequestParam view: GoalTimeEvaluationCsvView,
                                                     @RequestParam metric: GoalTimeEvaluationCsvMetric): Any {
        val startMs = System.currentTimeMillis()

        return try {
            when (val result = goalTimeEvaluationExportService
                    .getCsv(assistancePlanId, hourTypeId, year, view, metric)) {
                is GoalTimeEvaluationCsvResult.Success -> ResponseEntity.ok()
                        .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(result.fileName).build().toString())
                        .contentType(MediaType("text", "csv", Charsets.UTF_8))
                        .body(CSV_BOM + result.csv)
                GoalTimeEvaluationCsvResult.AssistancePlanNotFound -> assistancePlanNotFound(assistancePlanId)
                GoalTimeEvaluationCsvResult.Forbidden -> forbidden()
                GoalTimeEvaluationCsvResult.NoGoalFoundForHourType -> noGoalFoundForHourType(hourTypeId)
            }
        } catch (ex: Exception) {
            StructuredLog.error(logger, "goalTimeEvaluation.csv.failed", ex)
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("getCsvByAssistancePlanIdAndHourTypeIdAndYear", startMs, logger)
        }
    }

    @GetMapping("{assistancePlanId}/{hourTypeId}/{year}/periods")
    fun getPeriodsByAssistancePlanIdAndHourTypeIdAndYear(@PathVariable assistancePlanId: Long,
                                                         @PathVariable hourTypeId: Long,
                                                         @PathVariable year: Int,
                                                         @RequestParam granularity: GoalTimePeriodGranularity): Any {
        val startMs = System.currentTimeMillis()

        return try {
            when (val result = goalTimePeriodEvaluationService
                    .getByAssistancePlanIdAndHourTypeIdAndYear(assistancePlanId, hourTypeId, year, granularity)) {
                is GoalTimePeriodsResult.Success -> ResponseEntity.ok(result.response)
                GoalTimePeriodsResult.AssistancePlanNotFound -> assistancePlanNotFound(assistancePlanId)
                GoalTimePeriodsResult.Forbidden -> forbidden()
                GoalTimePeriodsResult.NoGoalFoundForHourType -> noGoalFoundForHourType(hourTypeId)
            }
        } catch (ex: Exception) {
            StructuredLog.error(logger, "goalTimeEvaluation.periods.failed", ex)
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("getPeriodsByAssistancePlanIdAndHourTypeIdAndYear", startMs, logger)
        }
    }

    @GetMapping("{assistancePlanId}/{hourTypeId}/{year}/periods/csv")
    fun getPeriodsCsvByAssistancePlanIdAndHourTypeIdAndYear(@PathVariable assistancePlanId: Long,
                                                            @PathVariable hourTypeId: Long,
                                                            @PathVariable year: Int,
                                                            @RequestParam granularity: GoalTimePeriodGranularity,
                                                            @RequestParam view: GoalTimeEvaluationCsvView,
                                                            @RequestParam metric: GoalTimeEvaluationCsvMetric): Any {
        val startMs = System.currentTimeMillis()

        return try {
            when (val result = goalTimePeriodsExportService
                    .getCsv(assistancePlanId, hourTypeId, year, granularity, view, metric)) {
                is GoalTimePeriodsCsvResult.Success -> ResponseEntity.ok()
                        .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(result.fileName).build().toString())
                        .contentType(MediaType("text", "csv", Charsets.UTF_8))
                        .body(CSV_BOM + result.csv)
                GoalTimePeriodsCsvResult.AssistancePlanNotFound -> assistancePlanNotFound(assistancePlanId)
                GoalTimePeriodsCsvResult.Forbidden -> forbidden()
                GoalTimePeriodsCsvResult.NoGoalFoundForHourType -> noGoalFoundForHourType(hourTypeId)
            }
        } catch (ex: Exception) {
            StructuredLog.error(logger, "goalTimeEvaluation.periodsCsv.failed", ex)
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("getPeriodsCsvByAssistancePlanIdAndHourTypeIdAndYear", startMs, logger)
        }
    }

    private fun assistancePlanNotFound(id: Long): ResponseEntity<String> =
        ResponseEntity.status(HttpStatus.NOT_FOUND).body("assistance plan with id $id not found")

    private fun forbidden(): ResponseEntity<String> =
        ResponseEntity.status(HttpStatus.FORBIDDEN).body("no permission to read the hour evaluation of this assistance plan")

    private fun noGoalFoundForHourType(hourTypeId: Long): ResponseEntity<String> =
        ResponseEntity.status(HttpStatus.BAD_REQUEST)
            .body("no matching goal found by the given hourType [id = $hourTypeId]")
}

/** Byte-Order-Mark, damit Excel die Umlaute der CSV-Datei richtig liest. */
private const val CSV_BOM = "\uFEFF"
