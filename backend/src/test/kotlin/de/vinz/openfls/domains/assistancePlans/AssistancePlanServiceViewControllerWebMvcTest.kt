package de.vinz.openfls.domains.assistancePlans

import de.vinz.openfls.common.web.PerformanceLoggingService
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanServiceViewResult
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanServiceViewType
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanServiceViewService
import de.vinz.openfls.domains.permissions.service.AccessService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.mockito.BDDMockito.given
import org.mockito.kotlin.eq
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest
import org.springframework.test.context.bean.override.mockito.MockitoBean
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get

@WebMvcTest(AssistancePlanServiceViewController::class)
@AutoConfigureMockMvc(addFilters = false)
class AssistancePlanServiceViewControllerWebMvcTest {

    @Autowired lateinit var mockMvc: MockMvc
    @MockitoBean lateinit var assistancePlanServiceViewService: AssistancePlanServiceViewService
    @MockitoBean lateinit var accessService: AccessService
    @MockitoBean lateinit var performanceLoggingService: PerformanceLoggingService

    @BeforeEach
    fun setUp() {
        given(accessService.getId()).willReturn(4L)
        given(accessService.getReadRightsInstitutionIds()).willReturn(listOf(10L))
        given(accessService.isAdmin()).willReturn(false)
    }

    private fun call(type: String = "TOTAL", month: Int = 2) =
        mockMvc.get("/api/assistance_plans/5/service_view?type=$type&year=2026&month=$month").andReturn().response

    @Test
    fun success_returnsTheCsvFileForTheCurrentUser() {
        given(assistancePlanServiceViewService.getServiceView(5, AssistancePlanServiceViewType.TOTAL, 2026, 2, 4L, listOf(10L), false))
            .willReturn(AssistancePlanServiceViewResult.Success("1;;0;"))

        val response = call()

        assertThat(response.status).isEqualTo(200)
        assertThat(response.contentAsString).isEqualTo("\uFEFF1;;0;")
        assertThat(response.contentType).startsWith("text/csv")
        assertThat(response.getHeader("Content-Disposition")).contains("hilfeplan_5_gesamt_2026-02.csv")
    }

    @Test
    fun emptyMonth_returnsNoContent() {
        given(assistancePlanServiceViewService.getServiceView(5, AssistancePlanServiceViewType.TOTAL, 2026, 2, 4L, listOf(10L), false))
            .willReturn(AssistancePlanServiceViewResult.Empty)

        assertThat(call().status).isEqualTo(204)
    }

    @Test
    fun unknownPlan_returnsNotFound() {
        given(assistancePlanServiceViewService.getServiceView(eq(5L), eq(AssistancePlanServiceViewType.TOTAL), eq(2026), eq(2), eq(4L), eq(listOf(10L)), eq(false)))
            .willReturn(AssistancePlanServiceViewResult.NotFound)

        assertThat(call().status).isEqualTo(404)
    }

    @Test
    fun invalidMonth_returnsBadRequest() {
        given(assistancePlanServiceViewService.getServiceView(eq(5L), eq(AssistancePlanServiceViewType.TOTAL), eq(2026), eq(13), eq(4L), eq(listOf(10L)), eq(false)))
            .willReturn(AssistancePlanServiceViewResult.InvalidMonth)

        assertThat(call(month = 13).status).isEqualTo(400)
    }

    @Test
    fun unknownType_returnsBadRequest() {
        assertThat(call(type = "FOO").status).isEqualTo(400)
    }
}
