package de.vinz.openfls.domains.assistancePlans

import com.fasterxml.jackson.databind.ObjectMapper
import de.vinz.openfls.common.web.PerformanceLoggingService
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanSettingsResponse
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanSettingsUpdateRequest
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanSettingsUpdateResult
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanSettingsService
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
import org.springframework.http.MediaType
import org.springframework.test.context.bean.override.mockito.MockitoBean
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.put

@WebMvcTest(AssistancePlanSettingsController::class)
@AutoConfigureMockMvc(addFilters = false)
class AssistancePlanSettingsControllerWebMvcTest {

    @Autowired
    lateinit var mockMvc: MockMvc

    @Autowired
    lateinit var objectMapper: ObjectMapper

    @MockitoBean
    lateinit var settingsService: AssistancePlanSettingsService

    @MockitoBean
    lateinit var accessService: AccessService

    @MockitoBean
    lateinit var performanceLoggingService: PerformanceLoggingService

    @Test
    fun get_nonAdmin_returnsForbidden() {
        given(accessService.isAdmin()).willReturn(false)

        val result = mockMvc.get("/api/assistance_plan_settings").andReturn()

        assertThat(result.response.status).isEqualTo(403)
        verify(settingsService, never()).get()
    }

    @Test
    fun get_admin_returnsSettings() {
        given(accessService.isAdmin()).willReturn(true)
        given(settingsService.get()).willReturn(AssistancePlanSettingsResponse(30, 7, 14, 28, 12, 180))

        val result = mockMvc.get("/api/assistance_plan_settings").andReturn()

        assertThat(result.response.status).isEqualTo(200)
        assertThat(result.response.contentAsString).contains("\"endWarningDays\":30", "\"endCriticalDays\":7", "\"weeklyOverviewWeeks\":12")
    }

    @Test
    fun update_nonAdmin_returnsForbidden() {
        given(accessService.isAdmin()).willReturn(false)

        val result = put(AssistancePlanSettingsUpdateRequest(30, 7, 14, 28, 12, 180))

        assertThat(result).isEqualTo(403)
        verify(settingsService, never()).update(any())
    }

    @Test
    fun update_invalidRange_returnsBadRequest() {
        given(accessService.isAdmin()).willReturn(true)
        given(settingsService.update(any())).willReturn(AssistancePlanSettingsUpdateResult.InvalidRange("bad"))

        assertThat(put(AssistancePlanSettingsUpdateRequest(10, 20, 14, 28, 12, 180))).isEqualTo(400)
    }

    @Test
    fun update_nonPositiveValue_returnsBadRequestWithoutCallingService() {
        given(accessService.isAdmin()).willReturn(true)

        assertThat(put(AssistancePlanSettingsUpdateRequest(10, 0, 14, 28, 12, 180))).isEqualTo(400)
        verify(settingsService, never()).update(any())
    }

    @Test
    fun update_admin_returnsSavedSettings() {
        given(accessService.isAdmin()).willReturn(true)
        given(settingsService.update(any()))
            .willReturn(AssistancePlanSettingsUpdateResult.Success(AssistancePlanSettingsResponse(45, 14, 14, 28, 12, 180)))

        assertThat(put(AssistancePlanSettingsUpdateRequest(45, 14, 14, 28, 12, 180))).isEqualTo(200)
    }

    private fun put(request: AssistancePlanSettingsUpdateRequest): Int =
        mockMvc.put("/api/assistance_plan_settings") {
            contentType = MediaType.APPLICATION_JSON
            content = objectMapper.writeValueAsString(request)
        }.andReturn().response.status
}
