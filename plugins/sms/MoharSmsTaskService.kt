package com.samarpan.mohar

import android.content.Intent
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig

// Runs the JS task "MoharNewSms" (src/features/capture/live.ts). Allowed in the
// foreground too, so one path handles the app open, in the background, or closed.
class MoharSmsTaskService : HeadlessJsTaskService() {
    override fun getTaskConfig(intent: Intent?): HeadlessJsTaskConfig =
        HeadlessJsTaskConfig("MoharNewSms", Arguments.createMap(), 30_000, true)
}
