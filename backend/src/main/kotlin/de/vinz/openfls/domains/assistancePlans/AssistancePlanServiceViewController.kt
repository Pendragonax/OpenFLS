package de.vinz.openfls.domains.assistancePlans

import de.vinz.openfls.common.web.ExceptionResponseService
import de.vinz.openfls.common.web.PerformanceLoggingService
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanServiceViewResult
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanServiceViewType
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanServiceViewService
import de.vinz.openfls.domains.permissions.service.AccessService
import org.slf4j.Logger
import org.slf4j.LoggerFactory
import org.springframework.http.ContentDisposition
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController

@RestController
@RequestMapping("/assistance_plans")
class AssistancePlanServiceViewController(
    private val assistancePlanServiceViewService: AssistancePlanServiceViewService,
    private val accessService: AccessService,
    private val performanceLoggingService: PerformanceLoggingService
) {
    private val logger: Logger = LoggerFactory.getLogger(AssistancePlanServiceViewController::class.java)

    @GetMapping("{id}/service_view")
    fun getServiceView(
        @PathVariable id: Long,
        @RequestParam type: AssistancePlanServiceViewType,
        @RequestParam year: Int,
        @RequestParam month: Int
    ): Any {
        val startMs = System.currentTimeMillis()

        return try {
            when (
                val result = assistancePlanServiceViewService.getServiceView(
                    assistancePlanId = id,
                    type = type,
                    year = year,
                    month = month,
                    employeeId = accessService.getId(),
                    readableInstitutionIds = accessService.getReadRightsInstitutionIds(),
                    isAdmin = accessService.isAdmin()
                )
            ) {
                is AssistancePlanServiceViewResult.Success -> ResponseEntity.ok()
                    .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(
                        "hilfeplan_${id}_${type.fileName}_${year}-${month.toString().padStart(2, '0')}.csv").build().toString())
                    .contentType(MediaType("text", "csv", Charsets.UTF_8))
                    .body(CSV_BOM + result.csv)
                AssistancePlanServiceViewResult.Empty -> ResponseEntity.noContent().build<Void>()
                AssistancePlanServiceViewResult.NotFound ->
                    ResponseEntity.status(HttpStatus.NOT_FOUND).body("assistance plan not found")
                AssistancePlanServiceViewResult.InvalidMonth ->
                    ResponseEntity.badRequest().body("month must be between 1 and 12")
            }
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("getServiceView", startMs, logger)
        }
    }
}

/** Byte-Order-Mark, damit Excel die Umlaute der CSV-Datei richtig liest. */
private const val CSV_BOM = "\uFEFF"
