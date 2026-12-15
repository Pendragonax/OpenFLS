package de.vinz.openfls.common.web

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.io.TempDir
import org.springframework.core.io.FileSystemResource
import org.springframework.core.io.Resource
import org.springframework.web.servlet.resource.ResourceResolverChain
import org.mockito.kotlin.mock
import java.nio.file.Path
import kotlin.io.path.createDirectories
import kotlin.io.path.writeText

class SinglePageAppResourceResolverTest {

    private val resolver = WebConfiguration.SinglePageAppResourceResolver()

    private fun resolve(path: String, location: FileSystemResource): Resource? =
        resolver.resolveResource(null, path, listOf(location), mock<ResourceResolverChain>())

    private fun location(root: Path) = FileSystemResource(root.toString() + "/")

    @Test
    fun getResource_existingFile_returnsFile(@TempDir root: Path) {
        root.resolve("index.html").writeText("index")
        root.resolve("main.js").writeText("js")

        val result = resolve("main.js", location(root))

        assertThat(result?.filename).isEqualTo("main.js")
    }

    @Test
    fun getResource_angularDeepLink_returnsIndexHtml(@TempDir root: Path) {
        root.resolve("index.html").writeText("index")

        val result = resolve("clients/5", location(root))

        assertThat(result?.filename).isEqualTo("index.html")
    }

    @Test
    fun getResource_reactDeepLink_returnsV2IndexHtml(@TempDir root: Path) {
        root.resolve("index.html").writeText("angular")
        root.resolve("v2").createDirectories()
        root.resolve("v2/index.html").writeText("react")

        val result = resolve("v2/login", location(root))

        assertThat(result?.file?.readText()).isEqualTo("react")
    }

    @Test
    fun getResource_reactDeepLinkWithoutV2Build_returnsNull(@TempDir root: Path) {
        root.resolve("index.html").writeText("angular")

        assertThat(resolve("v2/login", location(root))).isNull()
    }

    @Test
    fun getResource_missingFileWithExtension_returnsNull(@TempDir root: Path) {
        root.resolve("index.html").writeText("index")

        assertThat(resolve("missing.js", location(root))).isNull()
    }

    @Test
    fun getResource_unknownApiPath_returnsNull(@TempDir root: Path) {
        root.resolve("index.html").writeText("index")
        root.resolve("api").createDirectories()

        assertThat(resolve("api/unknown", location(root))).isNull()
    }

    @Test
    fun getResource_withoutIndexHtml_returnsNull(@TempDir root: Path) {
        assertThat(resolve("clients/5", location(root))).isNull()
    }
}
