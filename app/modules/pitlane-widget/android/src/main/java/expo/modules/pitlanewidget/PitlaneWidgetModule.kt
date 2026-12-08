package expo.modules.pitlanewidget

import android.appwidget.AppWidgetManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class PitlaneWidgetModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PitlaneWidget")

    /** Keeps the lines and redraws every placed widget. Returns how many are on the home screen. */
    Function("update") { json: String ->
      val context = appContext.reactContext ?: return@Function 0
      PitlaneWidget.save(context, json)
      val ids = PitlaneWidget.ids(context)
      PitlaneWidget.render(context, AppWidgetManager.getInstance(context), ids)
      ids.size
    }
  }
}
