package expo.modules.tripservice

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager

/**
 * Keeps Pitlane running while it records a trip or waits for the car to move off, with the
 * screen off or another app in front. A foreground service of type connectedDevice (the OBD
 * adapter) stops Android from freezing the app, and a partial wake lock keeps the processor
 * awake for the readings. It does no work itself: the app's JavaScript keeps reading the car.
 */
class TripService : Service() {
  companion object {
    @Volatile var running = false
    const val CHANNEL = "trip"
    const val NOTIFICATION_ID = 4711
    const val EXTRA_TITLE = "title"
    const val EXTRA_TEXT = "text"
    /** A safety limit: a wake lock must never be held for ever. */
    const val WAKE_LOCK_MS = 6L * 60 * 60 * 1000

    /** Changes the text of the running service's notification. */
    fun post(context: Context, title: String, text: String) {
      val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      manager.notify(NOTIFICATION_ID, build(context, title, text))
    }

    fun build(context: Context, title: String, text: String): Notification {
      val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && manager.getNotificationChannel(CHANNEL) == null) {
        val channel = NotificationChannel(CHANNEL, "Trip recording", NotificationManager.IMPORTANCE_LOW)
        channel.description = "Shown while Pitlane records a trip with the screen off."
        channel.setShowBadge(false)
        manager.createNotificationChannel(channel)
      }
      val packageName = context.packageName
      val open = context.packageManager.getLaunchIntentForPackage(packageName)?.let {
        PendingIntent.getActivity(context, 0, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
      }
      // The monochrome icon expo-notifications puts in the app, or the app icon.
      val icon = context.resources.getIdentifier("notification_icon", "drawable", packageName).takeIf { it != 0 }
        ?: context.applicationInfo.icon
      @Suppress("DEPRECATION")
      val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(context, CHANNEL) else Notification.Builder(context)
      builder
        .setContentTitle(title)
        .setContentText(text)
        .setSmallIcon(icon)
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setCategory(Notification.CATEGORY_SERVICE)
      if (open != null) builder.setContentIntent(open)
      return builder.build()
    }
  }

  private var wakeLock: PowerManager.WakeLock? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val title = intent?.getStringExtra(EXTRA_TITLE) ?: "Pitlane"
    val text = intent?.getStringExtra(EXTRA_TEXT) ?: ""
    val notification = build(this, title, text)
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE)
      } else {
        startForeground(NOTIFICATION_ID, notification)
      }
    } catch (e: Exception) {
      // Refused (a missing permission, or started from the background): give up quietly.
      stopSelf()
      return START_NOT_STICKY
    }
    running = true
    if (wakeLock == null) {
      val power = getSystemService(Context.POWER_SERVICE) as PowerManager
      wakeLock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "pitlane:trip").apply {
        setReferenceCounted(false)
        acquire(WAKE_LOCK_MS)
      }
    }
    // Not restarted if Android stops it: the app would have no connection to resume with.
    return START_NOT_STICKY
  }

  override fun onDestroy() {
    running = false
    wakeLock?.let { if (it.isHeld) it.release() }
    wakeLock = null
    super.onDestroy()
  }
}
