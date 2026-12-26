package in.slv.universalsync

import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

class NotificationCaptureService : NotificationListenerService() {
    private val prefs by lazy { getSharedPreferences("slv_sync", MODE_PRIVATE) }

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        val allowed = prefs.getStringSet("allowed_packages", emptySet()) ?: emptySet()
        if (sbn.packageName !in allowed) return

        val extras = sbn.notification.extras
        val title = extras.getCharSequence("android.title")?.toString().orEmpty()
        val text = extras.getCharSequence("android.text")?.toString().orEmpty()
        val bigText = extras.getCharSequence("android.bigText")?.toString().orEmpty()
        val combined = "$title $text $bigText".take(3000)
        val normalized = combined.lowercase(Locale.ROOT)

        val status = when {
            Regex("payment\\s+successful|transaction\\s+successful|paid\\s+successfully|payment\\s+received").containsMatchIn(normalized) -> "success_candidate"
            Regex("payment\\s+failed|transaction\\s+failed|payment\\s+declined").containsMatchIn(normalized) -> "failed_candidate"
            Regex("payment\\s+pending|transaction\\s+pending|processing").containsMatchIn(normalized) -> "pending_candidate"
            else -> return
        }

        val amountMatch = Regex("(?:₹|INR|Rs\\.?\\s?)\\s*([0-9,]+(?:\\.[0-9]{1,2})?)", RegexOption.IGNORE_CASE).find(combined)
        val amount = amountMatch?.groupValues?.getOrNull(1)?.replace(",", "")?.toBigDecimalOrNull()
        if (amount == null || amount <= java.math.BigDecimal.ZERO || amount > java.math.BigDecimal("10000000")) return

        val reference = Regex("(?:transaction\\s*(?:id|ref(?:erence)?|no\\.?|number)|utr|rrn|reference\\s*(?:id|no\\.?))\\s*[:#\\-]?\\s*([A-Z0-9][A-Z0-9\\-]{5,})", RegexOption.IGNORE_CASE)
            .find(combined)?.groupValues?.getOrNull(1)?.take(80)

        // Never persist or transmit raw notification text.
        val event = JSONObject().apply {
            put("source", "phonepe_business_android")
            put("source_package", sbn.packageName)
            put("amount", amount)
            put("currency", "INR")
            put("external_reference", reference ?: JSONObject.NULL)
            put("detected_status", status)
            put("captured_at", System.currentTimeMillis())
            put("review_status", "awaiting_review")
        }

        synchronized(this) {
            val existing = try { JSONArray(prefs.getString("captured_events", "[]")) } catch (_: Exception) { JSONArray() }
            val duplicate = (0 until existing.length()).any { index ->
                val item = existing.optJSONObject(index) ?: return@any false
                item.optString("source_package") == sbn.packageName &&
                    item.optString("external_reference") == (reference ?: "") &&
                    item.optString("amount") == amount.toPlainString() &&
                    item.optString("detected_status") == status &&
                    item.optLong("captured_at") > System.currentTimeMillis() - 120000
            }
            if (!duplicate) {
                existing.put(event)
                val trimmed = JSONArray()
                val start = maxOf(0, existing.length() - 300)
                for (i in start until existing.length()) trimmed.put(existing.get(i))
                prefs.edit().putString("captured_events", trimmed.toString()).apply()
            }
        }
    }
}