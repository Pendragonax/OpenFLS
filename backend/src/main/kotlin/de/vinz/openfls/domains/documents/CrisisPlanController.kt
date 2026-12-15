package de.vinz.openfls.domains.documents

import de.vinz.openfls.common.web.ExceptionResponseService
import de.vinz.openfls.common.web.PerformanceLoggingService
import de.vinz.openfls.domains.documents.dto.CrisisPlanDeleteResult
import de.vinz.openfls.domains.documents.dto.CrisisPlanReviewResult
import de.vinz.openfls.domains.documents.dto.CrisisPlanUploadResult
import de.vinz.openfls.domains.documents.service.CrisisPlanService
import de.vinz.openfls.domains.permissions.service.AccessService
import org.slf4j.Logger
import org.slf4j.LoggerFactory
import org.springframework.format.annotation.DateTimeFormat
import org.springframework.http.CacheControl
import org.springframework.http.ContentDisposition
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.*
import org.springframework.web.multipart.MultipartFile
import java.nio.charset.StandardCharsets
import java.time.LocalDate

/**
 * Krisenplan (PDF) je Klient:in. Lesen darf jede angemeldete Person; Hochladen, Ersetzen, Prüfen und Löschen nur
 * Admins sowie Mitarbeitende und Leitung des Bereichs der Klient:in.
 */
@RestController
class CrisisPlanController(
    private val crisisPlanService: CrisisPlanService,
    private val accessService: AccessService,
    private val performanceLoggingService: PerformanceLoggingService
) {

    private val logger: Logger = LoggerFactory.getLogger(CrisisPlanController::class.java)

    @GetMapping("/crisis_plans")
    fun getList(): Any {
        // performance
        val startMs = System.currentTimeMillis()

        return try {
            ResponseEntity.ok(crisisPlanService.getCrisisPlanList())
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("getList", startMs, logger)
        }
    }

    @GetMapping("/clients/{clientId}/crisis_plan")
    fun getByClientId(@PathVariable clientId: Long): Any {
        // performance
        val startMs = System.currentTimeMillis()

        return try {
            val response = crisisPlanService.getCrisisPlanByClientId(clientId) ?: return clientNotFound()
            ResponseEntity.ok(response)
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("getByClientId", startMs, logger)
        }
    }

    @GetMapping("/clients/{clientId}/crisis_plan/content")
    fun getContent(@PathVariable clientId: Long): Any {
        // performance
        val startMs = System.currentTimeMillis()

        return try {
            val content = crisisPlanService.getContentByClientId(clientId)
                ?: return ResponseEntity.status(HttpStatus.NOT_FOUND).body("crisis plan not found")
            ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(
                    HttpHeaders.CONTENT_DISPOSITION,
                    ContentDisposition.inline().filename(content.fileName, StandardCharsets.UTF_8).build().toString()
                )
                .header("X-Content-Type-Options", "nosniff")
                .cacheControl(CacheControl.noStore())
                .body(content.content)
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("getContent", startMs, logger)
        }
    }

    @PutMapping("/clients/{clientId}/crisis_plan", consumes = [MediaType.MULTIPART_FORM_DATA_VALUE])
    fun upload(
        @PathVariable clientId: Long,
        @RequestPart("file") file: MultipartFile,
        @RequestParam("issuedOn") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) issuedOn: LocalDate
    ): Any {
        // performance
        val startMs = System.currentTimeMillis()

        if (!accessService.canModifyClient(clientId))
            return forbidden("no permission to change the crisis plan of this client")

        return try {
            when (val result = crisisPlanService.upload(clientId, file.originalFilename.orEmpty(), file.bytes, issuedOn)) {
                is CrisisPlanUploadResult.Success -> ResponseEntity.ok(result.response)
                CrisisPlanUploadResult.ClientNotFound -> clientNotFound()
                CrisisPlanUploadResult.ClientArchived -> archived()
                CrisisPlanUploadResult.EmptyFile -> ResponseEntity.badRequest().body("file is empty")
                CrisisPlanUploadResult.TooLarge -> ResponseEntity.status(HttpStatus.PAYLOAD_TOO_LARGE).body("file is too large")
                CrisisPlanUploadResult.NotPdf -> ResponseEntity.badRequest().body("file is not a pdf")
                CrisisPlanUploadResult.IssuedOnInFuture -> ResponseEntity.badRequest().body("issuedOn must not be in the future")
            }
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("upload", startMs, logger)
        }
    }

    @PostMapping("/clients/{clientId}/crisis_plan/review")
    fun review(@PathVariable clientId: Long): Any {
        // performance
        val startMs = System.currentTimeMillis()

        if (!accessService.canModifyClient(clientId))
            return forbidden("no permission to change the crisis plan of this client")

        return try {
            when (val result = crisisPlanService.review(clientId)) {
                is CrisisPlanReviewResult.Success -> ResponseEntity.ok(result.response)
                CrisisPlanReviewResult.NotFound -> crisisPlanNotFound()
                CrisisPlanReviewResult.ClientArchived -> archived()
            }
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("review", startMs, logger)
        }
    }

    @DeleteMapping("/clients/{clientId}/crisis_plan")
    fun delete(@PathVariable clientId: Long): Any {
        // performance
        val startMs = System.currentTimeMillis()

        if (!accessService.canModifyClient(clientId))
            return forbidden("no permission to change the crisis plan of this client")

        return try {
            when (val result = crisisPlanService.delete(clientId)) {
                is CrisisPlanDeleteResult.Success -> ResponseEntity.ok(result.response)
                CrisisPlanDeleteResult.NotFound -> crisisPlanNotFound()
                CrisisPlanDeleteResult.ClientArchived -> archived()
            }
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("delete", startMs, logger)
        }
    }

    private fun clientNotFound(): ResponseEntity<String> =
        ResponseEntity.status(HttpStatus.NOT_FOUND).body("client not found")

    private fun crisisPlanNotFound(): ResponseEntity<String> =
        ResponseEntity.status(HttpStatus.NOT_FOUND).body("crisis plan not found")

    private fun archived(): ResponseEntity<String> =
        ResponseEntity.status(HttpStatus.CONFLICT).body("client is archived")

    private fun forbidden(message: String): ResponseEntity<String> =
        ResponseEntity.status(HttpStatus.FORBIDDEN).body(message)
}
