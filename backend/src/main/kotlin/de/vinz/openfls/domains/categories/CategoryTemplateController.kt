package de.vinz.openfls.domains.categories

import de.vinz.openfls.domains.categories.service.CategoryTemplateDeletionService
import de.vinz.openfls.common.web.DeleteConflictResponse
import de.vinz.openfls.domains.categories.dto.CategoryTemplateCreateRequest
import de.vinz.openfls.domains.categories.dto.CategoryTemplateDeleteResult
import de.vinz.openfls.domains.categories.dto.CategoryTemplateUpdateRequest
import de.vinz.openfls.domains.categories.dto.CategoryTemplateUpdateResult
import de.vinz.openfls.domains.categories.service.CategoryTemplateService
import de.vinz.openfls.common.web.ExceptionResponseService
import de.vinz.openfls.common.web.PerformanceLoggingService
import jakarta.validation.Valid
import org.slf4j.Logger
import org.slf4j.LoggerFactory
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.*

@RestController
@RequestMapping("/categories")
class CategoryTemplateController(
        private val categoryTemplateService: CategoryTemplateService,
        private val categoryTemplateDeletionService: CategoryTemplateDeletionService,
        private val performanceLoggingService: PerformanceLoggingService
) {

    private val logger: Logger = LoggerFactory.getLogger(CategoryTemplateController::class.java)

    @PostMapping
    fun create(@Valid @RequestBody request: CategoryTemplateCreateRequest): Any {
        // performance
        val startMs = System.currentTimeMillis()

        return try {
            ResponseEntity.ok(categoryTemplateService.create(request))
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("create", startMs, logger)
        }
    }

    @PutMapping("{id}")
    fun update(@PathVariable id: Long,
               @Valid @RequestBody request: CategoryTemplateUpdateRequest): Any {
        // performance
        val startMs = System.currentTimeMillis()

        if (id != request.id)
            return ResponseEntity.badRequest().body("path id and request id are not the same")

        return try {
            when (val result = categoryTemplateService.update(request)) {
                is CategoryTemplateUpdateResult.Success -> ResponseEntity.ok(result.response)
                CategoryTemplateUpdateResult.NotFound -> categoryTemplateNotFound()
                is CategoryTemplateUpdateResult.CategoryNotInTemplate -> ResponseEntity.badRequest().body(result.message)
            }
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("update", startMs, logger)
        }
    }

    @DeleteMapping("{id}")
    fun delete(@PathVariable id: Long): Any {
        // performance
        val startMs = System.currentTimeMillis()

        return try {
            when (val result = categoryTemplateDeletionService.delete(id)) {
                is CategoryTemplateDeleteResult.Success -> ResponseEntity.ok(result.response)
                CategoryTemplateDeleteResult.NotFound -> categoryTemplateNotFound()
            is CategoryTemplateDeleteResult.InUse -> DeleteConflictResponse.inUse("category template", result.usages)
            }
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("delete", startMs, logger)
        }
    }

    @GetMapping("")
    fun getAll(): Any {
        // performance
        val startMs = System.currentTimeMillis()

        return try {
            ResponseEntity.ok(categoryTemplateService.getAll())
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("getAll", startMs, logger)
        }
    }

    @GetMapping("{id}")
    fun getById(@PathVariable id: Long): Any {
        // performance
        val startMs = System.currentTimeMillis()

        return try {
            val categoryTemplate = categoryTemplateService.getById(id) ?: return categoryTemplateNotFound()
            ResponseEntity.ok(categoryTemplate)
        } catch (ex: Exception) {
            ExceptionResponseService.getExceptionResponseEntity(ex, logger)
        } finally {
            performanceLoggingService.logPerformance("getById", startMs, logger)
        }
    }

    private fun categoryTemplateNotFound(): ResponseEntity<String> =
        ResponseEntity.status(HttpStatus.NOT_FOUND).body("category template not found")
}
