package in.slv.universalsync

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import android.view.ViewGroup
import android.widget.Button
import android.widget.CheckBox
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import org.json.JSONArray

class MainActivity : Activity() {
    private val prefs by lazy { getSharedPreferences("slv_sync", MODE_PRIVATE) }
    private val selectedPackages = mutableSetOf<String>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        selectedPackages.addAll(prefs.getStringSet("allowed_packages", emptySet()) ?: emptySet())
        render()
    }

    private fun render() {
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(28, 28, 28, 28)
        }
        root.addView(TextView(this).apply { text = "SLV Universal Sync"; textSize = 24f })
        root.addView(TextView(this).apply {
            text = "Select only payment apps whose transaction notifications you want SLV to inspect."
            textSize = 14f
            setPadding(0, 12, 0, 16)
        })
        root.addView(Button(this).apply {
            text = "Enable Notification Access"
            setOnClickListener { startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)) }
        })
        root.addView(TextView(this).apply {
            text = "Choose payment app(s)"
            textSize = 18f
            setPadding(0, 20, 0, 8)
        })

        val status = TextView(this).apply { setPadding(0, 12, 0, 8) }
        val launcherIntent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val apps = packageManager.queryIntentActivities(launcherIntent, 0)
            .map { it.activityInfo.applicationInfo }
            .distinctBy { it.packageName }
            .filter { it.packageName != packageName }
            .sortedBy { packageManager.getApplicationLabel(it).toString().lowercase() }

        apps.forEach { app ->
            val pkg = app.packageName
            root.addView(CheckBox(this).apply {
                text = packageManager.getApplicationLabel(app).toString()
                isChecked = selectedPackages.contains(pkg)
                setOnCheckedChangeListener { _, checked ->
                    if (checked) selectedPackages.add(pkg) else selectedPackages.remove(pkg)
                }
            })
        }

        root.addView(Button(this).apply {
            text = "Save selected apps"
            setOnClickListener {
                prefs.edit().putStringSet("allowed_packages", selectedPackages.toSet()).apply()
                status.text = "Saved ${selectedPackages.size} selected app(s)."
            }
        })
        status.text = "Selected apps: ${selectedPackages.size}"
        root.addView(status)

        root.addView(Button(this).apply {
            text = "Refresh captured candidates"
            setOnClickListener { status.text = "Captured candidates: ${readEvents().length()}" }
        })
        root.addView(Button(this).apply {
            text = "Clear local candidates"
            setOnClickListener {
                prefs.edit().remove("captured_events").apply()
                status.text = "Local candidates cleared."
            }
        })
        root.addView(TextView(this).apply {
            text = "Privacy: notification text is processed in memory only. The app stores only amount, possible reference, status candidate, selected app package and time. No OTP, PIN, password or full notification text is stored or sent."
            textSize = 12f
            setPadding(0, 18, 0, 0)
        })

        setContentView(ScrollView(this).apply { addView(root, ViewGroup.LayoutParams(-1, -2)) })
    }

    private fun readEvents(): JSONArray = try {
        JSONArray(prefs.getString("captured_events", "[]"))
    } catch (_: Exception) {
        JSONArray()
    }
}