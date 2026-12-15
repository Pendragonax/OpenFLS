package de.vinz.openfls.domains.authentication.service

/** Passwortregeln wie in den Oberflächen: mindestens 9 Zeichen, Klein- und Großbuchstabe, Zahl und ein Sonderzeichen aus `$ @ ! % * ? &`. */
object PasswordPolicy {
    private const val MIN_LENGTH = 9
    private const val SPECIAL_CHARACTERS = "$@!%*?&"

    fun isValid(password: String): Boolean =
        password.length >= MIN_LENGTH &&
            password.any { it in 'a'..'z' } &&
            password.any { it in 'A'..'Z' } &&
            password.any { it in '0'..'9' } &&
            password.any { it in SPECIAL_CHARACTERS }
}
