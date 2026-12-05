package de.vinz.openfls.domains.assistancePlans

import de.vinz.openfls.common.web.PerformanceLoggingService
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanGoalActivityEntryResponse
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanGoalActivityResponse
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanGoalActivityResult
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanGoalActivityService
import de.vinz.openfls.domains.permissions.service.AccessService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.mockito.BDDMockito.given
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest
import org.springframework.test.context.bean.override.mockito.MockitoBean
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get

@WebMvcTest(AssistancePlanGoalActivityController::class)
@AutoConfigureMockMvc(addFilters = false)
class AssistancePlanGoalActivityControllerWebMvcTest {

    @Autowired lateinit var mockMvc: MockMvc
    @MockitoBean lateinit var assistancePlanGoalActivityService: AssistancePlanGoalActivityService
    @MockitoBean lateinit var accessService: AccessService
    @MockitoBean lateinit var performanceLoggingService: PerformanceLoggingService

    @BeforeEach
    fun setUp() {
        given(accessService.getId()).willReturn(4L)
        given(accessService.getReadRightsInstitutionIds()).willReturn(listOf(10L))
        given(accessService.isAdmin()).willReturn(false)
    }

    @Test
    fun success_returnsGoalsAndTotalForTheCurrentUser() {
        given(assistancePlanGoalActivityService.getGoalActivityByAssistancePlanId(5, 4L, listOf(10L), false)).willReturn(
            AssistancePlanGoalActivityResult.Success(AssistancePlanGoalActivityResponse(listOf(AssistancePlanGoalActivityEntryResponse(1, 3, null, null)), 8))
        )

        val response = mockMvc.get("/api/assistance_plans/5/goal_activity").andReturn().response

        assertThat(response.status).isEqualTo(200)
        assertThat(response.contentAsString).isEqualTo("""{"goals":[{"id":1,"serviceCount":3,"lastServiceDate":null,"lastEvaluation":null}],"serviceTotal":8}""")
    }

    @Test
    fun unknownPlan_returnsNotFound() {
        given(assistancePlanGoalActivityService.getGoalActivityByAssistancePlanId(5, 4L, listOf(10L), false)).willReturn(AssistancePlanGoalActivityResult.NotFound)

        assertThat(mockMvc.get("/api/assistance_plans/5/goal_activity").andReturn().response.status).isEqualTo(404)
    }
}
