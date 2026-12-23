package expo.modules.buildompush

import android.app.Application
import android.content.Context
import expo.modules.core.interfaces.ApplicationLifecycleListener
import expo.modules.core.interfaces.Package

/** A notification can start the app in the background, with no JavaScript running, so Firebase starts here. */
class BuildomPushPackage : Package {
  override fun createApplicationLifecycleListeners(context: Context): List<ApplicationLifecycleListener> =
    listOf(object : ApplicationLifecycleListener {
      override fun onCreate(application: Application) {
        FirebaseSetup.start(application)
      }
    })
}
