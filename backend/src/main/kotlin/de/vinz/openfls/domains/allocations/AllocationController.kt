package de.vinz.openfls.domains.allocations

import de.vinz.openfls.common.web.ExceptionResponseService
import de.vinz.openfls.common.web.PerformanceLoggingService
import de.vinz.openfls.domains.allocations.dto.AllocationCoverageResult
import de.vinz.openfls.domains.allocations.dto.AllocationDeleteResult
import de.vinz.openfls.domains.allocations.dto.ClientAllocationResult
import de.vinz.openfls.domains.allocations.dto.AllocationGranularity
import de.vinz.openfls.domains.allocations.dto.AllocationHistoryResult
import de.vinz.openfls.domains.allocations.dto.AllocationOverviewResult
import de.vinz.openfls.domains.allocations.dto.AllocationSaveRequest
import de.vinz.openfls.domains.allocations.dto.AllocationSaveResult
import de.vinz.openfls.domains.allocations.dto.AllocationTimelineResult
import de.vinz.openfls.domains.allocations.dto.EmployeeAllocationResult
import de.vinz.openfls.domains.allocations.dto.EmployeeCoverageResult
import de.vinz.openfls.domains.allocations.service.AllocationCoverageService
import de.vinz.openfls.domains.allocations.service.AllocationEmployeeViewService
import de.vinz.openfls.domains.allocations.service.AllocationEvaluationService
import de.vinz.openfls.domains.allocations.service.AllocationService
import jakarta.validation.Valid
import org.slf4j.Logger
import org.slf4j.LoggerFactory
import org.springframework.format.annotation.DateTimeFormat
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.*
import java.time.LocalDate

/**
 * Zuteilungen (Hilfeplan-Anteile je Mitarbeiter:in). Bearbeiten, Übersicht, Zeitreihe und Verlauf nur für die Leitung des
 * Bereichs und Admins; die eigenen Anteile (`me`) sieht jede angemeldete Person.
 */
@RestController
@RequestMapping("/allocations")
class AllocationController(
    private val allocationService: AllocationService,
    private val evaluationService: AllocationEvaluationService,
    private val employeeViewService: AllocationEmployeeViewService,
    private val coverageService: AllocationCoverageService,
    private val performanceLoggingService: PerformanceLoggingService
) {

    private val logger: Logger = LoggerFactory.getLogger(AllocationController::class.java)

    @GetMapping("institution/{institutionId}")
    fun getOverview(@PathVariable institutionId: Long, @RequestParam(defaultValue = "false") ended: Boolean): Any {
        // performance
        val startMs = System.currentTimeMillis()

        return try {
            when (val result = evaluationService.getOverviewByInstitutionId(institutionId, ended)) {
                is AllocationOverviewResult.Success -> ResponseEntity.ok(result.overview)
                AllocationOverviewResult.InstitutionNotFound -> notFound("institution not found")
                AllocationOverviewResult.Forbidden -> forbidden("no permission to read the allocations of this institution")
                AllocationOverviewResult.Disabled -> disabled()
            }
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("getOverview", startMs, logger)
        }
    }

    @GetMapping("institution/{institutionId}/timeline")
    fun getTimeline(
        @PathVariable institutionId: Long,
        @RequestParam(defaultValue = "MONTH") granularity: AllocationGranularity,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) from: LocalDate?,
        @RequestParam(defaultValue = "9") periods: Int,
        @RequestParam(required = false) employeeId: Long?
    ): Any {
        // performance
        val startMs = System.currentTimeMillis()

        return try {
            when (val result = evaluationService.getTimelineByInstitutionId(institutionId, granularity, from, periods, employeeId)) {
                is AllocationTimelineResult.Success -> ResponseEntity.ok(result.timeline)
                AllocationTimelineResult.InstitutionNotFound -> notFound("institution not found")
                AllocationTimelineResult.Forbidden -> forbidden("no permission to read the allocations of this institution")
                AllocationTimelineResult.Disabled -> disabled()
                AllocationTimelineResult.InvalidRange -> error(HttpStatus.BAD_REQUEST, "allocation.range", "invalid number of periods")
            }
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("getTimeline", startMs, logger)
        }
    }

    /** Wochenplanung (Soll gegen Geleistet und offen Geplantes) des Bereichs; `week` ist ein beliebiger Tag der Woche, Standard heute. */
    @GetMapping("institution/{institutionId}/coverage")
    fun getCoverage(
        @PathVariable institutionId: Long,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) week: LocalDate?
    ): Any {
        // performance
        val startMs = System.currentTimeMillis()

        return try {
            when (val result = coverageService.getCoverageByInstitutionId(institutionId, week)) {
                is AllocationCoverageResult.Success -> ResponseEntity.ok(result.coverage)
                AllocationCoverageResult.InstitutionNotFound -> notFound("institution not found")
                AllocationCoverageResult.Forbidden -> forbidden("no permission to read the allocations of this institution")
                AllocationCoverageResult.Disabled -> disabled()
            }
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("getCoverage", startMs, logger)
        }
    }

    @PutMapping("assistance_plan/{assistancePlanId}")
    fun save(@PathVariable assistancePlanId: Long, @Valid @RequestBody request: AllocationSaveRequest): Any {
        // performance
        val startMs = System.currentTimeMillis()

        return try {
            when (val result = allocationService.save(assistancePlanId, request)) {
                is AllocationSaveResult.Success -> ResponseEntity.ok(result.allocationSet)
                AllocationSaveResult.PlanNotFound -> notFound("assistance plan not found")
                AllocationSaveResult.Forbidden -> forbidden("no permission to change the allocations of this assistance plan")
                AllocationSaveResult.Disabled -> disabled()
                AllocationSaveResult.PlanNotEditable ->
                    error(HttpStatus.CONFLICT, "allocation.plan_not_editable", "ended assistance plans and plans of archived clients cannot be changed")
                AllocationSaveResult.DateOutsidePlan ->
                    error(HttpStatus.BAD_REQUEST, "allocation.date", "valid from must lie within the assistance plan period")
                AllocationSaveResult.InvalidPercent ->
                    error(HttpStatus.BAD_REQUEST, "allocation.percent", "each share must be a whole percent from 1 to 100")
                AllocationSaveResult.DuplicateEmployee ->
                    error(HttpStatus.BAD_REQUEST, "allocation.duplicate_employee", "an employee may appear only once")
                is AllocationSaveResult.SumNot100 ->
                    error(HttpStatus.BAD_REQUEST, "allocation.sum", "the shares must add up to exactly 100 percent, got ${result.sum}")
                is AllocationSaveResult.EmployeeNotEligible -> ResponseEntity.badRequest().body(
                    mapOf(
                        "code" to "allocation.employee",
                        "message" to "employees must be active and have a current contingent in this institution",
                        "employeeIds" to result.employeeIds
                    )
                )
            }
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("save", startMs, logger)
        }
    }

    @DeleteMapping("assistance_plan/{assistancePlanId}")
    fun delete(
        @PathVariable assistancePlanId: Long,
        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) validFrom: LocalDate
    ): Any {
        // performance
        val startMs = System.currentTimeMillis()

        return try {
            when (allocationService.delete(assistancePlanId, validFrom)) {
                AllocationDeleteResult.Success -> ResponseEntity.noContent().build<Void>()
                AllocationDeleteResult.PlanNotFound -> notFound("assistance plan not found")
                AllocationDeleteResult.Forbidden -> forbidden("no permission to change the allocations of this assistance plan")
                AllocationDeleteResult.Disabled -> disabled()
                AllocationDeleteResult.PlanNotEditable ->
                    error(HttpStatus.CONFLICT, "allocation.plan_not_editable", "ended assistance plans and plans of archived clients cannot be changed")
                AllocationDeleteResult.StandNotFound -> notFound("no allocation with this valid-from date")
            }
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("delete", startMs, logger)
        }
    }

    @GetMapping("assistance_plan/{assistancePlanId}/history")
    fun getHistory(@PathVariable assistancePlanId: Long): Any {
        // performance
        val startMs = System.currentTimeMillis()

        return try {
            when (val result = allocationService.getAuditHistoryByAssistancePlanId(assistancePlanId)) {
                is AllocationHistoryResult.Success -> ResponseEntity.ok(result.entries)
                AllocationHistoryResult.PlanNotFound -> notFound("assistance plan not found")
                AllocationHistoryResult.Forbidden -> forbidden("no permission to read the allocation history of this assistance plan")
            }
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("getHistory", startMs, logger)
        }
    }

    @GetMapping("client/{clientId}")
    fun getByClientId(@PathVariable clientId: Long): Any {
        // performance
        val startMs = System.currentTimeMillis()

        return try {
            when (val result = evaluationService.getPlansByClientId(clientId)) {
                is ClientAllocationResult.Success -> ResponseEntity.ok(result.plans)
                ClientAllocationResult.Forbidden -> forbidden("no permission to read the allocations of clients")
            }
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("getByClientId", startMs, logger)
        }
    }

    @GetMapping("me")
    fun getOwn(): Any {
        // performance
        val startMs = System.currentTimeMillis()

        return try {
            ResponseEntity.ok(employeeViewService.getAllocationsOfCurrentEmployee())
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("getOwn", startMs, logger)
        }
    }

    @GetMapping("me/coverage")
    fun getOwnCoverage(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) week: LocalDate?): Any {
        // performance
        val startMs = System.currentTimeMillis()

        return try {
            ResponseEntity.ok(coverageService.getCoverageOfCurrentEmployee(week))
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("getOwnCoverage", startMs, logger)
        }
    }

    @GetMapping("employee/{employeeId}/coverage")
    fun getCoverageByEmployeeId(
        @PathVariable employeeId: Long,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) week: LocalDate?
    ): Any {
        // performance
        val startMs = System.currentTimeMillis()

        return try {
            when (val result = coverageService.getCoverageByEmployeeId(employeeId, week)) {
                is EmployeeCoverageResult.Success -> ResponseEntity.ok(result.institutions)
                EmployeeCoverageResult.EmployeeNotFound -> notFound("employee not found")
                EmployeeCoverageResult.Forbidden -> forbidden("no permission to read the allocations of this employee")
            }
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("getCoverageByEmployeeId", startMs, logger)
        }
    }

    @GetMapping("employee/{employeeId}")
    fun getByEmployeeId(@PathVariable employeeId: Long): Any {
        // performance
        val startMs = System.currentTimeMillis()

        return try {
            when (val result = employeeViewService.getAllocationsByEmployeeId(employeeId)) {
                is EmployeeAllocationResult.Success -> ResponseEntity.ok(result.institutions)
                EmployeeAllocationResult.EmployeeNotFound -> notFound("employee not found")
                EmployeeAllocationResult.Forbidden -> forbidden("no permission to read the allocations of this employee")
            }
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("getByEmployeeId", startMs, logger)
        }
    }

    private fun notFound(message: String): ResponseEntity<String> =
        ResponseEntity.status(HttpStatus.NOT_FOUND).body(message)

    private fun forbidden(message: String): ResponseEntity<String> =
        ResponseEntity.status(HttpStatus.FORBIDDEN).body(message)

    private fun disabled(): ResponseEntity<Map<String, String>> =
        error(HttpStatus.CONFLICT, "allocation.disabled", "allocations are switched off for this institution")

    private fun error(status: HttpStatus, code: String, message: String): ResponseEntity<Map<String, String>> =
        ResponseEntity.status(status).body(mapOf("code" to code, "message" to message))
}
