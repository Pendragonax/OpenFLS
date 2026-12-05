package de.vinz.openfls.domains.assistancePlans

import de.vinz.openfls.common.web.ExceptionResponseService
import de.vinz.openfls.common.web.PerformanceLoggingService
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanGoalActivityResult
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanGoalActivityService
import de.vinz.openfls.domains.permissions.service.AccessService
import org.slf4j.Logger
import org.slf4j.LoggerFactory
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController

@RestController
@RequestMapping("/assistance_plans")
class AssistancePlanGoalActivityController(
    private val assistancePlanGoalActivityService: AssistancePlanGoalActivityService,
    private val accessService: AccessService,
    private val performanceLoggingService: PerformanceLoggingService
) {
    private val logger: Logger = LoggerFactory.getLogger(AssistancePlanGoalActivityController::class.java)

    @GetMapping("{id}/goal_activity")
    fun getGoalActivity(@PathVariable id: Long): Any {
        val startMs = System.currentTimeMillis()

        return try {
            when (
                val result = assistancePlanGoalActivityService.getGoalActivityByAssistancePlanId(
                    assistancePlanId = id,
                    employeeId = accessService.getId(),
                    readableInstitutionIds = accessService.getReadRightsInstitutionIds(),
                    isAdmin = accessService.isAdmin()
                )
            ) {
                is AssistancePlanGoalActivityResult.Success -> ResponseEntity.ok(result.response)
                AssistancePlanGoalActivityResult.NotFound -> ResponseEntity.status(HttpStatus.NOT_FOUND).body("assistance plan not found")
            }
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("getGoalActivity", startMs, logger)
        }
    }
}
