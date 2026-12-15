import org.jetbrains.kotlin.gradle.dsl.JvmTarget
import org.jetbrains.kotlin.gradle.tasks.KotlinCompile

plugins {
    id("org.springframework.boot") version "3.5.16"
    id("io.spring.dependency-management") version "1.1.7"
    jacoco
    kotlin("jvm") version "2.3.21"
    kotlin("plugin.spring") version "2.3.21"
    kotlin("plugin.jpa") version "2.3.21"
    id("dev.detekt") version "2.0.0-alpha.3"
}

group = "de.vinz"
version = "3.1.0"
description = "Application for documenting Fls"

java {
    toolchain {
        languageVersion.set(JavaLanguageVersion.of(21))
    }
}

repositories {
    mavenCentral()
}

val flywayVersion = "13.4.0"
val mysqlConnectorVersion = "26.7.0"
val commonsCsvVersion = "1.14.1"
val mockitoKotlinVersion = "6.3.0"
val archUnitVersion = "1.4.1"
val springdocVersion = "2.8.17"

dependencies {
    implementation("org.springframework.boot:spring-boot-starter-data-jpa")
    implementation("org.springframework.boot:spring-boot-starter-web")
    implementation("org.springframework.boot:spring-boot-starter-websocket")
    implementation("org.springframework.session:spring-session-core")
    developmentOnly("org.springframework.boot:spring-boot-devtools")
    implementation("org.springframework.boot:spring-boot-starter-security")
    implementation("org.springframework.boot:spring-boot-starter-oauth2-resource-server")
    implementation("org.springframework.boot:spring-boot-starter-validation")

    implementation("org.flywaydb:flyway-core:$flywayVersion")
    implementation("org.flywaydb:flyway-mysql:$flywayVersion")
    runtimeOnly("com.mysql:mysql-connector-j:$mysqlConnectorVersion")
    implementation("com.fasterxml.jackson.module:jackson-module-kotlin")
    implementation("org.jetbrains.kotlin:kotlin-reflect")
    implementation("org.jetbrains.kotlin:kotlin-stdlib-jdk8")
    implementation("org.apache.commons:commons-csv:$commonsCsvVersion")
    // OpenAPI-Beschreibung der REST-API (nur JSON, ohne Swagger UI); siehe application.properties.
    implementation("org.springdoc:springdoc-openapi-starter-webmvc-api:$springdocVersion")

    testImplementation("org.springframework.security:spring-security-test")
    testImplementation("org.springframework.boot:spring-boot-starter-test")
    testImplementation("org.springframework.restdocs:spring-restdocs-mockmvc")
    testImplementation("org.mockito.kotlin:mockito-kotlin:$mockitoKotlinVersion")
    testImplementation("com.h2database:h2")
    testImplementation("com.tngtech.archunit:archunit-junit5:$archUnitVersion")
}

tasks.withType<KotlinCompile>().configureEach {
    compilerOptions {
        freeCompilerArgs.add("-Xjsr305=strict")
        jvmTarget.set(JvmTarget.JVM_21)
    }
}

// Das gebaute Angular-Frontend (ng build -> frontend/dist/openfls/browser) wird,
// falls vorhanden, als Static Resource ins Backend-Jar uebernommen. Das Frontend
// wird hier bewusst nicht gebaut; fehlt es, entsteht ein reines Backend-Jar.
val frontendDist = layout.projectDirectory.dir("../frontend/dist/openfls/browser")

// Optionales alternatives React-Frontend (frontend-v2, Vite-Build mit base /v2/):
// wird, falls gebaut, unter /v2/ ausgeliefert. Fehlt es, gibt es nur Angular.
val frontendV2Dist = layout.projectDirectory.dir("../frontend-v2/dist")

tasks.processResources {
    from(frontendDist) {
        into("static")
    }
    from(frontendV2Dist) {
        into("static/v2")
    }
}

// Nur das ausfuehrbare Boot-Jar bauen: Das "-plain.jar" wird nicht gebraucht und
// wuerde im Dockerfile das "COPY build/libs/*.jar app.jar" mehrdeutig machen.
tasks.jar {
    enabled = false
}

tasks.withType<Test>().configureEach {
    useJUnitPlatform()
    // LogEventCatalogTest liest den Event-Katalog; Gradle muss den Test bei Aenderungen neu ausfuehren.
    inputs.file("../docs/logging-guide.md").withPropertyName("loggingGuide")
    finalizedBy(tasks.jacocoTestReport)
}

tasks.jacocoTestReport {
    dependsOn(tasks.test)
    reports {
        xml.required.set(true)
        html.required.set(true)
        csv.required.set(false)
    }
}

tasks.register("coverage") {
    group = "verification"
    description = "Runs the backend tests and creates the JaCoCo coverage report."
    dependsOn(tasks.jacocoTestReport)
}

detekt {
    buildUponDefaultConfig = false
    config.setFrom(files("config/detekt/detekt.yml"))
    source.setFrom(files("src/main/kotlin", "src/test/kotlin"))
}
