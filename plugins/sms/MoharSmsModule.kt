package com.samarpan.mohar

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Telephony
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

    override fun invalidate() {
        executor.shutdown()
        super.invalidate()
    }
}

