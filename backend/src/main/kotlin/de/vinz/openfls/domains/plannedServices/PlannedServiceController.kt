package de.vinz.openfls.domains.plannedServices

import de.vinz.openfls.common.web.ExceptionResponseService
import de.vinz.openfls.common.web.PerformanceLoggingService
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceCalendarResult
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceCancelResult
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceCreateRequest
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceCreateResult
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceGetResult
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceReactivateResult
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceScopeRequest
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceTakeOverPrefillResult
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceTakeOverRequest
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceTakeOverResult
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceUpdateRequest
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceUpdateResult
import de.vinz.openfls.domains.plannedServices.service.PlannedServiceCalendarService
import de.vinz.openfls.domains.plannedServices.service.PlannedServiceService
import de.vinz.openfls.domains.plannedServices.service.PlannedServiceTakeOverService
import jakarta.validation.Valid
import org.slf4j.Logger
import org.slf4j.LoggerFactory
import org.springframework.format.annotation.DateTimeFormat
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.*
import java.time.LocalDate

@RestController
@RequestMapping("/planned_services")
class PlannedServiceController(
    private val plannedServiceService: PlannedServiceService,
    private val plannedServiceTakeOverService: PlannedServiceTakeOverService,
    private val plannedServiceCalendarService: PlannedServiceCalendarService,
    private val performanceLoggingService: PerformanceLoggingService
) {

    private val logger: Logger = LoggerFactory.getLogger(PlannedServiceController::class.java)

    @PostMapping
    fun create(@Valid @RequestBody request: PlannedServiceCreateRequest): Any {
        val startMs = System.currentTimeMillis()

        return try {
            when (val result = plannedServiceService.create(request)) {
                is PlannedServiceCreateResult.Success -> ResponseEntity.ok(result.response)
                PlannedServiceCreateResult.Forbidden -> forbidden("no permission to plan services in this institution")
                PlannedServiceCreateResult.AssistancePlanNotFound -> ResponseEntity.badRequest().body("assistance plan not found")
                PlannedServiceCreateResult.ClientArchived -> ResponseEntity.status(HttpStatus.CONFLICT).body("client is archived")
                PlannedServiceCreateResult.HourTypeNotFound -> ResponseEntity.badRequest().body("hour type not found")
                PlannedServiceCreateResult.HourTypeNotInAssistancePlan ->
                    ResponseEntity.badRequest().body("hour type is not part of the assistance plan")
                PlannedServiceCreateResult.EmployeeNotFound -> ResponseEntity.badRequest().body("employee not found")
                PlannedServiceCreateResult.EmployeeWithoutWriteRight ->
                    ResponseEntity.badRequest().body("employee has no write right in this institution")
                PlannedServiceCreateResult.GoalNotFound -> ResponseEntity.badRequest().body("goal not found")
                PlannedServiceCreateResult.CategoryNotFound -> ResponseEntity.badRequest().body("category not found")
                PlannedServiceCreateResult.InvalidTimeRange -> ResponseEntity.badRequest().body("start time must be before end time")
                PlannedServiceCreateResult.InvalidSeries -> ResponseEntity.badRequest().body("invalid series")
                PlannedServiceCreateResult.OutsideAssistancePlan ->
                    ResponseEntity.badRequest().body("planned services must lie within the assistance plan period")
                is PlannedServiceCreateResult.TooManyOccurrences ->
                    ResponseEntity.badRequest().body("a series may have at most ${result.max} occurrences")
                is PlannedServiceCreateResult.Overlap -> overlap(result.dates)
            }
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("create", startMs, logger)
        }
    }

    @GetMapping("{id}")
    fun getById(@PathVariable id: Long): Any {
        val startMs = System.currentTimeMillis()

        return try {
            when (val result = plannedServiceService.getById(id)) {
                is PlannedServiceGetResult.Success -> ResponseEntity.ok(result.response)
                PlannedServiceGetResult.NotFound -> notFound()
                PlannedServiceGetResult.Forbidden -> forbidden("no permission to read planned services of this institution")
            }
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("getById", startMs, logger)
        }
    }

    @PutMapping("{id}")
    fun update(@PathVariable id: Long, @Valid @RequestBody request: PlannedServiceUpdateRequest): Any {
        val startMs = System.currentTimeMillis()

        return try {
            when (val result = plannedServiceService.update(id, request)) {
                is PlannedServiceUpdateResult.Success -> ResponseEntity.ok(result.response)
                PlannedServiceUpdateResult.NotFound -> notFound()
                PlannedServiceUpdateResult.Forbidden -> forbidden("no permission to plan services in this institution")
                PlannedServiceUpdateResult.ClientArchived -> ResponseEntity.status(HttpStatus.CONFLICT).body("client is archived")
                PlannedServiceUpdateResult.NotEditable ->
                    ResponseEntity.status(HttpStatus.CONFLICT).body("only open planned services can be changed")
                PlannedServiceUpdateResult.HourTypeNotFound -> ResponseEntity.badRequest().body("hour type not found")
                PlannedServiceUpdateResult.HourTypeNotInAssistancePlan ->
                    ResponseEntity.badRequest().body("hour type is not part of the assistance plan")
                PlannedServiceUpdateResult.EmployeeNotFound -> ResponseEntity.badRequest().body("employee not found")
                PlannedServiceUpdateResult.EmployeeWithoutWriteRight ->
                    ResponseEntity.badRequest().body("employee has no write right in this institution")
                PlannedServiceUpdateResult.GoalNotFound -> ResponseEntity.badRequest().body("goal not found")
                PlannedServiceUpdateResult.CategoryNotFound -> ResponseEntity.badRequest().body("category not found")
                PlannedServiceUpdateResult.InvalidTimeRange -> ResponseEntity.badRequest().body("start time must be before end time")
                PlannedServiceUpdateResult.InvalidSeries -> ResponseEntity.badRequest().body("invalid series")
                PlannedServiceUpdateResult.OutsideAssistancePlan ->
                    ResponseEntity.badRequest().body("planned services must lie within the assistance plan period")
                is PlannedServiceUpdateResult.TooManyOccurrences ->
                    ResponseEntity.badRequest().body("a series may have at most ${result.max} occurrences")
                is PlannedServiceUpdateResult.Overlap -> overlap(result.dates)
            }
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("update", startMs, logger)
        }
    }

    @PostMapping("{id}/cancel")
    fun cancel(@PathVariable id: Long, @RequestBody request: PlannedServiceScopeRequest): Any {
        val startMs = System.currentTimeMillis()

        return try {
            when (val result = plannedServiceService.cancel(id, request.scope)) {
                is PlannedServiceCancelResult.Success -> ResponseEntity.ok(result.response)
                PlannedServiceCancelResult.NotFound -> notFound()
                PlannedServiceCancelResult.Forbidden -> forbidden("no permission to plan services in this institution")
                PlannedServiceCancelResult.ClientArchived -> ResponseEntity.status(HttpStatus.CONFLICT).body("client is archived")
                PlannedServiceCancelResult.NotCancellable ->
                    ResponseEntity.status(HttpStatus.CONFLICT).body("only open planned services can be cancelled")
            }
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("cancel", startMs, logger)
        }
    }

    @PostMapping("{id}/reactivate")
    fun reactivate(@PathVariable id: Long, @RequestBody request: PlannedServiceScopeRequest): Any {
        val startMs = System.currentTimeMillis()

        return try {
            when (val result = plannedServiceService.reactivate(id, request.scope)) {
                is PlannedServiceReactivateResult.Success -> ResponseEntity.ok(result.response)
                PlannedServiceReactivateResult.NotFound -> notFound()
                PlannedServiceReactivateResult.Forbidden -> forbidden("no permission to plan services in this institution")
                PlannedServiceReactivateResult.ClientArchived -> ResponseEntity.status(HttpStatus.CONFLICT).body("client is archived")
                PlannedServiceReactivateResult.NotCancelled ->
                    ResponseEntity.status(HttpStatus.CONFLICT).body("only cancelled planned services can be reactivated")
                is PlannedServiceReactivateResult.Overlap -> overlap(result.dates)
            }
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("reactivate", startMs, logger)
        }
    }

    @GetMapping("{id}/take_over")
    fun getTakeOverPrefill(@PathVariable id: Long): Any {
        val startMs = System.currentTimeMillis()

        return try {
            when (val result = plannedServiceTakeOverService.getPrefillById(id)) {
                is PlannedServiceTakeOverPrefillResult.Success -> ResponseEntity.ok(result.response)
                PlannedServiceTakeOverPrefillResult.NotFound -> notFound()
                PlannedServiceTakeOverPrefillResult.Forbidden -> forbidden("no permission to take over planned services of this institution")
                PlannedServiceTakeOverPrefillResult.AlreadyTakenOver -> alreadyTakenOver()
                PlannedServiceTakeOverPrefillResult.Cancelled -> cancelled()
            }
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("getTakeOverPrefill", startMs, logger)
        }
    }

    @PostMapping("{id}/take_over")
    fun takeOver(@PathVariable id: Long, @Valid @RequestBody request: PlannedServiceTakeOverRequest): Any {
        val startMs = System.currentTimeMillis()

        return try {
            when (val result = plannedServiceTakeOverService.takeOver(id, request)) {
                is PlannedServiceTakeOverResult.Success -> ResponseEntity.ok(result.response)
                PlannedServiceTakeOverResult.NotFound -> notFound()
                PlannedServiceTakeOverResult.Forbidden -> forbidden("no permission to take over planned services of this institution")
                PlannedServiceTakeOverResult.AlreadyTakenOver -> alreadyTakenOver()
                PlannedServiceTakeOverResult.Cancelled -> cancelled()
                PlannedServiceTakeOverResult.ClientArchived -> ResponseEntity.status(HttpStatus.CONFLICT).body("client is archived")
                PlannedServiceTakeOverResult.InvalidTimeRange -> ResponseEntity.badRequest().body("start must be before end")
                is PlannedServiceTakeOverResult.ReferenceNotFound -> ResponseEntity.badRequest().body(result.message)
            }
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("takeOver", startMs, logger)
        }
    }

    @GetMapping("calendar/me/{date}")
    fun getMyCalendar(@PathVariable @DateTimeFormat(pattern = "yyyy-MM-dd") date: LocalDate): Any {
        val startMs = System.currentTimeMillis()

        return try {
            calendarResponse(plannedServiceCalendarService.getMyWeek(date))
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("getMyCalendar", startMs, logger)
        }
    }

    @GetMapping("calendar/client/{clientId}/{date}")
    fun getClientCalendar(@PathVariable clientId: Long, @PathVariable @DateTimeFormat(pattern = "yyyy-MM-dd") date: LocalDate): Any {
        val startMs = System.currentTimeMillis()

        return try {
            calendarResponse(plannedServiceCalendarService.getClientWeek(clientId, date))
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("getClientCalendar", startMs, logger)
        }
    }

    @GetMapping("calendar/employee/{employeeId}/{date}")
    fun getEmployeeCalendar(@PathVariable employeeId: Long, @PathVariable @DateTimeFormat(pattern = "yyyy-MM-dd") date: LocalDate): Any {
        val startMs = System.currentTimeMillis()

        return try {
            calendarResponse(plannedServiceCalendarService.getEmployeeWeek(employeeId, date))
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("getEmployeeCalendar", startMs, logger)
        }
    }

    @GetMapping("calendar/institution/{institutionId}/{date}")
    fun getInstitutionCalendar(@PathVariable institutionId: Long, @PathVariable @DateTimeFormat(pattern = "yyyy-MM-dd") date: LocalDate): Any {
        val startMs = System.currentTimeMillis()

        return try {
            calendarResponse(plannedServiceCalendarService.getInstitutionWeek(institutionId, date))
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("getInstitutionCalendar", startMs, logger)
        }
    }

    private fun calendarResponse(result: PlannedServiceCalendarResult): ResponseEntity<out Any> = when (result) {
        is PlannedServiceCalendarResult.Success -> ResponseEntity.ok(result.response)
        PlannedServiceCalendarResult.NotFound -> ResponseEntity.status(HttpStatus.NOT_FOUND).body("not found")
        PlannedServiceCalendarResult.Forbidden -> forbidden("no permission to see this calendar")
    }

    private fun alreadyTakenOver(): ResponseEntity<Map<String, String>> =
        ResponseEntity.status(HttpStatus.CONFLICT).body(mapOf("code" to "planned_service.taken_over"))

    private fun cancelled(): ResponseEntity<Map<String, String>> =
        ResponseEntity.status(HttpStatus.CONFLICT).body(mapOf("code" to "planned_service.cancelled"))

    private fun notFound(): ResponseEntity<String> = ResponseEntity.status(HttpStatus.NOT_FOUND).body("planned service not found")

    private fun forbidden(message: String): ResponseEntity<String> = ResponseEntity.status(HttpStatus.FORBIDDEN).body(message)

    private fun overlap(dates: List<LocalDate>): ResponseEntity<Map<String, Any>> =
        ResponseEntity.status(HttpStatus.CONFLICT).body(mapOf("code" to "planned_service.overlap", "dates" to dates))
}
