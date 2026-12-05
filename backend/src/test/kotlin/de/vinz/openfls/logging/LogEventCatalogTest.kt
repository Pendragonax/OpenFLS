package de.vinz.openfls.logging

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import java.nio.file.Files
import java.nio.file.Path

/** Haelt den Event-Katalog im Logging-Guide und den im Code verwendeten Ereignisnamen deckungsgleich. */
class LogEventCatalogTest {
    private val callStart = Regex("StructuredLog\\.(audit|error|event)\\(")
    private val literal = Regex("\"([a-z][a-z_]*(?:\\.[a-z_]+)+)\"")

    /** Ereignisse, die `StructuredLog` selbst erzeugt (keine Literale an der Aufrufstelle). */
    private val builtIn = setOf("http.request.completed", "input.validation.failed", "performance.operation.timed")

    private fun eventNamesInCode(): Set<String> {
        val names = mutableSetOf<String>()
        Files.walk(Path.of("src/main/kotlin")).use { files ->
            files.filter { it.toString().endsWith(".kt") && it.fileName.toString() != "StructuredLog.kt" }.forEach { file ->
                val text = Files.readString(file)
                callStart.findAll(text).forEach { call ->
                    // Aufrufargumente bis zur schliessenden Klammer (flach genug fuer die vorhandenen Aufrufe).
                    val args = text.substring(call.range.last + 1).take(260)
                    val first = literal.find(args)?.groupValues?.get(1) ?: return@forEach
                    names += first
                    // Variante `if (…) "a" else "b"`
                    Regex("\\belse\\s+\"([a-z][a-z_]*(?:\\.[a-z_]+)+)\"").find(args.take(args.indexOf(',', args.indexOf(first)).coerceAtLeast(0) + 80))
                        ?.let { names += it.groupValues[1] }
                }
            }
        }
        return names
    }

    @Test
    fun everyEventNameUsedInCode_isListedInTheGuide() {
        val guide = Files.readString(Path.of("../docs/logging-guide.md"))
        val names = eventNamesInCode() + builtIn

        assertThat(names).hasSizeGreaterThan(20)
        assertThat(names.filterNot { guide.contains("`$it`") }).`as`("Ereignisse ohne Eintrag im Event-Katalog").isEmpty()
    }
}
