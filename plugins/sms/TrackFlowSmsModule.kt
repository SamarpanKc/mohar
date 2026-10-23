package com.samarpan.trackflow

import android.Manifest
import android.content.pm.PackageManager
import android.provider.Telephony
import com.facebook.react.bridge.*
import java.util.concurrent.Executors

class TrackFlowSmsModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    private val executor = Executors.newSingleThreadExecutor()
    override fun getName() = "TrackFlowSms"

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

    override fun invalidate() {
        executor.shutdown()
        super.invalidate()
    }
}

