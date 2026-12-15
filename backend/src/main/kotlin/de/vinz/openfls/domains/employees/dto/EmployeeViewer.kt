package de.vinz.openfls.domains.employees.dto

/** Wer eine Mitarbeiter:in liest; bestimmt, ob der Benutzername mitgeliefert wird. */
data class EmployeeViewer(val id: Long, val isAdmin: Boolean) {
    fun mayReadUsernameOf(employeeId: Long): Boolean = isAdmin || id == employeeId
}
