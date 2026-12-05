package de.vinz.openfls.logging

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.ValueSource

class ExceptionMessageSanitizerTest {

    /** Typen, deren Meldung Werte oder Eingaben zitiert; jede Klasse muss auf dem Classpath existieren. */
    @ParameterizedTest
    @ValueSource(
        strings = [
            "org.springframework.dao.DataIntegrityViolationException",
            "org.springframework.orm.jpa.JpaSystemException",
            "org.hibernate.exception.ConstraintViolationException",
            "java.sql.SQLIntegrityConstraintViolationException",
            "jakarta.validation.ConstraintViolationException",
            "org.springframework.web.bind.MethodArgumentNotValidException",
            "org.springframework.web.method.annotation.MethodArgumentTypeMismatchException",
            "org.springframework.http.converter.HttpMessageNotReadableException",
            "org.springframework.beans.TypeMismatchException",
            "org.springframework.core.convert.ConversionFailedException",
            "org.springframework.validation.BindException",
            "com.fasterxml.jackson.core.JsonParseException",
            "java.lang.NumberFormatException",
            "java.time.format.DateTimeParseException",
            "org.springframework.security.core.userdetails.UsernameNotFoundException",
        ],
    )
    fun sanitize_typesQuotingInput_areMasked(className: String) {
        assertThat(Class.forName(className)).isNotNull
        assertThat(ExceptionMessageSanitizer.sanitize(className, "contains max@example.org")).isEqualTo(ExceptionMessageSanitizer.MASKED)
    }

    @Test
    fun sanitize_applicationMessage_staysReadable() {
        assertThat(ExceptionMessageSanitizer.sanitize("de.vinz.openfls.SomeException", "end before start")).isEqualTo("end before start")
    }

    @Test
    fun sanitize_nullMessage_staysNull() {
        assertThat(ExceptionMessageSanitizer.sanitize("java.lang.IllegalStateException", null)).isNull()
    }
}
