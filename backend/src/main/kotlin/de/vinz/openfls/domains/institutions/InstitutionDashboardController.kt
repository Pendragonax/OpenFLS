package de.vinz.openfls.domains.institutions

import de.vinz.openfls.common.web.ExceptionResponseService
import de.vinz.openfls.common.web.PerformanceLoggingService
import de.vinz.openfls.domains.institutions.dto.InstitutionDashboardResult
import de.vinz.openfls.domains.institutions.service.InstitutionDashboardService
import org.slf4j.Logger
import org.slf4j.LoggerFactory
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController

/** Lesender Endpunkt des Bereichs-Hubs; nur für die Leitung des jeweiligen Bereichs und Admins. */
@RestController
@RequestMapping("/institution_dashboards")
class InstitutionDashboardController(
    private val institutionDashboardService: InstitutionDashboardService,
    private val performanceLoggingService: PerformanceLoggingService
) {

    private val logger: Logger = LoggerFactory.getLogger(InstitutionDashboardController::class.java)

    @GetMapping("institution/{institutionId}")
    fun getDashboard(@PathVariable institutionId: Long): Any {
        val startMs = System.currentTimeMillis()

        return try {
            when (val result = institutionDashboardService.getDashboard(institutionId)) {
                is InstitutionDashboardResult.Success -> ResponseEntity.ok(result.response)
                InstitutionDashboardResult.NotFound -> ResponseEntity("Bereich nicht gefunden", HttpStatus.NOT_FOUND)
                InstitutionDashboardResult.Forbidden ->
                    ResponseEntity("Keine Berechtigung für den Hub dieses Bereichs", HttpStatus.FORBIDDEN)
            }
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("getInstitutionDashboard", startMs, logger)
        }
    }
}
