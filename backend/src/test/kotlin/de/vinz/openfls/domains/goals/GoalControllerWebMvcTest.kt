package de.vinz.openfls.domains.goals

import de.vinz.openfls.common.web.PerformanceLoggingService
import de.vinz.openfls.domains.goals.dto.GoalDeleteResult
import de.vinz.openfls.domains.goals.service.GoalChangeService
import de.vinz.openfls.domains.goals.service.GoalService
import de.vinz.openfls.domains.permissions.service.AccessService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.mockito.BDDMockito.given
import org.mockito.kotlin.never
import org.mockito.kotlin.verify
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest
import org.springframework.test.context.bean.override.mockito.MockitoBean
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.delete

@WebMvcTest(GoalController::class)
@AutoConfigureMockMvc(addFilters = false)
class GoalControllerWebMvcTest {

    @Autowired lateinit var mockMvc: MockMvc
    @MockitoBean lateinit var goalService: GoalService
    @MockitoBean lateinit var goalChangeService: GoalChangeService
    @MockitoBean lateinit var accessService: AccessService
    @MockitoBean lateinit var performanceLoggingService: PerformanceLoggingService

    @Test
    fun delete_nonAdmin_isForbiddenWithoutCallingTheService() {
        given(accessService.isAdmin()).willReturn(false)

        mockMvc.delete("/api/goals/7").andReturn().response.let { assertThat(it.status).isEqualTo(403) }
        verify(goalChangeService, never()).delete(7)
    }

    @Test
    fun delete_goalInUse_isConflict() {
        given(accessService.isAdmin()).willReturn(true)
        given(goalChangeService.delete(7)).willReturn(GoalDeleteResult.InUse(3, 1))

        val response = mockMvc.delete("/api/goals/7").andReturn().response

        assertThat(response.status).isEqualTo(409)
        assertThat(response.contentAsString).contains("3 services").contains("1 evaluations")
    }

    @Test
    fun delete_unknownGoal_isNotFound() {
        given(accessService.isAdmin()).willReturn(true)
        given(goalChangeService.delete(7)).willReturn(GoalDeleteResult.NotFound)

        assertThat(mockMvc.delete("/api/goals/7").andReturn().response.status).isEqualTo(404)
    }
}
