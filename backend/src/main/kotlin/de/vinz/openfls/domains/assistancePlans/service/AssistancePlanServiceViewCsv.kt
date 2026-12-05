package de.vinz.openfls.domains.assistancePlans.service

/**
 * CSV der Ansichten wie im bisherigen Angular-Export: nur die Datenzeilen ohne Kopfzeile, Semikolon als Trenner,
 * Zahlen mit Komma, Zellen mit Anführungszeichen, Komma, Semikolon oder Zeilenumbruch in Anführungszeichen.
 */
object AssistancePlanServiceViewCsv {

    fun format(rows: List<List<String>>): String = rows.joinToString("\n") { row -> row.joinToString(";") { formatCell(it) } }

    private fun formatCell(cell: String): String {
        var text = cell.replace("\"", "\"\"")
        if (text.isNotEmpty() && text.toDoubleOrNull() != null) text = text.replace('.', ',')
        return if (text.any { it == '"' || it == ';' || it == ',' || it == '\n' }) "\"$text\"" else text
    }
}
