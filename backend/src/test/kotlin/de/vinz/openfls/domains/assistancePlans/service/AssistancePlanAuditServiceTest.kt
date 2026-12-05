package de.vinz.openfls.domains.assistancePlans.service

import de.vinz.openfls.common.audit.AuditActorService
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanAuditAction
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanAuditLog
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanAuditSubject
import de.vinz.openfls.domains.assistancePlans.repository.AssistancePlanAuditLogRepository
import de.vinz.openfls.domains.employees.entity.Employee
import de.vinz.openfls.domains.employees.entity.EmployeeAccess
import de.vinz.openfls.domains.employees.service.EmployeeAccessService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.extension.ExtendWith
import org.mockito.Mock
import org.mockito.junit.jupiter.MockitoExtension
import org.mockito.kotlin.argumentCaptor
import org.mockito.kotlin.verify
import org.mockito.kotlin.whenever
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken
import org.springframework.security.core.context.SecurityContextHolder
import java.time.Clock
import java.time.Instant
import java.time.ZoneId

@ExtendWith(MockitoExtension::class)
class AssistancePlanAuditServiceTest {

    @Mock lateinit var repository: AssistancePlanAuditLogRepository
    @Mock lateinit var employeeAccessService: EmployeeAccessService

    private lateinit var service: AssistancePlanAuditService
    private val entries = listOf(AuditEntry(AssistancePlanAuditAction.UPDATE, AssistancePlanAuditSubject.PLAN, field = "END", before = "a", after = "b"))

    @BeforeEach
    fun setUp() {
        service = AssistancePlanAuditService(repository, AuditActorService(employeeAccessService), Clock.fixed(Instant.parse("2026-12-08T10:30:00Z"), ZoneId.of("UTC")))
    }

    @AfterEach
    fun clear() = SecurityContextHolder.clearContext()

    private fun loginAs(username: String) {
        SecurityContextHolder.getContext().authentication = UsernamePasswordAuthenticationToken(username, "x", emptyList())
    }

    private fun recordedActors(): List<String> {
        val saved = argumentCaptor<List<AssistancePlanAuditLog>>()
        verify(repository).saveAll(saved.capture())
        return saved.firstValue.map { it.actor }
    }

    @Test
    fun record_storesFirstAndLastNameOfTheEmployee() {
        loginAs("erika.muster")
        whenever(employeeAccessService.getEntityByUsername("erika.muster")).thenReturn(EmployeeAccess(username = "erika.muster", employee = Employee(firstname = "Erika", lastname = "Muster")))

        service.record(5, entries)

        assertThat(recordedActors()).containsExactly("Erika Muster")
    }

    @Test
    fun record_fallsBackToTheUsernameWithoutEmployee() {
        loginAs("admin")
        whenever(employeeAccessService.getEntityByUsername("admin")).thenReturn(null)

        service.record(5, entries)

        assertThat(recordedActors()).containsExactly("admin")
    }

    @Test
    fun record_withoutLoginIsSystem() {
        service.record(5, entries)

        assertThat(recordedActors()).containsExactly("system")
    }
}
