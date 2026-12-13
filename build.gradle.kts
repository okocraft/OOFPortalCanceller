plugins {
    alias(libs.plugins.paperPlugin)
}

group = "net.okocraft.oofportalcanceller"
version = "1.0.0"

repositories {
    mavenCentral()
}

paperPlugin {
    paper(libs.paper.api)
    jarName = "OOFPortalCanceller-${project.version}"
}

dependencies {
    implementation(libs.mcmsgdef)
}
