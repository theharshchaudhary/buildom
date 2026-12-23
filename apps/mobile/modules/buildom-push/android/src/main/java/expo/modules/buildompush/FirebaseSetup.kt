package expo.modules.buildompush

import android.content.Context
import android.util.Log
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions

/**
 * Starts Firebase from values the server sent, instead of a google-services.json
 * built into the APK. Staff can then set up or change the Firebase project in the
 * admin panel without a new build.
 */
internal object FirebaseSetup {
  private const val PREFS = "buildom.push"
  val KEYS = listOf("projectId", "appId", "apiKey", "senderId")

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  /** True when Firebase runs with the saved values. */
  fun start(context: Context): Boolean {
    val saved = prefs(context)
    val v = KEYS.associateWith { saved.getString(it, null) ?: return false }
    val running = FirebaseApp.getApps(context).firstOrNull { it.name == FirebaseApp.DEFAULT_APP_NAME }
    if (running != null) {
      // Another project was entered since the app started. It applies from the next start.
      return running.options.applicationId == v["appId"] && running.options.apiKey == v["apiKey"]
    }
    return try {
      FirebaseApp.initializeApp(
        context,
        FirebaseOptions.Builder()
          .setProjectId(v["projectId"])
          .setApplicationId(v.getValue("appId"))
          .setApiKey(v.getValue("apiKey"))
          .setGcmSenderId(v["senderId"])
          .build()
      )
      true
    } catch (e: Exception) {
      // Bad values must not stop the app from opening.
      Log.w("BuildomPush", "Firebase did not start", e)
      false
    }
  }

  fun save(context: Context, values: Map<String, String>) {
    prefs(context).edit().apply { KEYS.forEach { putString(it, values[it]) } }.apply()
  }
}
