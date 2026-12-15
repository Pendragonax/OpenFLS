package de.vinz.openfls.domains.documents

import de.vinz.openfls.common.web.PerformanceLoggingService
import de.vinz.openfls.domains.documents.dto.CrisisPlanContentDto
import de.vinz.openfls.domains.documents.dto.CrisisPlanDeleteResult
import de.vinz.openfls.domains.documents.dto.CrisisPlanResponse
import de.vinz.openfls.domains.documents.dto.CrisisPlanReviewResult
import de.vinz.openfls.domains.documents.dto.CrisisPlanStatus
import de.vinz.openfls.domains.documents.dto.CrisisPlanUploadResult
import de.vinz.openfls.domains.documents.service.CrisisPlanService
import de.vinz.openfls.domains.permissions.service.AccessService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.mockito.BDDMockito.given
import org.mockito.Mockito.never
import org.mockito.Mockito.verify
import org.mockito.kotlin.any
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest
import org.springframework.mock.web.MockMultipartFile
import org.springframework.test.context.bean.override.mockito.MockitoBean
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post
import org.springframework.http.HttpMethod

@WebMvcTest(CrisisPlanController::class)
@AutoConfigureMockMvc(addFilters = false)
class CrisisPlanControllerWebMvcTest {

    @Autowired lateinit var mockMvc: MockMvc

    @MockitoBean lateinit var crisisPlanService: CrisisPlanService
    @MockitoBean lateinit var accessService: AccessService
    @MockitoBean lateinit var performanceLoggingService: PerformanceLoggingService

    private val response = CrisisPlanResponse(CrisisPlanStatus.CURRENT, "plan.pdf", 10, null, null, null, null, null, null, 0)
    private val file = MockMultipartFile("file", "plan.pdf", "application/pdf", "%PDF-1".toByteArray())

    private fun upload(date: String = "2026-12-01") = mockMvc.perform(
        multipart(HttpMethod.PUT, "/api/clients/3/crisis_plan").file(file).param("issuedOn", date)
    ).andReturn().response

    @Test
    fun getContent_returnsInlinePdfWithoutCaching() {
        given(crisisPlanService.getContentByClientId(3)).willReturn(CrisisPlanContentDto("plan.pdf", "%PDF-1".toByteArray()))

        val result = mockMvc.perform(get("/api/clients/3/crisis_plan/content")).andReturn().response

        assertThat(result.status).isEqualTo(200)
        assertThat(result.contentType).isEqualTo("application/pdf")
        assertThat(result.getHeader("Content-Disposition")).startsWith("inline")
        assertThat(result.getHeader("X-Content-Type-Options")).isEqualTo("nosniff")
        assertThat(result.getHeader("Cache-Control")).contains("no-store")
    }

    @Test
    fun getContent_withoutPlan_returnsNotFound() {
        assertThat(mockMvc.perform(get("/api/clients/3/crisis_plan/content")).andReturn().response.status).isEqualTo(404)
    }

    @Test
    fun getByClientId_unknownClient_returnsNotFound() {
        assertThat(mockMvc.perform(get("/api/clients/9/crisis_plan")).andReturn().response.status).isEqualTo(404)
    }

    @Test
    fun upload_withoutPermission_returnsForbidden() {
        given(accessService.canModifyClient(3)).willReturn(false)

        assertThat(upload().status).isEqualTo(403)
        verify(crisisPlanService, never()).upload(any(), any(), any(), any())
    }

    @Test
    fun upload_withPermission_mapsEveryResult() {
        given(accessService.canModifyClient(3)).willReturn(true)
        val expected = mapOf(
            CrisisPlanUploadResult.Success(response) to 200,
            CrisisPlanUploadResult.ClientNotFound to 404,
            CrisisPlanUploadResult.ClientArchived to 409,
            CrisisPlanUploadResult.EmptyFile to 400,
            CrisisPlanUploadResult.TooLarge to 413,
            CrisisPlanUploadResult.NotPdf to 400,
            CrisisPlanUploadResult.IssuedOnInFuture to 400
        )
        expected.forEach { (result, status) ->
            given(crisisPlanService.upload(any(), any(), any(), any())).willReturn(result)
            assertThat(upload().status).describedAs(result.toString()).isEqualTo(status)
        }
    }

    @Test
    fun upload_invalidDate_returnsBadRequest() {
        given(accessService.canModifyClient(3)).willReturn(true)

        assertThat(upload("kein-datum").status).isEqualTo(400)
    }

    @Test
    fun review_mapsResultsAndChecksPermission() {
        given(accessService.canModifyClient(3)).willReturn(false)
        assertThat(mockMvc.perform(post("/api/clients/3/crisis_plan/review")).andReturn().response.status).isEqualTo(403)

        given(accessService.canModifyClient(3)).willReturn(true)
        val expected = mapOf(
            CrisisPlanReviewResult.Success(response) to 200,
            CrisisPlanReviewResult.NotFound to 404,
            CrisisPlanReviewResult.ClientArchived to 409
        )
        expected.forEach { (result, status) ->
            given(crisisPlanService.review(3)).willReturn(result)
            assertThat(mockMvc.perform(post("/api/clients/3/crisis_plan/review")).andReturn().response.status).isEqualTo(status)
        }
    }

    @Test
    fun delete_mapsResultsAndChecksPermission() {
        given(accessService.canModifyClient(3)).willReturn(false)
        assertThat(mockMvc.perform(delete("/api/clients/3/crisis_plan")).andReturn().response.status).isEqualTo(403)

        given(accessService.canModifyClient(3)).willReturn(true)
        val expected = mapOf(
            CrisisPlanDeleteResult.Success(response) to 200,
            CrisisPlanDeleteResult.NotFound to 404,
            CrisisPlanDeleteResult.ClientArchived to 409
        )
        expected.forEach { (result, status) ->
            given(crisisPlanService.delete(3)).willReturn(result)
            assertThat(mockMvc.perform(delete("/api/clients/3/crisis_plan")).andReturn().response.status).isEqualTo(status)
        }
    }
}
