package de.vinz.openfls.domains.documents.service

/**
 * Ablageort der Dokumentinhalte. Bewusst als Schnittstelle gehalten: Heute liegen die Inhalte in MySQL (ein Backup
 * genügt); bei großen Mengen kann eine Dateisystem-Variante die Datenbank entlasten, ohne dass sich Services oder API ändern.
 */
interface DocumentContentStore {
    fun write(documentId: Long, content: ByteArray)
    fun read(documentId: Long): ByteArray?
    fun delete(documentId: Long)
}
