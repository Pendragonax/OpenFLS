package de.vinz.openfls.common.web

import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity

/** 409 für Löschungen, die an abhängigen Daten scheitern: stabiler Code `delete.in_use`, damit Oberflächen gezielt reagieren. */
object DeleteConflictResponse {
    const val IN_USE = "delete.in_use"

    /** [usages]: Bezeichnung der abhängigen Daten und ihre Anzahl; Einträge mit 0 werden ausgelassen. */
    fun inUse(subject: String, usages: Map<String, Long>): ResponseEntity<Map<String, String>> {
        val used = usages.filterValues { it > 0 }.entries.joinToString(", ") { "${it.value} ${it.key}" }.replace(Regex(", (?=[^,]*$)"), " and ")
        return ResponseEntity.status(HttpStatus.CONFLICT).body(
            mapOf("code" to IN_USE, "message" to "$subject is in use by $used and cannot be deleted")
        )
    }
}
