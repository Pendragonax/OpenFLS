package de.vinz.openfls.domains.employees.dto

import de.vinz.openfls.domains.permissions.dto.PermissionRequest
import jakarta.validation.constraints.NotEmpty
import jakarta.validation.constraints.NotNull

class EmployeeUpdateRequest {
    var id: Long = 0

    @field:NotEmpty
    var firstName: String = ""

    @field:NotEmpty
    var lastName: String = ""

    var phonenumber: String = ""

    var email: String = ""

    var description: String = ""

    /** Vollständiger Stand: nicht enthaltene Bereiche verlieren ihre Rechte. Pflichtfeld, damit ein Weglassen nicht alles entzieht. */
    @field:NotNull
    var permissions: List<PermissionRequest>? = null

    var unprofessionals: List<UnprofessionalRequest> = listOf()
}
