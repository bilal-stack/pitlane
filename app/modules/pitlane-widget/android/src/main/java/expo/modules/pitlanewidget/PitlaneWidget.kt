package expo.modules.pitlanewidget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.graphics.Color
import android.widget.RemoteViews
import org.json.JSONObject

/**
 * Pitlane's home-screen widget: the car, its next service, the battery, the last trip and the
 * month. The app works the lines out (src/widget/widgetData.ts) and sends them as JSON, which is
 * kept here so the widget can redraw itself after a reboot or when it is first placed.
 */
class PitlaneWidget : AppWidgetProvider() {
  companion object {
    private const val PREFS = "pitlane_widget"
    private const val KEY = "data"
    private val LABELS = intArrayOf(R.id.pitlane_widget_label0, R.id.pitlane_widget_label1, R.id.pitlane_widget_label2, R.id.pitlane_widget_label3)
    private val VALUES = intArrayOf(R.id.pitlane_widget_value0, R.id.pitlane_widget_value1, R.id.pitlane_widget_value2, R.id.pitlane_widget_value3)

    private fun color(tone: String): Int = when (tone) {
      "bad" -> Color.parseColor("#FF5A5F")
      "warn" -> Color.parseColor("#FFB020")
      "muted" -> Color.parseColor("#8E9099")
      else -> Color.parseColor("#F5F5F7")
    }

    fun save(context: Context, json: String) {
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, json).apply()
    }

    fun ids(context: Context): IntArray =
      AppWidgetManager.getInstance(context).getAppWidgetIds(ComponentName(context, PitlaneWidget::class.java))

    /** Draws every placed widget from the saved lines. */
    fun render(context: Context, manager: AppWidgetManager, ids: IntArray) {
      if (ids.isEmpty()) return
      val views = RemoteViews(context.packageName, R.layout.pitlane_widget)
      val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null)
      if (raw != null) {
        try {
          val data = JSONObject(raw)
          views.setTextViewText(R.id.pitlane_widget_title, data.optString("title", "Pitlane"))
          val rows = data.optJSONArray("rows")
          for (i in LABELS.indices) {
            val row = rows?.optJSONObject(i)
            views.setTextViewText(LABELS[i], row?.optString("label", "") ?: "")
            views.setTextViewText(VALUES[i], row?.optString("value", "") ?: "")
            views.setTextColor(VALUES[i], color(row?.optString("tone", "ok") ?: "ok"))
          }
        } catch (e: Exception) {
          // A damaged entry: keep the layout's own text until the app sends new lines.
        }
      }
      context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
        val open = PendingIntent.getActivity(context, 0, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        views.setOnClickPendingIntent(R.id.pitlane_widget_root, open)
      }
      manager.updateAppWidget(ids, views)
    }
  }

  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    render(context, manager, ids)
  }
}
