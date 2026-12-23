package expo.modules.buildompush

import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class BuildomPushModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("BuildomPush")

    // Saves the values for later starts and starts Firebase now. False means not until the next start.
    AsyncFunction("configure") { values: Map<String, String> ->
      val context = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()
      FirebaseSetup.save(context, values)
      FirebaseSetup.start(context)
    }
  }
}
