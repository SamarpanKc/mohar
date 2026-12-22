package com.samarpan.mohar

import android.app.Notification
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

// Alerts from wallet and bank apps. Only alerts that mention an amount reach JS
// (onNewAlert in src/features/capture/live.ts); everything else is dropped here, unread.
// Never add a messages app: Google Play bans getting SMS any other way than the SMS
// permission, so bank SMS is read only with READ_SMS (MoharSmsModule.kt).
object MoharAlerts {
    // Wallet and bank apps, named the way their SMS senders are, so the SMS formats apply.
    private val APP_SENDERS = mapOf(
        "com.f1soft.esewa" to "ESEWA",
        "com.khalti" to "KHALTI",
        "com.f1soft.nabilmbank" to "NABIL",
        "com.swifttechnology.globalsmart" to "GIBL",
        "com.f1soft.machmobilebanking.activities.main" to "MBL",
    )
    private val MONEY = Regex("(?i)(?:NPR|NRs|Rs|USD|EUR|GBP|AUD|रु|रू)\\.?\\s*[:\\-]?\\s*[\\d०-९]")
    private const val OLD_PREFS = "mohar_alerts"
    private const val MAX_QUEUED = 50

    fun watches(packageName: String) = packageName in APP_SENDERS

    /** The payment in one notification, or nothing. */
    fun read(sbn: StatusBarNotification): List<Bundle> {
        val pkg = sbn.packageName
        val sender = APP_SENDERS[pkg] ?: return emptyList()
        val notification = sbn.notification ?: return emptyList()
        if (notification.flags and Notification.FLAG_GROUP_SUMMARY != 0) return emptyList()
        val extras = notification.extras ?: return emptyList()
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
        // In-app alerts often put the headline in the title ("Funds Received!").
        val body = listOf(title, text(extras)).filter { it.isNotEmpty() }.joinToString(". ")
        if (!MONEY.containsMatchIn(body)) return emptyList()
        val time = notification.`when`.takeIf { it > 0 } ?: sbn.postTime
        return listOf(Bundle().apply {
            // A later update of the same notification: same key, saved once.
            putString("key", "alert:$pkg:$time")
            putString("sender", sender)
            putString("body", body)
            putDouble("timestamp", time.toDouble())
        })
    }

    private fun text(extras: Bundle): String =
        (extras.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: extras.getCharSequence(Notification.EXTRA_TEXT))?.toString()?.trim().orEmpty()

    /** Hands alerts to JS now, or keeps them until Mohar next opens if Android refuses a background start. */
    fun deliver(context: Context, alerts: List<Bundle>) {
        for (alert in alerts) {
            try {
                context.startService(Intent(context, MoharAlertTaskService::class.java).putExtras(alert))
                HeadlessJsTaskService.acquireWakeLockNow(context)
            } catch (_: Exception) {
                queue(context, alert)
            }
        }
    }

    // Raw alert text, so it lives in the no-backup folder: Android never copies that to a
    // Google backup or a new phone. Removed once read.
    private fun file(context: Context) = File(context.noBackupFilesDir, "mohar_alerts.json")

    private fun stored(context: Context): JSONArray {
        val list = try { JSONArray(file(context).readText()) } catch (_: Exception) { JSONArray() }
        // Up to 1.0.4 the queue was in shared preferences, which backups include.
        val old = context.getSharedPreferences(OLD_PREFS, Context.MODE_PRIVATE).getString("queue", null) ?: return list
        return try { JSONArray(old).also { for (i in 0 until list.length()) it.put(list.get(i)) } } catch (_: Exception) { list }
    }

    @Synchronized
    private fun queue(context: Context, alert: Bundle) {
        val list = stored(context)
        list.put(JSONObject().apply {
            put("key", alert.getString("key")); put("sender", alert.getString("sender"))
            put("body", alert.getString("body")); put("timestamp", alert.getDouble("timestamp"))
        })
        while (list.length() > MAX_QUEUED) list.remove(0)
        file(context).writeText(list.toString())
        context.deleteSharedPreferences(OLD_PREFS)
    }

    @Synchronized
    fun takeQueued(context: Context): JSONArray {
        val list = stored(context)
        file(context).delete()
        context.deleteSharedPreferences(OLD_PREFS)
        return list
    }
}

/** Turned on by you in Android's notification access settings; Android binds it. */
class MoharAlertListener : NotificationListenerService() {
    override fun onListenerConnected() {
        // Alerts still in the shade when access is turned on.
        val active = try { activeNotifications } catch (_: Exception) { null } ?: return
        val alerts = active.filter { MoharAlerts.watches(it.packageName) }.flatMap { MoharAlerts.read(it) }
        MoharAlerts.deliver(applicationContext, alerts)
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null || !MoharAlerts.watches(sbn.packageName)) return
        MoharAlerts.deliver(applicationContext, MoharAlerts.read(sbn))
    }
}

// Runs the JS task "MoharNewAlert" with one alert (src/features/capture/alerts.ts).
class MoharAlertTaskService : HeadlessJsTaskService() {
    override fun getTaskConfig(intent: Intent?): HeadlessJsTaskConfig? {
        val extras = intent?.extras ?: return null
        return HeadlessJsTaskConfig("MoharNewAlert", Arguments.fromBundle(extras), 30_000, true)
    }
}
