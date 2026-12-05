package de.vinz.openfls.common.audit

import de.vinz.openfls.domains.employees.service.EmployeeAccessService
import org.springframework.security.core.context.SecurityContextHolder
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

/**
 * Wer eine Änderung im Audit-Log gemacht hat: Vor- und Nachname der angemeldeten Mitarbeiter:in. So bleibt der Eintrag auch nach einer
 * Umbenennung des Benutzernamens lesbar. Ohne zugeordnete Mitarbeiter:in gilt der Benutzername, ohne Anmeldung „system“.
 */
@Service
class AuditActorService(private val employeeAccessService: EmployeeAccessService) {

    @Transactional(readOnly = true)
    fun currentActor(): String {
        val authentication = SecurityContextHolder.getContext().authentication
        val username = authentication?.takeIf { it.isAuthenticated && it.name != "anonymousUser" }?.name ?: return "system"
        val fullName = employeeAccessService.getEntityByUsername(username)?.employee?.let { "${it.firstname} ${it.lastname}".trim() }
        return fullName?.takeIf { it.isNotEmpty() } ?: username
    }
}
