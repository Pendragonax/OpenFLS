package de.vinz.openfls.devsupport

import de.vinz.openfls.domains.authentication.UserRole
import de.vinz.openfls.domains.employees.dto.EmployeeCreateRequest
import de.vinz.openfls.domains.employees.dto.EmployeeCreateResult
import de.vinz.openfls.domains.employees.service.EmployeeAccessService
import de.vinz.openfls.domains.employees.service.EmployeeService
import org.junit.jupiter.api.Test
import org.mockito.kotlin.any
import org.mockito.kotlin.argumentCaptor
import org.mockito.kotlin.mock
import org.mockito.kotlin.never
import org.mockito.kotlin.verify
import org.mockito.kotlin.whenever
import org.assertj.core.api.Assertions.assertThat
import org.springframework.boot.DefaultApplicationArguments

class DevAdminSeederTest {

    private val accessService = mock<EmployeeAccessService>()
    private val employeeService = mock<EmployeeService>()
    private val seeder = DevAdminSeeder(accessService, employeeService)

    @Test
    fun run_withoutAccess_createsAdmin() {
        whenever(accessService.existsAnyAccess()).thenReturn(false)
        whenever(employeeService.create(any())).thenReturn(EmployeeCreateResult.UsernameTaken)

        seeder.run(DefaultApplicationArguments())

        val captor = argumentCaptor<EmployeeCreateRequest>()
        verify(employeeService).create(captor.capture())
        assertThat(captor.firstValue.access.username).isEqualTo(DevAdminSeeder.USERNAME)
        assertThat(captor.firstValue.access.role).isEqualTo(UserRole.ADMIN.id)
    }

    @Test
    fun run_withExistingAccess_createsNothing() {
        whenever(accessService.existsAnyAccess()).thenReturn(true)

        seeder.run(DefaultApplicationArguments())

        verify(employeeService, never()).create(any())
    }
}
