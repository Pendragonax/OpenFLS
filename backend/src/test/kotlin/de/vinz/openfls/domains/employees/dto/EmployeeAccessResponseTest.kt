package de.vinz.openfls.domains.employees.dto

import com.fasterxml.jackson.databind.ObjectMapper
import de.vinz.openfls.domains.employees.entity.EmployeeAccess
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class EmployeeAccessResponseTest {

    private val mapper = ObjectMapper()
    private val access = EmployeeAccess(id = 4, username = "maxmuster", password = "secret", role = 3)

    @Test
    fun from_withoutUsernameVisibility_omitsTheFieldInJson() {
        val json = mapper.readTree(mapper.writeValueAsString(EmployeeAccessResponse.from(access, showUsername = false)))

        assertThat(json.has("username")).isFalse()
        assertThat(json["role"].asInt()).isEqualTo(3)
        assertThat(json.has("password")).isFalse()
    }

    @Test
    fun from_withUsernameVisibility_containsTheUsername() {
        val json = mapper.readTree(mapper.writeValueAsString(EmployeeAccessResponse.from(access, showUsername = true)))

        assertThat(json["username"].asText()).isEqualTo("maxmuster")
    }

    @Test
    fun viewer_mayReadUsername_onlyForAdminOrSelf() {
        assertThat(EmployeeViewer(1, isAdmin = true).mayReadUsernameOf(9)).isTrue()
        assertThat(EmployeeViewer(9, isAdmin = false).mayReadUsernameOf(9)).isTrue()
        assertThat(EmployeeViewer(1, isAdmin = false).mayReadUsernameOf(9)).isFalse()
    }
}
