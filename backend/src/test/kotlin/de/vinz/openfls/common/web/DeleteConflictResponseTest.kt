package de.vinz.openfls.common.web

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class DeleteConflictResponseTest {
    @Test
    fun inUse_returns409WithStableCodeAndOnlyNonZeroUsages() {
        val response = DeleteConflictResponse.inUse("hour type", mapOf("services" to 7L, "goal hours" to 0L, "hour corridors" to 1L))

        assertThat(response.statusCode.value()).isEqualTo(409)
        assertThat(response.body).containsEntry("code", "delete.in_use")
        assertThat(response.body!!["message"]).isEqualTo("hour type is in use by 7 services and 1 hour corridors and cannot be deleted")
    }
}
