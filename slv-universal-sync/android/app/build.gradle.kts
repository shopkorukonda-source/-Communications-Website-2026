plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "in.slv.universalsync"
    compileSdk = 35
    defaultConfig {
        applicationId = "in.slv.universalsync"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "0.1.0"
    }
}