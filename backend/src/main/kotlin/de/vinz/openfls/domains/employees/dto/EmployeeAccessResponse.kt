package de.vinz.openfls.domains.employees.dto

import com.fasterxml.jackson.annotation.JsonInclude
import de.vinz.openfls.domains.employees.entity.EmployeeAccess

data class EmployeeAccessResponse(
    val id: Long = 0,
    /** Nur für Admins und die Person selbst; sonst fehlt das Feld im JSON (siehe [EmployeeViewer]). */
    @field:JsonInclude(JsonInclude.Include.NON_NULL)
    val username: String? = null,
    val role: Int = 3
) {
    companion object {
        fun from(access: EmployeeAccess, showUsername: Boolean): EmployeeAccessResponse {
            return EmployeeAccessResponse(
                id = access.id ?: 0,
                username = access.username.takeIf { showUsername },
                role = access.role
            )
        }
    }
}
