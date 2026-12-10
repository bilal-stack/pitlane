package expo.modules.tripservice

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class TripServiceModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("TripService")

    /** Starts the service, or changes its notification if it is running. False if Android refused. */
    Function("start") { title: String, text: String ->
      val context = appContext.reactContext ?: return@Function false
      if (TripService.running) {
        // Already in the foreground: change its text, without asking Android to start it again.
        TripService.post(context, title, text)
        return@Function true
      }
      // Android 14 lets a connectedDevice service start only once the app may use Bluetooth;
      // without that (the demo car needs no permission) it would crash, so do not start it.
      if (Build.VERSION.SDK_INT >= 34 &&
        context.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED) {
        return@Function false
      }
      val intent = Intent(context, TripService::class.java)
        .putExtra(TripService.EXTRA_TITLE, title)
        .putExtra(TripService.EXTRA_TEXT, text)
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(intent) else context.startService(intent)
        true
      } catch (e: Exception) {
        // Android 12+ refuses to start one from the background; the app tries again when opened.
        false
      }
    }

    Function("stop") {
      val context = appContext.reactContext ?: return@Function Unit
      context.stopService(Intent(context, TripService::class.java))
      Unit
    }

    Function("isRunning") { TripService.running }
  }
}
