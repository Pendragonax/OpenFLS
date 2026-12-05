package de.vinz.openfls.domains.contingents

import de.vinz.openfls.domains.contingents.dto.ContingentCreateResult
import de.vinz.openfls.domains.contingents.dto.ContingentDeleteResult
import de.vinz.openfls.domains.contingents.dto.ContingentResponse
import de.vinz.openfls.domains.contingents.dto.ContingentUpdateResult
import de.vinz.openfls.domains.contingents.service.ContingentService
import de.vinz.openfls.domains.permissions.service.AccessService
import de.vinz.openfls.common.web.PerformanceLoggingService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.mockito.BDDMockito.given
import org.mockito.Mockito.never
import org.mockito.kotlin.any
import org.mockito.kotlin.verify
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest
import org.springframework.http.MediaType
import org.springframework.test.context.bean.override.mockito.MockitoBean
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.delete
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import org.springframework.test.web.servlet.put

@WebMvcTest(ContingentController::class)
@AutoConfigureMockMvc(addFilters = false)
class ContingentControllerWebMvcTest {

    @Autowired
    lateinit var mockMvc: MockMvc

    @MockitoBean
    lateinit var contingentService: ContingentService

    @MockitoBean
    lateinit var accessService: AccessService

    @MockitoBean
    lateinit var performanceLoggingService: PerformanceLoggingService

    @Test
    fun getByInstitutionId_adminWithIncludeArchived_forwardsOptIn() {
        // Given
        given(accessService.isAdmin()).willReturn(true)
        given(accessService.isLeader(9L)).willReturn(true)
        given(contingentService.getByInstitutionId(9L, true)).willReturn(emptyList())

        // When
        val result = mockMvc.get("/api/contingents/institution/9") {
            param("includeArchivedEmployees", "true")
        }.andReturn()

        // Then
        assertThat(result.response.status).isEqualTo(200)
        verify(contingentService).getByInstitutionId(9L, true)
    }

    @Test
    fun getByInstitutionId_nonAdminIgnoresOptIn() {
        // Given
        given(accessService.isAdmin()).willReturn(false)
        given(accessService.isLeader(9L)).willReturn(true)
        given(contingentService.getByInstitutionId(9L, false)).willReturn(emptyList())

        // When
        val result = mockMvc.get("/api/contingents/institution/9") {
            param("includeArchivedEmployees", "true")
        }.andReturn()

        // Then
        assertThat(result.response.status).isEqualTo(200)
        verify(contingentService).getByInstitutionId(9L, false)
    }

    @Test
    fun getByEmployeeId_withIncludeArchived_forwardsOptIn() {
        // Given
        given(accessService.isAdmin()).willReturn(true)
        given(accessService.getId()).willReturn(1L)
        given(accessService.canReadEmployee(7L)).willReturn(true)
        given(contingentService.getByEmployeeId(7L, true)).willReturn(emptyList())

        // When
        val result = mockMvc.get("/api/contingents/employee/7") {
            param("includeArchivedEmployees", "true")
        }.andReturn()

        // Then
        assertThat(result.response.status).isEqualTo(200)
        verify(contingentService).getByEmployeeId(7L, true)
    }

    @Test
    fun getByEmployeeId_nonAdminIgnoresOptIn() {
        // Given
        given(accessService.isAdmin()).willReturn(false)
        given(accessService.getId()).willReturn(1L)
        given(accessService.canReadEmployee(7L)).willReturn(true)
        given(contingentService.getByEmployeeId(7L, false)).willReturn(emptyList())

        // When
        val result = mockMvc.get("/api/contingents/employee/7") {
            param("includeArchivedEmployees", "true")
        }.andReturn()

        // Then
        assertThat(result.response.status).isEqualTo(200)
        verify(contingentService).getByEmployeeId(7L, false)
    }

    @Test
    fun getByInstitutionId_notLeader_returnsForbidden() {
        // Given
        given(accessService.isLeader(9L)).willReturn(false)

        // When
        val result = mockMvc.get("/api/contingents/institution/9").andReturn()

        // Then
        assertThat(result.response.status).isEqualTo(403)
        verify(contingentService, never()).getByInstitutionId(any(), any())
    }

    @Test
    fun getByEmployeeId_otherEmployeeWithoutRights_returnsForbidden() {
        // Given
        given(accessService.getId()).willReturn(1L)
        given(accessService.canReadEmployee(7L)).willReturn(false)

        // When
        val result = mockMvc.get("/api/contingents/employee/7").andReturn()

        // Then
        assertThat(result.response.status).isEqualTo(403)
        verify(contingentService, never()).getByEmployeeId(any(), any())
    }

    @Test
    fun getByEmployeeId_ownContingents_returnsOk() {
        // Given
        given(accessService.getId()).willReturn(7L)
        given(contingentService.getByEmployeeId(7L, false)).willReturn(emptyList())

        // When
        val result = mockMvc.get("/api/contingents/employee/7").andReturn()

        // Then
        assertThat(result.response.status).isEqualTo(200)
    }

    @Test
    fun create_notLeaderOfInstitution_returnsForbidden() {
        // Given
        given(accessService.isLeader(5L)).willReturn(false)

        // When
        val result = mockMvc.post("/api/contingents") {
            contentType = MediaType.APPLICATION_JSON
            content = """{"start":"2026-01-01","weeklyMinutes":600,"employeeId":1,"institutionId":5}"""
        }.andReturn()

        // Then
        assertThat(result.response.status).isEqualTo(403)
        verify(contingentService, never()).create(any())
    }

    @Test
    fun create_endBeforeStart_returnsBadRequest() {
        // Given
        given(accessService.isLeader(5L)).willReturn(true)
        given(contingentService.create(any())).willReturn(ContingentCreateResult.InvalidRange("end before start"))

        // When
        val result = mockMvc.post("/api/contingents") {
            contentType = MediaType.APPLICATION_JSON
            content = """{"start":"2026-02-01","end":"2026-01-01","weeklyMinutes":600,"employeeId":1,"institutionId":5}"""
        }.andReturn()

        // Then
        assertThat(result.response.status).isEqualTo(400)
        assertThat(result.response.contentAsString).contains("end before start")
    }

    @Test
    fun create_admin_returnsCreatedDto() {
        // Given
        given(accessService.isLeader(5L)).willReturn(true)
        given(contingentService.create(any())).willReturn(
            ContingentCreateResult.Success(ContingentResponse(id = 3, employeeId = 1, institutionId = 5))
        )

        // When
        val result = mockMvc.post("/api/contingents") {
            contentType = MediaType.APPLICATION_JSON
            content = """{"start":"2026-01-01","weeklyMinutes":600,"employeeId":1,"institutionId":5}"""
        }.andReturn()

        // Then
        assertThat(result.response.status).isEqualTo(200)
        assertThat(result.response.contentAsString).contains("\"id\":3")
    }

    @Test
    fun update_missingContingent_returnsNotFound() {
        // Given
        given(contingentService.getById(7L)).willReturn(null)

        // When
        val result = mockMvc.put("/api/contingents/7") {
            contentType = MediaType.APPLICATION_JSON
            content = """{"id":7,"start":"2026-01-01","weeklyMinutes":600,"employeeId":1,"institutionId":5}"""
        }.andReturn()

        // Then
        assertThat(result.response.status).isEqualTo(404)
        verify(contingentService, never()).update(any())
    }

    @Test
    fun update_pathIdDiffersFromRequestId_returnsBadRequest() {
        // When
        val result = mockMvc.put("/api/contingents/7") {
            contentType = MediaType.APPLICATION_JSON
            content = """{"id":8,"start":"2026-01-01","weeklyMinutes":600,"employeeId":1,"institutionId":5}"""
        }.andReturn()

        // Then
        assertThat(result.response.status).isEqualTo(400)
    }

    @Test
    fun update_notAllowedToModify_returnsForbidden() {
        // Given
        given(contingentService.getById(7L)).willReturn(ContingentResponse(id = 7, employeeId = 1, institutionId = 5))
        given(contingentService.canModifyContingent(7L)).willReturn(false)

        // When
        val result = mockMvc.put("/api/contingents/7") {
            contentType = MediaType.APPLICATION_JSON
            content = """{"id":7,"start":"2026-01-01","weeklyMinutes":600,"employeeId":1,"institutionId":5}"""
        }.andReturn()

        // Then
        assertThat(result.response.status).isEqualTo(403)
        verify(contingentService, never()).update(any())
    }

    @Test
    fun update_admin_returnsUpdatedDto() {
        // Given
        given(contingentService.getById(7L)).willReturn(ContingentResponse(id = 7, employeeId = 1, institutionId = 5))
        given(contingentService.canModifyContingent(7L)).willReturn(true)
        given(accessService.isLeader(5L)).willReturn(true)
        given(contingentService.update(any())).willReturn(
            ContingentUpdateResult.Success(ContingentResponse(id = 7, employeeId = 2, institutionId = 5))
        )

        // When
        val result = mockMvc.put("/api/contingents/7") {
            contentType = MediaType.APPLICATION_JSON
            content = """{"id":7,"start":"2026-01-01","weeklyMinutes":600,"employeeId":2,"institutionId":5}"""
        }.andReturn()

        // Then
        assertThat(result.response.status).isEqualTo(200)
        assertThat(result.response.contentAsString).contains("\"employeeId\":2")
    }

    @Test
    fun update_serviceReportsNotFound_returnsNotFound() {
        // Given
        given(contingentService.getById(7L)).willReturn(ContingentResponse(id = 7, employeeId = 1, institutionId = 5))
        given(contingentService.canModifyContingent(7L)).willReturn(true)
        given(accessService.isLeader(5L)).willReturn(true)
        given(contingentService.update(any())).willReturn(ContingentUpdateResult.NotFound)

        // When
        val result = mockMvc.put("/api/contingents/7") {
            contentType = MediaType.APPLICATION_JSON
            content = """{"id":7,"start":"2026-01-01","weeklyMinutes":600,"employeeId":1,"institutionId":5}"""
        }.andReturn()

        // Then
        assertThat(result.response.status).isEqualTo(404)
    }

    @Test
    fun update_moveToInstitutionWithoutLeadership_returnsForbidden() {
        // Given
        given(contingentService.getById(7L)).willReturn(ContingentResponse(id = 7, employeeId = 1, institutionId = 5))
        given(contingentService.canModifyContingent(7L)).willReturn(true)
        given(accessService.isLeader(9L)).willReturn(false)

        // When
        val result = mockMvc.put("/api/contingents/7") {
            contentType = MediaType.APPLICATION_JSON
            content = """{"id":7,"start":"2026-01-01","weeklyMinutes":600,"employeeId":1,"institutionId":9}"""
        }.andReturn()

        // Then
        assertThat(result.response.status).isEqualTo(403)
        verify(contingentService, never()).update(any())
    }

    @Test
    fun update_overlap_returnsConflictWithCode() {
        // Given
        given(contingentService.getById(7L)).willReturn(ContingentResponse(id = 7, employeeId = 1, institutionId = 5))
        given(contingentService.canModifyContingent(7L)).willReturn(true)
        given(accessService.isLeader(5L)).willReturn(true)
        given(contingentService.update(any())).willReturn(ContingentUpdateResult.Overlap("overlap"))

        // When
        val result = mockMvc.put("/api/contingents/7") {
            contentType = MediaType.APPLICATION_JSON
            content = """{"id":7,"start":"2026-01-01","weeklyMinutes":600,"employeeId":1,"institutionId":5}"""
        }.andReturn()

        // Then
        assertThat(result.response.status).isEqualTo(409)
        assertThat(result.response.contentAsString).contains("\"code\":\"contingent.overlap\"")
    }

    @Test
    fun create_overlap_returnsConflictWithCode() {
        // Given
        given(accessService.isLeader(5L)).willReturn(true)
        given(contingentService.create(any())).willReturn(ContingentCreateResult.Overlap("overlap"))

        // When
        val result = mockMvc.post("/api/contingents") {
            contentType = MediaType.APPLICATION_JSON
            content = """{"start":"2026-01-01","weeklyMinutes":600,"employeeId":1,"institutionId":5}"""
        }.andReturn()

        // Then
        assertThat(result.response.status).isEqualTo(409)
        assertThat(result.response.contentAsString).contains("\"code\":\"contingent.overlap\"")
    }

    @Test
    fun create_invalidMinutes_returnsBadRequest() {
        // Given
        given(accessService.isLeader(5L)).willReturn(true)
        given(contingentService.create(any())).willReturn(ContingentCreateResult.InvalidMinutes("minutes"))

        // When
        val result = mockMvc.post("/api/contingents") {
            contentType = MediaType.APPLICATION_JSON
            content = """{"start":"2026-01-01","weeklyMinutes":0,"employeeId":1,"institutionId":5}"""
        }.andReturn()

        // Then
        assertThat(result.response.status).isEqualTo(400)
    }

    @Test
    fun delete_missingContingent_returnsNotFound() {
        // Given
        given(accessService.isAdmin()).willReturn(true)
        given(contingentService.delete(7L)).willReturn(ContingentDeleteResult.NotFound)

        // When
        val result = mockMvc.delete("/api/contingents/7").andReturn()

        // Then
        assertThat(result.response.status).isEqualTo(404)
    }

    @Test
    fun delete_existingContingent_returnsDeletedDto() {
        // Given
        given(accessService.isAdmin()).willReturn(true)
        given(contingentService.delete(7L)).willReturn(
            ContingentDeleteResult.Success(ContingentResponse(id = 7, employeeId = 1, institutionId = 5))
        )

        // When
        val result = mockMvc.delete("/api/contingents/7").andReturn()

        // Then
        assertThat(result.response.status).isEqualTo(200)
        assertThat(result.response.contentAsString).contains("\"id\":7")
    }

    @Test
    fun getById_missingContingent_returnsNotFound() {
        // Given
        given(contingentService.getById(7L)).willReturn(null)

        // When
        val result = mockMvc.get("/api/contingents/7").andReturn()

        // Then
        assertThat(result.response.status).isEqualTo(404)
    }

    @Test
    fun getById_otherEmployeeNotLeader_returnsForbidden() {
        // Given
        given(contingentService.getById(7L)).willReturn(ContingentResponse(id = 7, employeeId = 1, institutionId = 5))
        given(accessService.getId()).willReturn(2L)
        given(accessService.isLeader(5L)).willReturn(false)

        // When
        val result = mockMvc.get("/api/contingents/7").andReturn()

        // Then
        assertThat(result.response.status).isEqualTo(403)
    }

    @Test
    fun getById_ownContingent_returnsOk() {
        // Given
        given(contingentService.getById(7L)).willReturn(ContingentResponse(id = 7, employeeId = 1, institutionId = 5))
        given(accessService.getId()).willReturn(1L)

        // When
        val result = mockMvc.get("/api/contingents/7").andReturn()

        // Then
        assertThat(result.response.status).isEqualTo(200)
    }

    @Test
    fun getById_leaderOfInstitution_returnsOk() {
        // Given
        given(contingentService.getById(7L)).willReturn(ContingentResponse(id = 7, employeeId = 1, institutionId = 5))
        given(accessService.getId()).willReturn(2L)
        given(accessService.isLeader(5L)).willReturn(true)

        // When
        val result = mockMvc.get("/api/contingents/7").andReturn()

        // Then
        assertThat(result.response.status).isEqualTo(200)
    }
}
