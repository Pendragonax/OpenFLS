package de.vinz.openfls.domains.plannedServices

import com.fasterxml.jackson.databind.ObjectMapper
import de.vinz.openfls.common.web.PerformanceLoggingService
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceCancelResult
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceCreateRequest
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceReactivateResult
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceScopeResponse
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceUpdateRequest
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceUpdateResult
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceCreateResult
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceGetResult
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceTakeOverPrefillResult
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceTakeOverRequest
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceTakeOverResult
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceCalendarResponse
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceCalendarResult
import de.vinz.openfls.domains.plannedServices.service.PlannedServiceCalendarService
import de.vinz.openfls.domains.plannedServices.service.PlannedServiceService
import de.vinz.openfls.domains.plannedServices.service.PlannedServiceTakeOverService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.mockito.BDDMockito.given
import org.mockito.kotlin.any
import org.mockito.kotlin.eq
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest
import org.springframework.http.MediaType
import org.springframework.test.context.bean.override.mockito.MockitoBean
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import org.springframework.test.web.servlet.put
import java.time.LocalDate

@WebMvcTest(PlannedServiceController::class)
@AutoConfigureMockMvc(addFilters = false)
class PlannedServiceControllerWebMvcTest {

    @Autowired lateinit var mockMvc: MockMvc
    @Autowired lateinit var objectMapper: ObjectMapper
    @MockitoBean lateinit var plannedServiceService: PlannedServiceService
    @MockitoBean lateinit var plannedServiceTakeOverService: PlannedServiceTakeOverService
    @MockitoBean lateinit var plannedServiceCalendarService: PlannedServiceCalendarService
    @MockitoBean lateinit var performanceLoggingService: PerformanceLoggingService

    private fun post(): Int {
        val result = mockMvc.post("/api/planned_services") {
            contentType = MediaType.APPLICATION_JSON
            content = objectMapper.writeValueAsString(PlannedServiceCreateRequest(assistancePlanId = 1, title = "T"))
        }.andReturn()
        return result.response.status
    }

    @Test
    fun create_overlap_returnsConflictWithCodeAndDates() {
        given(plannedServiceService.create(any())).willReturn(PlannedServiceCreateResult.Overlap(listOf(LocalDate.of(2026, 5, 6))))

        val result = mockMvc.post("/api/planned_services") {
            contentType = MediaType.APPLICATION_JSON
            content = objectMapper.writeValueAsString(PlannedServiceCreateRequest(assistancePlanId = 1, title = "T"))
        }.andReturn()

        assertThat(result.response.status).isEqualTo(409)
        assertThat(result.response.contentAsString).contains("planned_service.overlap").contains("2026-05-06")
    }

    @Test
    fun create_forbidden_returns403() {
        given(plannedServiceService.create(any())).willReturn(PlannedServiceCreateResult.Forbidden)

        assertThat(post()).isEqualTo(403)
    }

    @Test
    fun create_intervalOutOfRange_returns400() {
        val result = mockMvc.post("/api/planned_services") {
            contentType = MediaType.APPLICATION_JSON
            content = objectMapper.writeValueAsString(PlannedServiceCreateRequest(assistancePlanId = 1, intervalCount = 0))
        }.andReturn()

        assertThat(result.response.status).isEqualTo(400)
    }

    @Test
    fun getById_notFound_returns404() {
        given(plannedServiceService.getById(5)).willReturn(PlannedServiceGetResult.NotFound)

        val result = mockMvc.get("/api/planned_services/5").andReturn()

        assertThat(result.response.status).isEqualTo(404)
    }

    @Test
    fun cancel_withScope_returnsCounts() {
        given(plannedServiceService.cancel(5, PlannedServiceScope.ALL)).willReturn(PlannedServiceCancelResult.Success(PlannedServiceScopeResponse(3, 1)))

        val result = mockMvc.post("/api/planned_services/5/cancel") {
            contentType = MediaType.APPLICATION_JSON
            content = """{"scope":"ALL"}"""
        }.andReturn()

        assertThat(result.response.status).isEqualTo(200)
        assertThat(result.response.contentAsString).contains("\"affected\":3").contains("\"skippedTakenOver\":1")
    }

    @Test
    fun cancel_notCancellable_returns409() {
        given(plannedServiceService.cancel(5, PlannedServiceScope.THIS)).willReturn(PlannedServiceCancelResult.NotCancellable)

        val result = mockMvc.post("/api/planned_services/5/cancel") {
            contentType = MediaType.APPLICATION_JSON
            content = """{"scope":"THIS"}"""
        }.andReturn()

        assertThat(result.response.status).isEqualTo(409)
    }

    @Test
    fun reactivate_overlap_returns409WithCode() {
        given(plannedServiceService.reactivate(5, PlannedServiceScope.THIS))
            .willReturn(PlannedServiceReactivateResult.Overlap(listOf(LocalDate.of(2026, 5, 11))))

        val result = mockMvc.post("/api/planned_services/5/reactivate") {
            contentType = MediaType.APPLICATION_JSON
            content = """{"scope":"THIS"}"""
        }.andReturn()

        assertThat(result.response.status).isEqualTo(409)
        assertThat(result.response.contentAsString).contains("planned_service.overlap").contains("2026-05-11")
    }

    @Test
    fun update_notFound_returns404() {
        given(plannedServiceService.update(eq(5L), any())).willReturn(PlannedServiceUpdateResult.NotFound)

        val result = mockMvc.put("/api/planned_services/5") {
            contentType = MediaType.APPLICATION_JSON
            content = objectMapper.writeValueAsString(PlannedServiceUpdateRequest(title = "T"))
        }.andReturn()

        assertThat(result.response.status).isEqualTo(404)
    }

    @Test
    fun update_notEditable_returns409() {
        given(plannedServiceService.update(eq(5L), any())).willReturn(PlannedServiceUpdateResult.NotEditable)

        val result = mockMvc.put("/api/planned_services/5") {
            contentType = MediaType.APPLICATION_JSON
            content = objectMapper.writeValueAsString(PlannedServiceUpdateRequest(title = "T"))
        }.andReturn()

        assertThat(result.response.status).isEqualTo(409)
    }

    @Test
    fun takeOver_alreadyTakenOver_returns409WithCode() {
        given(plannedServiceTakeOverService.takeOver(eq(5L), any())).willReturn(PlannedServiceTakeOverResult.AlreadyTakenOver)

        val result = mockMvc.post("/api/planned_services/5/take_over") {
            contentType = MediaType.APPLICATION_JSON
            content = objectMapper.writeValueAsString(PlannedServiceTakeOverRequest(title = "T", hourTypeId = 1))
        }.andReturn()

        assertThat(result.response.status).isEqualTo(409)
        assertThat(result.response.contentAsString).contains("planned_service.taken_over")
    }

    @Test
    fun takeOver_forbiddenAndInvalidRange_mapToStatus() {
        given(plannedServiceTakeOverService.takeOver(eq(5L), any())).willReturn(PlannedServiceTakeOverResult.Forbidden)
        given(plannedServiceTakeOverService.takeOver(eq(6L), any())).willReturn(PlannedServiceTakeOverResult.InvalidTimeRange)
        val body = objectMapper.writeValueAsString(PlannedServiceTakeOverRequest(title = "T", hourTypeId = 1))

        val forbidden = mockMvc.post("/api/planned_services/5/take_over") { contentType = MediaType.APPLICATION_JSON; content = body }.andReturn()
        val invalid = mockMvc.post("/api/planned_services/6/take_over") { contentType = MediaType.APPLICATION_JSON; content = body }.andReturn()

        assertThat(forbidden.response.status).isEqualTo(403)
        assertThat(invalid.response.status).isEqualTo(400)
    }

    @Test
    fun takeOverPrefill_cancelled_returns409WithCode() {
        given(plannedServiceTakeOverService.getPrefillById(5)).willReturn(PlannedServiceTakeOverPrefillResult.Cancelled)

        val result = mockMvc.get("/api/planned_services/5/take_over").andReturn()

        assertThat(result.response.status).isEqualTo(409)
        assertThat(result.response.contentAsString).contains("planned_service.cancelled")
    }

    @Test
    fun calendarMe_parsesIsoDateAndReturnsWeek() {
        val monday = LocalDate.of(2026, 5, 4)
        given(plannedServiceCalendarService.getMyWeek(LocalDate.of(2026, 5, 6))).willReturn(
            PlannedServiceCalendarResult.Success(PlannedServiceCalendarResponse(monday, monday.plusDays(6), emptyList(), emptyList()))
        )

        val result = mockMvc.get("/api/planned_services/calendar/me/2026-05-06").andReturn()

        assertThat(result.response.status).isEqualTo(200)
        assertThat(result.response.contentAsString).contains("\"weekStart\":\"2026-05-04\"").contains("\"weekEnd\":\"2026-05-10\"")
    }

    @Test
    fun calendarInstitutionClientEmployee_mapForbiddenAndNotFound() {
        val date = LocalDate.of(2026, 5, 6)
        given(plannedServiceCalendarService.getInstitutionWeek(1, date)).willReturn(PlannedServiceCalendarResult.Forbidden)
        given(plannedServiceCalendarService.getClientWeek(2, date)).willReturn(PlannedServiceCalendarResult.NotFound)
        given(plannedServiceCalendarService.getEmployeeWeek(3, date)).willReturn(PlannedServiceCalendarResult.Forbidden)

        assertThat(mockMvc.get("/api/planned_services/calendar/institution/1/2026-05-06").andReturn().response.status).isEqualTo(403)
        assertThat(mockMvc.get("/api/planned_services/calendar/client/2/2026-05-06").andReturn().response.status).isEqualTo(404)
        assertThat(mockMvc.get("/api/planned_services/calendar/employee/3/2026-05-06").andReturn().response.status).isEqualTo(403)
    }
}
