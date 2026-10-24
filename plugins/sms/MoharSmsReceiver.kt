package com.samarpan.mohar

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.provider.Telephony
import com.facebook.react.HeadlessJsTaskService

// Wakes Mohar when an SMS from a bank-like sender arrives, even with the app closed.
// Passes no message content: the JS task reads the inbox like the import does.
class MoharSmsReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
        if (context.checkSelfPermission(Manifest.permission.READ_SMS) != PackageManager.PERMISSION_GRANTED) return
        val sender = try {
            Telephony.Sms.Intents.getMessagesFromIntent(intent)?.firstOrNull()?.originatingAddress
        } catch (_: Exception) {
            null
        } ?: return
        // People's phone numbers are never payments; short codes and sender IDs may be.
        if (PERSONAL.matches(sender.replace(SEPARATORS, ""))) return
        try {
            context.startService(Intent(context, MoharSmsTaskService::class.java))
            HeadlessJsTaskService.acquireWakeLockNow(context)
        } catch (_: Exception) {
            // Android refused a background start; the catch-up on next open finds the payment.
        }
    }

    private companion object {
        val PERSONAL = Regex("^\\+?\\d{8,}$")
        val SEPARATORS = Regex("[\\s()-]")
    }
}
