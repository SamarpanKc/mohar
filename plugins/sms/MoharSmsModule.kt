package com.samarpan.mohar

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.provider.Telephony
import androidx.core.app.NotificationManagerCompat
import com.facebook.react.bridge.*
import java.util.concurrent.Executors

class MoharSmsModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    private val executor = Executors.newSingleThreadExecutor()
    override fun getName() = "MoharSms"

    // Fixed 200-row pages, ordered by immutable provider ID. Recheck permission on every page.
    @ReactMethod
    fun readPage(start: Double, end: Double, afterId: String, promise: Promise) {
        if (context.checkSelfPermission(Manifest.permission.READ_SMS) != PackageManager.PERMISSION_GRANTED) {
            promise.reject("sms_denied", "SMS permission is required")
            return
        }
        if (!start.isFinite() || !end.isFinite() || start < 0 || end <= start || afterId.toLongOrNull() == null) {
            promise.reject("invalid_range", "Invalid SMS range")
            return
        }
        executor.execute {
            try {
                val result = Arguments.createArray()
                val cursor = context.contentResolver.query(
                    Telephony.Sms.Inbox.CONTENT_URI,
                    arrayOf("_id", "address", "body", "date"),
                    "date >= ? AND date < ? AND _id > ?",
                    arrayOf(start.toLong().toString(), end.toLong().toString(), afterId),
                    "_id ASC"
                ) ?: throw IllegalStateException("SMS provider unavailable")
                cursor.use {
                    var count = 0
                    while (count < 200 && it.moveToNext()) {
                        val row = Arguments.createMap()
                        row.putString("id", it.getString(0))
                        row.putString("sender", it.getString(1) ?: "")
                        row.putString("body", it.getString(2) ?: "")
                        row.putDouble("timestamp", it.getLong(3).toDouble())
                        result.pushMap(row)
                        count++
                    }
                }
                promise.resolve(result)
            } catch (_: SecurityException) {
                promise.reject("sms_denied", "SMS permission was removed")
            } catch (_: Exception) {
                // Never pass provider exceptions or message contents to JS/logging.
                promise.reject("sms_read_failed", "Could not read SMS")
            }
        }
    }

    // One "new payment" alert, replaced by the next one. Text is built in JS from parsed fields.
    @ReactMethod
    fun notifyPayment(title: String, text: String, url: String) {
        if (Build.VERSION.SDK_INT >= 33 &&
            context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        try {
            val manager = context.getSystemService(NotificationManager::class.java) ?: return
            if (Build.VERSION.SDK_INT >= 26 && manager.getNotificationChannel(CHANNEL) == null) {
                manager.createNotificationChannel(NotificationChannel(CHANNEL, "New payments", NotificationManager.IMPORTANCE_DEFAULT))
            }
            val open = Intent(Intent.ACTION_VIEW, Uri.parse(url))
                .setPackage(context.packageName)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            val pending = PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            @Suppress("DEPRECATION")
            val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(context, CHANNEL) else Notification.Builder(context)
            val notification = builder
                .setSmallIcon(context.applicationInfo.icon)
                .setContentTitle(title)
                .setContentText(text)
                .setContentIntent(pending)
                .setAutoCancel(true)
                .build()
            manager.notify(NOTIFICATION_ID, notification)
        } catch (_: Exception) {
            // An alert is a nicety; the payment is already saved.
        }
    }

    private companion object {
        const val CHANNEL = "payments"
        const val NOTIFICATION_ID = 7101
    }

    // Evening reminder (MoharReminder.kt): on/off and time, set again here and after restarts.
    @ReactMethod
    fun setReminder(enabled: Boolean, hour: Double, minute: Double) {
        MoharReminder.prefs(context).edit()
            .putBoolean("enabled", enabled)
            .putInt("hour", hour.toInt().coerceIn(0, 23))
            .putInt("minute", minute.toInt().coerceIn(0, 59))
            .apply()
        MoharReminder.schedule(context)
    }

    /** Tonight's line, written by JS from today's numbers; only parsed totals, never message text. */
    @ReactMethod
    fun saveReminderDraft(date: String, title: String, text: String, fallbackTitle: String, fallbackText: String) {
        MoharReminder.prefs(context).edit()
            .putString("draftDate", date)
            .putString("title", title)
            .putString("text", text)
            .putString("fallbackTitle", fallbackTitle)
            .putString("fallbackText", fallbackText)
            .apply()
    }

    /** Opening the app in the evening means today was checked; that night's reminder is skipped. */
    @ReactMethod
    fun markOpened(at: Double) {
        MoharReminder.prefs(context).edit().putLong("openedAt", at.toLong()).apply()
    }

    @ReactMethod
    fun reminderShownAt(promise: Promise) {
        promise.resolve(MoharReminder.prefs(context).getLong("shownAt", 0L).toDouble())
    }

    // Payment alerts (MoharAlerts.kt): notification access is a switch in Android settings, not a dialog.
    @ReactMethod
    fun alertAccess(promise: Promise) {
        promise.resolve(NotificationManagerCompat.getEnabledListenerPackages(context).contains(context.packageName))
    }

    /** Mohar's own switch where Android offers it (11+), else the list of apps. */
    @ReactMethod
    fun openAlertAccess(promise: Promise) {
        val component = ComponentName(context, MoharAlertListener::class.java).flattenToString()
        val detail = Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
            .putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, component)
        val list = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
        for (intent in if (Build.VERSION.SDK_INT >= 30) listOf(detail, list) else listOf(list)) {
            try {
                context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                promise.resolve(true)
                return
            } catch (_: Exception) {
                // Some phones leave out the detail screen; try the list.
            }
        }
        promise.resolve(false)
    }

    /** Alerts kept while Mohar couldn't start in the background; removed once read. */
    @ReactMethod
    fun takeAlerts(promise: Promise) {
        val queued = MoharAlerts.takeQueued(context)
        val result = Arguments.createArray()
        for (i in 0 until queued.length()) {
            val item = queued.getJSONObject(i)
            result.pushMap(Arguments.createMap().apply {
                putString("key", item.getString("key"))
                putString("sender", item.getString("sender"))
                putString("body", item.getString("body"))
                putDouble("timestamp", item.getDouble("timestamp"))
            })
        }
        promise.resolve(result)
    }

    override fun invalidate() {
        executor.shutdown()
        super.invalidate()
    }
}

