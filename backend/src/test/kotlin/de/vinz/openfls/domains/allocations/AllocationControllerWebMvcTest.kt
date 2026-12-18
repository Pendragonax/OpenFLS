package de.vinz.openfls.domains.allocations

import com.fasterxml.jackson.databind.ObjectMapper
import de.vinz.openfls.common.web.PerformanceLoggingService
import de.vinz.openfls.domains.allocations.dto.AllocationCoverageResponse
import de.vinz.openfls.domains.allocations.dto.AllocationCoverageResult
import de.vinz.openfls.domains.allocations.dto.AllocationDeleteResult
import de.vinz.openfls.domains.allocations.dto.ClientAllocationResult
import de.vinz.openfls.domains.allocations.dto.AllocationGranularity
import de.vinz.openfls.domains.allocations.dto.AllocationHistoryResult
import de.vinz.openfls.domains.allocations.dto.AllocationOverviewResult
import de.vinz.openfls.domains.allocations.dto.AllocationSaveRequest
import de.vinz.openfls.domains.allocations.dto.AllocationSaveResult
import de.vinz.openfls.domains.allocations.dto.AllocationSetResponse
import de.vinz.openfls.domains.allocations.dto.AllocationShareRequest
import de.vinz.openfls.domains.allocations.dto.AllocationTimelineResult
import de.vinz.openfls.domains.allocations.dto.EmployeeAllocationResult
import de.vinz.openfls.domains.allocations.dto.EmployeeCoverageResult
import de.vinz.openfls.domains.allocations.service.AllocationCoverageService
import de.vinz.openfls.domains.allocations.service.AllocationEmployeeViewService
import de.vinz.openfls.domains.allocations.service.AllocationEvaluationService
import de.vinz.openfls.domains.allocations.service.AllocationService
import org.junit.jupiter.api.Test
import org.mockito.kotlin.any
import org.mockito.kotlin.eq
import org.mockito.kotlin.isNull
import org.mockito.kotlin.verify
import org.mockito.kotlin.whenever
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest
import org.springframework.http.MediaType
import org.springframework.test.context.bean.override.mockito.MockitoBean
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.delete
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.put
import java.time.LocalDate

@WebMvcTest(AllocationController::class)
@AutoConfigureMockMvc(addFilters = false)
class AllocationControllerWebMvcTest {

    @Autowired
    lateinit var mockMvc: MockMvc

    @Autowired
    lateinit var objectMapper: ObjectMapper

    @MockitoBean
    lateinit var allocationService: AllocationService

    @MockitoBean
    lateinit var evaluationService: AllocationEvaluationService

    @MockitoBean
    lateinit var employeeViewService: AllocationEmployeeViewService

    @MockitoBean
    lateinit var coverageService: AllocationCoverageService

    @MockitoBean
    lateinit var performanceLoggingService: PerformanceLoggingService

    private fun body(vararg shares: Pair<Long, Int>) = objectMapper.writeValueAsString(
        AllocationSaveRequest(LocalDate.of(2026, 3, 1), shares.map { AllocationShareRequest(it.first, it.second) })
    )

    private fun save(result: AllocationSaveResult) = mockMvc.put("/api/allocations/assistance_plan/5") {
        contentType = MediaType.APPLICATION_JSON
        content = body(7L to 100)
        whenever(allocationService.save(eq(5L), any())).thenReturn(result)
    }

    private fun delete(result: AllocationDeleteResult) = mockMvc.delete("/api/allocations/assistance_plan/5?validFrom=2026-03-01") {
        whenever(allocationService.delete(5L, LocalDate.of(2026, 3, 1))).thenReturn(result)
    }

    @Test
    fun delete_success_isNoContent() {
        delete(AllocationDeleteResult.Success).andExpect { status { isNoContent() } }
    }

    @Test
    fun delete_otherResults_mapToStatusAndCode() {
        delete(AllocationDeleteResult.PlanNotFound).andExpect { status { isNotFound() } }
        delete(AllocationDeleteResult.StandNotFound).andExpect { status { isNotFound() } }
        delete(AllocationDeleteResult.Forbidden).andExpect { status { isForbidden() } }
        delete(AllocationDeleteResult.Disabled).andExpect { status { isConflict() }; jsonPath("$.code") { value("allocation.disabled") } }
        delete(AllocationDeleteResult.PlanNotEditable).andExpect { status { isConflict() }; jsonPath("$.code") { value("allocation.plan_not_editable") } }
    }

    @Test
    fun save_success_returnsSet() {
        save(AllocationSaveResult.Success(AllocationSetResponse(5, LocalDate.of(2026, 3, 1), emptyList())))
            .andExpect { status { isOk() }; jsonPath("$.assistancePlanId") { value(5) } }
    }

    @Test
    fun save_sumNot100_isBadRequestWithCode() {
        save(AllocationSaveResult.SumNot100(99))
            .andExpect { status { isBadRequest() }; jsonPath("$.code") { value("allocation.sum") } }
    }

    @Test
    fun save_employeeNotEligible_isBadRequestWithEmployeeIds() {
        save(AllocationSaveResult.EmployeeNotEligible(listOf(9)))
            .andExpect {
                status { isBadRequest() }
                jsonPath("$.code") { value("allocation.employee") }
                jsonPath("$.employeeIds[0]") { value(9) }
            }
    }

    @Test
    fun save_otherValidationResults_mapToTheirCodes() {
        listOf(
            AllocationSaveResult.DateOutsidePlan to "allocation.date",
            AllocationSaveResult.InvalidPercent to "allocation.percent",
            AllocationSaveResult.DuplicateEmployee to "allocation.duplicate_employee"
        ).forEach { (result, code) ->
            save(result).andExpect { status { isBadRequest() }; jsonPath("$.code") { value(code) } }
        }
    }

    @Test
    fun save_disabledAndNotEditable_areConflicts() {
        save(AllocationSaveResult.Disabled)
            .andExpect { status { isConflict() }; jsonPath("$.code") { value("allocation.disabled") } }
        save(AllocationSaveResult.PlanNotEditable)
            .andExpect { status { isConflict() }; jsonPath("$.code") { value("allocation.plan_not_editable") } }
    }

    @Test
    fun save_forbiddenAndNotFound() {
        save(AllocationSaveResult.Forbidden).andExpect { status { isForbidden() } }
        save(AllocationSaveResult.PlanNotFound).andExpect { status { isNotFound() } }
    }

    @Test
    fun overview_mapsResults() {
        whenever(evaluationService.getOverviewByInstitutionId(1, false)).thenReturn(AllocationOverviewResult.Forbidden)
        mockMvc.get("/api/allocations/institution/1").andExpect { status { isForbidden() } }

        whenever(evaluationService.getOverviewByInstitutionId(1, false)).thenReturn(AllocationOverviewResult.Disabled)
        mockMvc.get("/api/allocations/institution/1")
            .andExpect { status { isConflict() }; jsonPath("$.code") { value("allocation.disabled") } }

        whenever(evaluationService.getOverviewByInstitutionId(1, true)).thenReturn(AllocationOverviewResult.Disabled)
        mockMvc.get("/api/allocations/institution/1?ended=true").andExpect { status { isConflict() } }
        verify(evaluationService).getOverviewByInstitutionId(1, true)

        whenever(evaluationService.getOverviewByInstitutionId(1, false)).thenReturn(AllocationOverviewResult.InstitutionNotFound)
        mockMvc.get("/api/allocations/institution/1").andExpect { status { isNotFound() } }
    }

    @Test
    fun timeline_passesParametersWithDefaults() {
        whenever(evaluationService.getTimelineByInstitutionId(1, AllocationGranularity.MONTH, null, 9, null))
            .thenReturn(AllocationTimelineResult.InvalidRange)
        mockMvc.get("/api/allocations/institution/1/timeline")
            .andExpect { status { isBadRequest() }; jsonPath("$.code") { value("allocation.range") } }

        whenever(evaluationService.getTimelineByInstitutionId(1, AllocationGranularity.WEEK, LocalDate.of(2026, 3, 2), 4, 7))
            .thenReturn(AllocationTimelineResult.Forbidden)
        mockMvc.get("/api/allocations/institution/1/timeline?granularity=WEEK&from=2026-03-02&periods=4&employeeId=7")
            .andExpect { status { isForbidden() } }
    }

    @Test
    fun history_mapsResults() {
        whenever(allocationService.getAuditHistoryByAssistancePlanId(5)).thenReturn(AllocationHistoryResult.Success(emptyList()))
        mockMvc.get("/api/allocations/assistance_plan/5/history").andExpect { status { isOk() } }

        whenever(allocationService.getAuditHistoryByAssistancePlanId(5)).thenReturn(AllocationHistoryResult.Forbidden)
        mockMvc.get("/api/allocations/assistance_plan/5/history").andExpect { status { isForbidden() } }
    }

    @Test
    fun own_returnsList() {
        whenever(employeeViewService.getAllocationsOfCurrentEmployee()).thenReturn(emptyList())

        mockMvc.get("/api/allocations/me").andExpect { status { isOk() }; jsonPath("$") { isArray() } }
    }

    @Test
    fun byClient_mapsResults() {
        whenever(evaluationService.getPlansByClientId(3)).thenReturn(ClientAllocationResult.Forbidden)
        mockMvc.get("/api/allocations/client/3").andExpect { status { isForbidden() } }

        whenever(evaluationService.getPlansByClientId(3)).thenReturn(ClientAllocationResult.Success(emptyList()))
        mockMvc.get("/api/allocations/client/3").andExpect { status { isOk() } }
    }

    @Test
    fun byEmployee_mapsResults() {
        whenever(employeeViewService.getAllocationsByEmployeeId(7)).thenReturn(EmployeeAllocationResult.Forbidden)
        mockMvc.get("/api/allocations/employee/7").andExpect { status { isForbidden() } }

        whenever(employeeViewService.getAllocationsByEmployeeId(7)).thenReturn(EmployeeAllocationResult.EmployeeNotFound)
        mockMvc.get("/api/allocations/employee/7").andExpect { status { isNotFound() } }

        whenever(employeeViewService.getAllocationsByEmployeeId(7)).thenReturn(EmployeeAllocationResult.Success(emptyList()))
        mockMvc.get("/api/allocations/employee/7").andExpect { status { isOk() } }
    }

    @Test
    fun coverage_success_returnsTheCoverageOfTheGivenWeek() {
        whenever(coverageService.getCoverageByInstitutionId(1L, LocalDate.of(2026, 3, 11))).thenReturn(
            AllocationCoverageResult.Success(AllocationCoverageResponse(1, LocalDate.of(2026, 3, 9), LocalDate.of(2026, 3, 15), 30, emptyList()))
        )

        mockMvc.get("/api/allocations/institution/1/coverage?week=2026-03-11").andExpect {
            status { isOk() }
            jsonPath("$.weekStart") { value("2026-03-09") }
            jsonPath("$.thresholdMinutes") { value(30) }
        }
    }

    @Test
    fun coverage_otherResults_mapToStatus() {
        whenever(coverageService.getCoverageByInstitutionId(2L, null)).thenReturn(AllocationCoverageResult.InstitutionNotFound)
        whenever(coverageService.getCoverageByInstitutionId(3L, null)).thenReturn(AllocationCoverageResult.Forbidden)
        whenever(coverageService.getCoverageByInstitutionId(4L, null)).thenReturn(AllocationCoverageResult.Disabled)

        mockMvc.get("/api/allocations/institution/2/coverage").andExpect { status { isNotFound() } }
        mockMvc.get("/api/allocations/institution/3/coverage").andExpect { status { isForbidden() } }
        mockMvc.get("/api/allocations/institution/4/coverage").andExpect {
            status { isConflict() }
            jsonPath("$.code") { value("allocation.disabled") }
        }
    }

    @Test
    fun ownCoverage_isReturned() {
        whenever(coverageService.getCoverageOfCurrentEmployee(isNull())).thenReturn(emptyList())

        mockMvc.get("/api/allocations/me/coverage").andExpect { status { isOk() } }
    }

    @Test
    fun employeeCoverage_mapsResultsToStatus() {
        whenever(coverageService.getCoverageByEmployeeId(7L, null)).thenReturn(EmployeeCoverageResult.Success(emptyList()))
        whenever(coverageService.getCoverageByEmployeeId(8L, null)).thenReturn(EmployeeCoverageResult.EmployeeNotFound)
        whenever(coverageService.getCoverageByEmployeeId(9L, null)).thenReturn(EmployeeCoverageResult.Forbidden)

        mockMvc.get("/api/allocations/employee/7/coverage").andExpect { status { isOk() } }
        mockMvc.get("/api/allocations/employee/8/coverage").andExpect { status { isNotFound() } }
        mockMvc.get("/api/allocations/employee/9/coverage").andExpect { status { isForbidden() } }
    }
}
