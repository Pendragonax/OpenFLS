package de.vinz.openfls.devsupport

import de.vinz.openfls.domains.authentication.UserRole
import de.vinz.openfls.domains.employees.dto.EmployeeCreateRequest
import de.vinz.openfls.domains.employees.dto.EmployeeCreateResult
import de.vinz.openfls.domains.employees.service.EmployeeAccessService
import de.vinz.openfls.domains.employees.service.EmployeeService
import org.slf4j.LoggerFactory
import org.springframework.boot.ApplicationArguments
import org.springframework.boot.ApplicationRunner
import org.springframework.context.annotation.Profile
import org.springframework.stereotype.Component

/**
 * Legt im Profil `dev` einen echten Administrator an, solange noch kein Zugang
 * existiert. Das Passwort entspricht dem Benutzernamen (wie bei jedem neu
 * angelegten Zugang). Nie in Staging oder Produktion aktiv.
 */
@Component
@Profile("dev")
class DevAdminSeeder(
    private val employeeAccessService: EmployeeAccessService,
    private val employeeService: EmployeeService
) : ApplicationRunner {

    private val logger = LoggerFactory.getLogger(DevAdminSeeder::class.java)

    override fun run(args: ApplicationArguments) {
        if (employeeAccessService.existsAnyAccess()) return

        val request = EmployeeCreateRequest().apply {
            firstName = "Dev"
            lastName = "Admin"
            access.username = USERNAME
            access.role = UserRole.ADMIN.id
        }
        when (val result = employeeService.create(request)) {
            is EmployeeCreateResult.Success ->
                logger.info("Dev-Administrator angelegt (Benutzername und Passwort: {})", USERNAME)
            else -> logger.warn("Dev-Administrator konnte nicht angelegt werden: {}", result)
        }
    }

    companion object {
        const val USERNAME = "devadmin"
    }
}
