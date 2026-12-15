package de.vinz.openfls.domains.assistancePlans

import de.vinz.openfls.common.web.ExceptionResponseService
import de.vinz.openfls.common.web.PerformanceLoggingService
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanSettingsUpdateRequest
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanSettingsUpdateResult
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanSettingsService
import de.vinz.openfls.domains.permissions.service.AccessService
import jakarta.validation.Valid
import org.slf4j.Logger
import org.slf4j.LoggerFactory
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController

@RestController
@RequestMapping("/assistance_plan_settings")
class AssistancePlanSettingsController(
    private val settingsService: AssistancePlanSettingsService,
    private val accessService: AccessService,
    private val performanceLoggingService: PerformanceLoggingService
) {

    private val logger: Logger = LoggerFactory.getLogger(AssistancePlanSettingsController::class.java)

    @GetMapping
    fun get(): Any {
        // performance
        val startMs = System.currentTimeMillis()

        if (!accessService.isAdmin())
            return forbidden("no permission to read assistance plan settings")

        return try {
            ResponseEntity.ok(settingsService.get())
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("get", startMs, logger)
        }
    }

    @PutMapping
    fun update(@Valid @RequestBody request: AssistancePlanSettingsUpdateRequest): Any {
        // performance
        val startMs = System.currentTimeMillis()

        if (!accessService.isAdmin())
            return forbidden("no permission to update assistance plan settings")

        return try {
            when (val result = settingsService.update(request)) {
                is AssistancePlanSettingsUpdateResult.Success -> ResponseEntity.ok(result.response)
                is AssistancePlanSettingsUpdateResult.InvalidRange -> ResponseEntity.badRequest().body(result.message)
            }
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("update", startMs, logger)
        }
    }

    private fun forbidden(message: String): ResponseEntity<String> =
        ResponseEntity.status(HttpStatus.FORBIDDEN).body(message)
}
