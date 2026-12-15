package com.samarpan.mohar

import android.Manifest
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import java.util.Calendar

// The evening reminder. JS writes tonight's line ahead of time (on every open and
// after every SMS scan), so the alarm only shows it: no app code has to start in
// the background, which Android often refuses for alarms.
object MoharReminder {
    const val ACTION = "mohar.EVENING_REMINDER"
    private const val PREFS = "mohar_reminder"
    private const val CHANNEL = "evening"
    private const val NOTIFICATION_ID = 7102
    // Opening the app after this hour counts as having checked today.
    private const val CHECKED_FROM_HOUR = 18
    // How late Android may deliver it: 8:30 pm shows by 8:45 pm.
    private const val WINDOW_MS = 15 * 60 * 1000L

    fun prefs(context: Context): SharedPreferences = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private fun pending(context: Context): PendingIntent = PendingIntent.getBroadcast(
        context, 0,
        Intent(context, MoharReminderReceiver::class.java).setAction(ACTION),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

    /**
     * The next one only, at the chosen time in the phone's current time zone. Set again after
     * each reminder and when the time zone or clock changes, so travel and daylight saving
     * keep it at 8:30 pm local. A window, not exact, so no exact-alarm permission is needed.
     */
    fun schedule(context: Context) {
        val manager = context.getSystemService(AlarmManager::class.java) ?: return
        val p = prefs(context)
        manager.cancel(pending(context))
        if (!p.getBoolean("enabled", false)) return
        val next = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, p.getInt("hour", 20))
            set(Calendar.MINUTE, p.getInt("minute", 30))
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
            if (timeInMillis <= System.currentTimeMillis()) add(Calendar.DAY_OF_YEAR, 1)
        }
        manager.setWindow(AlarmManager.RTC_WAKEUP, next.timeInMillis, WINDOW_MS, pending(context))
    }

    fun show(context: Context) {
        val p = prefs(context)
        if (!p.getBoolean("enabled", false)) return
        val now = Calendar.getInstance()
        val checkedFrom = (now.clone() as Calendar).apply {
            set(Calendar.HOUR_OF_DAY, CHECKED_FROM_HOUR)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }.timeInMillis
        if (p.getLong("openedAt", 0L) >= checkedFrom) return
        val today = String.format("%04d-%02d-%02d", now.get(Calendar.YEAR), now.get(Calendar.MONTH) + 1, now.get(Calendar.DAY_OF_MONTH))
        // A line written on an earlier day has old numbers: use the plain one instead.
        val fresh = p.getString("draftDate", "") == today
        val title = (if (fresh) p.getString("title", null) else null) ?: p.getString("fallbackTitle", null) ?: return
        val text = (if (fresh) p.getString("text", null) else null) ?: p.getString("fallbackText", null) ?: return
        if (Build.VERSION.SDK_INT >= 33 &&
            context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        try {
            val manager = context.getSystemService(NotificationManager::class.java) ?: return
            if (Build.VERSION.SDK_INT >= 26 && manager.getNotificationChannel(CHANNEL) == null) {
                manager.createNotificationChannel(NotificationChannel(CHANNEL, "Evening reminder", NotificationManager.IMPORTANCE_DEFAULT))
            }
            val open = Intent(Intent.ACTION_VIEW, Uri.parse("mohar:///?bell=1"))
                .setPackage(context.packageName)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            val tap = PendingIntent.getActivity(context, 1, open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            @Suppress("DEPRECATION")
            val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(context, CHANNEL) else Notification.Builder(context)
            val notification = builder
                .setSmallIcon(context.applicationInfo.icon)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(Notification.BigTextStyle().bigText(text))
                .setContentIntent(tap)
                .setAutoCancel(true)
                .build()
            manager.notify(NOTIFICATION_ID, notification)
            p.edit().putLong("shownAt", System.currentTimeMillis()).apply()
        } catch (_: Exception) {
            // A missed reminder is harmless; tomorrow's alarm tries again.
        }
    }
}

/** The alarm itself, then the next one; set again after a restart, an update, or a time zone or clock change. */
class MoharReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            MoharReminder.ACTION -> {
                MoharReminder.show(context)
                MoharReminder.schedule(context)
            }
            Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED,
            Intent.ACTION_TIMEZONE_CHANGED, Intent.ACTION_TIME_CHANGED -> MoharReminder.schedule(context)
        }
    }
}
