package de.vinz.openfls.domains.contingents

import de.vinz.openfls.domains.contingents.dto.ContingentCsvMetric
import de.vinz.openfls.domains.contingents.dto.EmployeeContingentEvaluationResult
import de.vinz.openfls.domains.contingents.service.ContingentCalendarService
import de.vinz.openfls.domains.contingents.service.ContingentEvaluationService
import de.vinz.openfls.domains.employees.service.EmployeeService
import de.vinz.openfls.domains.permissions.service.AccessService
import de.vinz.openfls.common.web.ExceptionResponseService
import de.vinz.openfls.common.web.PerformanceLoggingService
import jakarta.validation.Valid
import org.slf4j.Logger
import org.slf4j.LoggerFactory
import org.springframework.format.annotation.DateTimeFormat
import org.springframework.http.ContentDisposition
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController
import java.time.LocalDate

@RestController
@RequestMapping("/contingents/evaluations")
class ContingentEvaluationController(
    private val contingentEvaluationService: ContingentEvaluationService,
    private val performanceLoggingService: PerformanceLoggingService,
    private val accessService: AccessService,
    private val contingentCalendarService: ContingentCalendarService,
    private val employeeService: EmployeeService,
) {

    private val logger: Logger = LoggerFactory.getLogger(ContingentEvaluationController::class.java)

    @GetMapping("institution/{institutionId}/{year}")
    fun getByInstitution(
        @PathVariable institutionId: Long,
        @PathVariable year: Int,
        @RequestParam(defaultValue = "false") includeArchivedEmployees: Boolean
    ): Any {
        // performance
        val startMs = System.currentTimeMillis()

        if (!accessService.isLeader(institutionId))
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body("No permission to get the contingent evaluation of this institution")

        return try {
            val contingentEvaluation = contingentEvaluationService.generateContingentEvaluationFor(
                year,
                institutionId,
                includeArchivedEmployees = accessService.isAdmin() && includeArchivedEmployees
            )
            return ResponseEntity.ok(contingentEvaluation)
        } catch (ex: IllegalAccessException) {
            ExceptionResponseService.getPermissionDeniedResponseEntity()
        } catch (ex: IllegalArgumentException) {
            ExceptionResponseService.getIllegalArgumentExceptionResponseEntity()
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("getByInstitutionId", startMs, logger)
        }
    }

    @GetMapping("institution/{institutionId}/employee/{employeeId}/{year}")
    fun getByInstitutionAndEmployee(
        @PathVariable institutionId: Long,
        @PathVariable employeeId: Long,
        @PathVariable year: Int
    ): Any {
        val startMs = System.currentTimeMillis()

        // Admin und Leitung des Bereichs sehen jede Person, alle anderen nur sich selbst.
        if (accessService.getId() != employeeId && !accessService.isLeader(institutionId))
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body("No permission to get the contingent evaluation of this employee")

        return try {
            when (val result = contingentEvaluationService.getEmployeeEvaluationByInstitutionIdAndEmployeeIdAndYear(
                institutionId,
                employeeId,
                year,
                includeArchivedEmployees = accessService.isAdmin()
            )) {
                is EmployeeContingentEvaluationResult.Success -> ResponseEntity.ok(result.response)
                EmployeeContingentEvaluationResult.NotFound -> ResponseEntity.status(HttpStatus.NOT_FOUND).body("contingent not found")
            }
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("getByInstitutionAndEmployee", startMs, logger)
        }
    }

    @GetMapping("institution/{institutionId}/{year}/csv")
    fun getCsvByInstitution(
        @PathVariable institutionId: Long,
        @PathVariable year: Int,
        @RequestParam metric: ContingentCsvMetric,
        @RequestParam(defaultValue = "false") includeArchivedEmployees: Boolean
    ): Any {
        val startMs = System.currentTimeMillis()

        if (!accessService.isLeader(institutionId))
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body("No permission to get the contingent evaluation of this institution")

        return try {
            val file = contingentEvaluationService.getCsvByInstitutionIdAndYear(
                institutionId,
                year,
                metric,
                includeArchivedEmployees = accessService.isAdmin() && includeArchivedEmployees
            )
            ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(file.fileName).build().toString())
                .contentType(MediaType("text", "csv", Charsets.UTF_8))
                .body(CSV_BOM + file.csv)
        } catch (ex: IllegalAccessException) {
            ExceptionResponseService.getPermissionDeniedResponseEntity()
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("getCsvByInstitution", startMs, logger)
        }
    }

    @GetMapping("employee/{id}/{end}")
    fun getTimes2ByEmployee(@PathVariable id: Long,
                            @Valid @PathVariable @DateTimeFormat(pattern = "yyyy-MM-dd") end: LocalDate): Any {
        val employee = employeeService.getEmployeeNameById(id, includeArchived = true)
        if (employee == null || employee.archived)
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body("employee not found")
        if (accessService.getId() != id &&
            !accessService.isAdmin() &&
            !accessService.canReadEmployee(id))
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body("No permission to get the times of this employee")

        val startMs = System.currentTimeMillis()

        return try {
            val calendar = contingentCalendarService.generateContingentCalendarFor(id, end)

            ResponseEntity.ok(calendar)
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("getTimesByEmployee", startMs, logger)
        }
    }
}

/** Byte-Order-Mark, damit Excel die Umlaute der CSV-Datei richtig liest. */
private const val CSV_BOM = "\uFEFF"
