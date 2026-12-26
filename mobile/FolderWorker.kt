package com.itspsr.bharatbox

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract as Docs
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.work.*
import io.flutter.plugin.common.MethodChannel
import java.net.URL
import java.security.KeyStore
import java.security.MessageDigest
import java.util.UUID
import java.util.concurrent.TimeUnit
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.net.ssl.HttpsURLConnection
import org.json.JSONObject

private const val job = "bharatboxFolder"
private val folderLock = Any()
private fun Context.prefs() = getSharedPreferences(job, Context.MODE_PRIVATE)
private fun android.content.SharedPreferences.folders(): Set<String> =
    BackupPolicy.folders(getString("folder",null),getStringSet("folders",null))

private fun android.content.SharedPreferences.canAppend(input: JSONObject): Boolean {
    val current = open(getString("config", null) ?: return false)
    return BackupPolicy.canAppend(current.getString("mode"),current.getString("origin"),
        current.getString("cookie"),input.getString("origin"),input.getString("cookie"))
}

private fun key(): SecretKey {
    val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    (store.getKey(job, null) as? SecretKey)?.let { return it }
    return KeyGenerator.getInstance("AES", "AndroidKeyStore").apply {
        init(KeyGenParameterSpec.Builder(job, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes("GCM").setEncryptionPaddings("NoPadding").build())
    }.generateKey()
}
private fun seal(value: String): String {
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.ENCRYPT_MODE, key())
    return Base64.encodeToString(cipher.iv + cipher.doFinal(value.toByteArray()), Base64.NO_WRAP)
}
private fun open(value: String): JSONObject {
    val data = Base64.decode(value, Base64.NO_WRAP)
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, data, 0, 12))
    return JSONObject(String(cipher.doFinal(data, 12, data.size - 12), Charsets.UTF_8))
}
/** Prevent a cancelled worker from writing old-account progress back into a new job. */
private fun Context.stopFolder(expected: String? = null, status: String = "Off") = synchronized(folderLock) {
    val state = prefs()
    if (expected != null && expected != state.getString("id", null)) return@synchronized
    val old = state.folders()
    check(state.edit().clear().putString("status", status).commit())
    WorkManager.getInstance(this).cancelUniqueWork(job)
    for (folder in old) {
        runCatching {
            contentResolver.releasePersistableUriPermission(Uri.parse(folder), Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
    }
    Unit
}

class FolderPicker(private val activity: MainActivity) {
    private var pending: MethodChannel.Result? = null
    private var config: String? = null
    private var pocketTree: Uri? = null
    private var pocketPicking = false
    private val pocketFiles = mutableMapOf<String, Pair<Uri,Long>>()
    private val executor = java.util.concurrent.Executors.newSingleThreadExecutor()
    private fun scanMedia(tree: Uri): List<Map<String,Any>> {
        val resolver = activity.contentResolver
        val queue = java.util.ArrayDeque<String>()
        val visited = mutableSetOf<String>()
        queue.add(Docs.getTreeDocumentId(tree))
        val rows = mutableListOf<Map<String,Any>>()
        pocketFiles.clear()
        val columns = arrayOf(Docs.Document.COLUMN_DOCUMENT_ID, Docs.Document.COLUMN_DISPLAY_NAME,
            Docs.Document.COLUMN_MIME_TYPE, Docs.Document.COLUMN_SIZE, Docs.Document.COLUMN_LAST_MODIFIED)
        while (queue.isNotEmpty()) {
            val parent = queue.removeFirst()
            if (!visited.add(parent)) continue
            val children = Docs.buildChildDocumentsUriUsingTree(tree, parent)
            val cursor = resolver.query(children, columns, null, null, null) ?: error("Folder unavailable")
            cursor.use {
                while (it.moveToNext()) {
                    val id = it.getString(0) ?: continue
                    val name = it.getString(1) ?: continue
                    if (name.startsWith(".")) continue
                    if (it.getString(2) == Docs.Document.MIME_TYPE_DIR) {
                        queue.add(id)
                    } else if (name.substringAfterLast('.',"").lowercase() in setOf("jpg","jpeg","png","webp","mp4","mov","heic")) {
                        val length = it.getLong(3)
                        val modified = it.getLong(4)
                        if (modified > System.currentTimeMillis()-5000) continue
                        pocketFiles[id] = Docs.buildDocumentUriUsingTree(tree,id) to length
                        rows.add(mapOf("id" to id, "name" to name, "size" to length, "modified" to modified))
                    }
                }
            }
        }
        return rows
    }
    private fun stageMedia(id: String): String {
        val (uri,length) = pocketFiles.getValue(id)
        require(length in 1L..4294967295L && activity.cacheDir.usableSpace > length + 16777216L)
        val file = java.io.File.createTempFile("bb-media-", ".tmp", activity.cacheDir)
        try {
            val stream = activity.contentResolver.openInputStream(uri) ?: error("Media unavailable")
            stream.use { input ->
                file.outputStream().use { out ->
                    val buf = ByteArray(65536)
                    var total = 0L
                    while (true) {
                        val count = input.read(buf)
                        if (count < 0) break
                        total += count
                        require(total <= length)
                        out.write(buf,0,count)
                    }
                    require(total == length)
                }
            }
            return file.absolutePath
        } catch (e: Exception) { file.delete(); throw e }
    }
    fun register(channel: MethodChannel) {
        channel.setMethodCallHandler { call, reply ->
            try {
                when (call.method) {
                    "manufacturer" -> reply.success(android.os.Build.MANUFACTURER)
                    "appSettings" -> {
                        val intent=Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                            Uri.fromParts("package",activity.packageName,null))
                        val opened=runCatching { activity.startActivity(intent) }.isSuccess
                        reply.success(opened)
                    }
                    "pocketChoose" -> {
                        check(pending == null)
                        pocketPicking = true
                        pending = reply
                        activity.startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
                            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION),7821)
                    }
                    "pocketClose" -> {
                        pocketTree = null
                        executor.execute { pocketFiles.clear() }
                        reply.success(null)
                    }
                    "pocketScan", "pocketStage" -> {
                        val tree = pocketTree ?: error("Choose a folder")
                        executor.execute {
                            try {
                                val value: Any = if (call.method == "pocketScan") scanMedia(tree)
                                    else stageMedia(call.arguments as String)
                                activity.runOnUiThread { reply.success(value) }
                            } catch (_: Exception) {
                                activity.runOnUiThread { reply.error("media","Check folder access and free storage",null) }
                            }
                        }
                    }
                    "canAppend" -> {
                        val input = JSONObject(call.arguments as Map<*, *>)
                        reply.success(runCatching { activity.prefs().canAppend(input) }.getOrDefault(false))
                    }
                    "status" -> {
                        val prefs=activity.prefs()
                        val last=prefs.getLong("lastSuccess",0L)
                        val date=if(last>0) java.text.DateFormat.getDateTimeInstance().format(java.util.Date(last)) else "No files saved yet"
                        val generation = prefs.getString("id", null)
                        val pending = if (generation == null) 0 else prefs.all.keys.count {
                            it.startsWith(BackupPolicy.pendingPrefix(generation))
                        }
                        reply.success(prefs.getString("status","Off")+"\nLast file saved: "+date+
                            "\nFolders: "+prefs.folders().size+" · Open resumable uploads: "+pending)
                    }
                    "stop" -> {
                        config = null
                        activity.stopFolder()
                        reply.success(null)
                    }
                    "choose" -> {
                        check(pending == null)
                        config = seal(JSONObject(call.arguments as Map<*, *>).toString())
                        pending = reply
                        activity.startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
                            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION), 7821)
                    }
                    else -> reply.notImplemented()
                }
            } catch (_: Exception) { pending = null; config = null; pocketPicking = false; reply.error("folder","Picker unavailable",null) }
        }
    }
    fun selected(uri: Uri?) {
        val result = pending ?: return
        pending = null
        if (pocketPicking) {
            pocketPicking = false
            if (uri == null) { result.success(null); return }
            if (uri.authority != "com.android.externalstorage.documents") {
                result.error("folder","Choose a local folder",null)
                return
            }
            pocketTree = uri
            result.success(Docs.getTreeDocumentId(uri))
            return
        }
        val encrypted = config
        config = null
        if (uri == null || encrypted == null) { result.success(null); return }
        try {
            require(uri.authority == "com.android.externalstorage.documents")
            val settings = open(encrypted)
            val mode = settings.getString("mode")
            if (mode == "add") {
                synchronized(folderLock) {
                    val state = activity.prefs()
                    // Revalidate after the picker. Never attach media to another session,
                    // rotate the active generation or discard a partial upload.
                    check(state.canAppend(settings))
                    val folders = state.folders()
                    activity.contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    check(state.edit().putStringSet("folders",folders + uri.toString()).commit())
                }
                result.success(mode)
                return
            }
            require(mode == "watch" || mode == "import")
            val policy = BackupPolicy(settings.optBoolean("wifiOnly", true),
                settings.optBoolean("chargingOnly", mode != "import"),
                settings.optInt("bandwidthMiB", 4))
            val id = UUID.randomUUID().toString()
            val constraints = Constraints.Builder().setRequiredNetworkType(
                if (policy.wifiOnly) NetworkType.UNMETERED else NetworkType.CONNECTED)
                .setRequiresCharging(policy.chargingOnly).setRequiresBatteryNotLow(true).build()
            val request = PeriodicWorkRequestBuilder<FolderWorker>(30,TimeUnit.MINUTES)
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 60, TimeUnit.SECONDS)
                .setConstraints(constraints).setInputData(workDataOf("id" to id)).build()
            synchronized(folderLock) {
                val state = activity.prefs()
                val old = state.folders()
                // Do not clear the old job until the new grant has actually succeeded.
                activity.contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
                check(state.edit().clear().putString("folder", uri.toString()).putString("config", encrypted)
                    .putString("id",id).putString("status","Queued · "+policy.description()).commit())
                WorkManager.getInstance(activity).enqueueUniquePeriodicWork(job,ExistingPeriodicWorkPolicy.CANCEL_AND_REENQUEUE,request)
                for (folder in old - uri.toString()) {
                    runCatching {
                        activity.contentResolver.releasePersistableUriPermission(Uri.parse(folder), Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                }
            }
            result.success(mode)
        } catch (_: Exception) { result.error("folder","Select a local storage folder",null) }
    }
}

class FolderWorker(private val ctx: Context, params: WorkerParameters) : Worker(ctx,params) {
    private val prefs = ctx.prefs()
    private val id = inputData.getString("id")
    private fun active() = !isStopped && id != null && id == prefs.getString("id",null)
    private lateinit var config: JSONObject
    private lateinit var policy: BackupPolicy
    private fun editActive(change: (android.content.SharedPreferences.Editor) -> Unit): Boolean = synchronized(folderLock) {
        if (!active()) return@synchronized false
        val editor = prefs.edit()
        change(editor)
        check(editor.commit())
        true
    }
    private class BatchPaused : Exception()
    private var deadline=Long.MAX_VALUE
    private class Expired : Exception()
    private class PinChanged : Exception()
    private class RequestFailed(val code: Int) : Exception()
    private fun digest(bytes: ByteArray) = MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }

    private fun request(method: String, path: String, data: ByteArray? = null, binary: Boolean = false): JSONObject {
        check(active())
        val origin = config.getString("origin")
        val url = URL(origin + "/api/" + path)
        val connection = if (policy.wifiOnly) {
            val cm = ctx.getSystemService(Context.CONNECTIVITY_SERVICE) as android.net.ConnectivityManager
            val network = cm.activeNetwork ?: throw BatchPaused()
            val caps = cm.getNetworkCapabilities(network) ?: throw BatchPaused()
            // Bind the socket to the checked network so a cellular handoff cannot
            // silently send a Wi-Fi-only backup over mobile data.
            if (!caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI) ||
                !caps.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_NOT_METERED)) throw BatchPaused()
            network.openConnection(url) as HttpsURLConnection
        } else url.openConnection() as HttpsURLConnection
        try {
            val pinned = config.optString("pin")
            if (pinned.isNotBlank()) {
                val standard = HttpsURLConnection.getDefaultHostnameVerifier()
                connection.hostnameVerifier = javax.net.ssl.HostnameVerifier { host, session ->
                    standard.verify(host, session) && digest(session.peerCertificates[0].encoded) == pinned
                }
            }
            connection.instanceFollowRedirects = false
            connection.connectTimeout = 15000
            connection.readTimeout = 45000
            connection.requestMethod = method
            if (path.endsWith("/complete")) connection.setRequestProperty("X-BharatBox-Backup","1")
            connection.setRequestProperty("Origin",origin)
            connection.setRequestProperty("Cookie",config.getString("cookie"))
            if (data != null) {
                connection.doOutput = true
                connection.setFixedLengthStreamingMode(data.size)
                connection.setRequestProperty("Content-Type",if (binary) "application/octet-stream" else "application/json")
                connection.outputStream.use { it.write(data) }
            }
            if (connection.responseCode == 401) throw Expired()
            if (connection.responseCode == 404 && path.startsWith("drive/uploads?id=")) return JSONObject()
            if (connection.responseCode !in 200..299) throw RequestFailed(connection.responseCode)
            val body = connection.inputStream.bufferedReader().use { it.readText() }
            if (path.startsWith("drive/uploads?id=")) return org.json.JSONArray(body).optJSONObject(0) ?: JSONObject()
            return if (path == "drive/uploads") JSONObject(body) else JSONObject()
        } catch (error: javax.net.ssl.SSLException) {
            if (BackupPolicy.trustFailure(error)) throw PinChanged()
            // Retry interrupted TLS I/O with the same pin and partial upload receipt.
            throw BatchPaused()
        } finally { connection.disconnect() }
    }
    private fun send(uri: Uri, name: String, size: Long, modified: Long, stamp: String, progress: (Long) -> Unit) {
        ctx.contentResolver.openInputStream(uri)!!.use { input ->
            val key = BackupPolicy.pendingPrefix(id!!) + stamp
            val saved = prefs.getString(key,null)
            var start = if (saved != null) request("GET","drive/uploads?id="+UUID.fromString(saved)) else JSONObject()
            if (start.has("id") && !start.isNull("completed_item")) {
                // Preserve the ID until the completed stamp and counter commit together.
                return
            }
            if (!start.has("id") || java.text.SimpleDateFormat("yyyy-MM-dd\u0027T\u0027HH:mm:ss.SSSX",java.util.Locale.US).parse(start.getString("expires_at"))!!.time <= System.currentTimeMillis()) {
                start = request("POST","drive/uploads", JSONObject().put("name",name).put("bytes",size).toString().toByteArray())
                check(editActive { it.putString(key,start.getString("id")) })
            }
            val known = mutableMapOf<Int,String>()
            start.optJSONArray("parts")?.let { rows ->
                for(i in 0 until rows.length()) {
                    val row=rows.getJSONObject(i)
                    known[row.getInt("number")]=row.getString("sha256")
                }
            }
            val part = start.getInt("partBytes")
            require(part in 1..8388608)
            val path = "drive/uploads/" + UUID.fromString(start.getString("id"))
            var left = size
            var number = 1
            while (left > 0) {
                val bytes = ByteArray(minOf(left, part.toLong()).toInt())
                java.io.DataInputStream(input).readFully(bytes)
                check(active())
                val prior=known[number]
                if (prior==null) {
                    if (android.os.SystemClock.elapsedRealtime() >= deadline) throw BatchPaused()
                    val started = android.os.SystemClock.elapsedRealtime()
                    request("PUT",path+"/parts/"+number,bytes,true)
                    val delay = policy.throttleDelay(bytes.size, android.os.SystemClock.elapsedRealtime() - started)
                    if (delay > 0) Thread.sleep(delay)
                }
                else if (prior!=digest(bytes)) {
                    editActive { it.remove(key) }
                    throw java.io.IOException("Source changed")
                }
                number++
                left -= bytes.size
                if (number % 8 == 0 || left == 0L) progress(size-left)
            }
            check(input.read() == -1)
            // Verify the provider metadata again before publishing the bytes.
            val columns = arrayOf(Docs.Document.COLUMN_SIZE, Docs.Document.COLUMN_LAST_MODIFIED)
            val unchanged = ctx.contentResolver.query(uri, columns, null, null, null)?.use {
                it.moveToFirst() && it.getLong(0) == size && it.getLong(1) == modified
            } ?: false
            if (!unchanged) {
                editActive { it.remove(key) }
                throw java.io.IOException("Source changed")
            }
            request("POST",path+"/complete")
            // The caller removes the pending ID atomically with the success marker.
        }
    }
    override fun doWork(): Result {
        if (!active()) return Result.success()
        val startedAt = android.os.SystemClock.elapsedRealtime()
        deadline=startedAt+480000L
        var failed = 0
        fun status(text: String) {
            if (!editActive { it.putString("status",text) }) return
            if (android.os.Build.VERSION.SDK_INT >= 26) runCatching {
                val manager = ctx.getSystemService(android.app.NotificationManager::class.java)
                manager.createNotificationChannel(android.app.NotificationChannel("backup","Phone Backup",android.app.NotificationManager.IMPORTANCE_LOW))
                if (manager.areNotificationsEnabled()) {
                    manager.notify(230,android.app.Notification.Builder(ctx,"backup")
                        .setSmallIcon(android.R.drawable.stat_sys_upload)
                        .setContentTitle("BharatBox · Phone Backup")
                        .setContentText(text).setOnlyAlertOnce(true)
                        .setVisibility(android.app.Notification.VISIBILITY_SECRET).build())
                }
            }
        }
        try {
            config = synchronized(folderLock) {
                check(active())
                open(prefs.getString("config",null)!!)
            }
            val once = config.getString("mode") == "import"
            // Older jobs without policy fields retain their original constraints.
            policy = BackupPolicy(config.optBoolean("wifiOnly", true),
                config.optBoolean("chargingOnly", !once), config.optInt("bandwidthMiB", if (once) 0 else 4))
            if (policy.wifiOnly) {
                val cm = ctx.getSystemService(Context.CONNECTIVITY_SERVICE) as android.net.ConnectivityManager
                if (cm.getNetworkCapabilities(cm.activeNetwork)?.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI) != true) {
                    status("Waiting for Wi-Fi")
                    return Result.retry()
                }
            }
            val roots = synchronized(folderLock) {
                check(active())
                prefs.folders().map { Uri.parse(it) }
            }
            check(roots.isNotEmpty())
            val dirs = ArrayDeque<Pair<Uri,String>>()
            for (root in roots) dirs.add(root to Docs.getTreeDocumentId(root))
            val seen = mutableSetOf<String>()
            val cols = arrayOf("document_id","_display_name","_size","last_modified","mime_type")
            var total = prefs.getInt("count",0)
            while (dirs.isNotEmpty() && active()) {
                val (root,dir) = dirs.removeFirst()
                if (dir in seen) continue
                val children = Docs.buildChildDocumentsUriUsingTree(root,dir)
                // One missing SD card must not prevent the other roots from backing up.
                val listing = try {
                    ctx.contentResolver.query(children,cols,null,null,null)
                } catch (_: Exception) { null }
                if (listing == null) {
                    failed++
                    status("Folder unavailable · reconnect storage or check permissions")
                    continue
                }
                seen.add(dir)
                listing.use { cursor ->
                    while (cursor.moveToNext() && active()) {
                        val doc = cursor.getString(0) ?: continue
                        val name = cursor.getString(1) ?: continue
                        if (cursor.getString(4) == Docs.Document.MIME_TYPE_DIR) {
                            if (!name.startsWith(".")) dirs.add(root to doc)
                            continue
                        }
                        val size = cursor.getLong(2)
                        val modified = cursor.getLong(3)
                        // Imported media can be newly extracted. Watch mode waits until
                        // camera/recording writes have settled before opening the source.
                        if (!BackupPolicy.eligible(name, size, modified,
                                if (once) Long.MAX_VALUE else System.currentTimeMillis())) continue
                        val stamp = BackupPolicy.stamp(doc, size, modified)
                        val hash = Base64.encodeToString(MessageDigest.getInstance("SHA-256").digest(stamp.toByteArray()),Base64.NO_WRAP)
                        if (prefs.contains(hash)) continue
                        if (android.os.SystemClock.elapsedRealtime()-startedAt >= 480000L) {
                            status("$total saved · more files queued")
                            return Result.retry()
                        }
                        try {
                            val suffix = hash.take(12).replace('/','_').replace('+','-')
                            val target = name.substringBeforeLast('.').take(120)+"-"+suffix+"."+name.substringAfterLast('.')
                            send(Docs.buildDocumentUriUsingTree(root,doc),target,size,modified,hash) { bytes ->
                                status("$total saved · current file "+(bytes*100/size)+"%")
                            }
                            if (editActive {
                                it.putBoolean(hash,true).putInt("count",total+1)
                                    .putLong("lastSuccess",System.currentTimeMillis())
                                    .remove(BackupPolicy.pendingPrefix(id!!)+hash)
                            }) {
                                total++
                                status("$total saved")
                            }
                        } catch (_: BatchPaused) {
                            status("$total saved · transfer paused, retry scheduled")
                            return Result.retry()
                        } catch (e: Expired) { throw e }
                        catch (e: PinChanged) { throw e }
                        catch (e: RequestFailed) {
                            failed++
                            status("Backup paused · server returned HTTP "+e.code)
                            return Result.retry()
                        }
                        catch (_: Exception) { failed++ }
                    }
                }
            }
            if (failed > 0 && (!once || runAttemptCount < 3)) {
                status("$total saved · $failed unavailable · check folders, retry scheduled")
                return Result.retry()
            }
            if (once && failed == 0 && active()) {
                ctx.stopFolder(id,"Import complete · "+total+" saved")
            } else status("$total saved · $failed failed")
        } catch (_: PinChanged) {
            ctx.stopFolder(id,"TLS verification failed · verify the server and select the folder again")
            return Result.failure()
        } catch (_: Expired) {
            if (active()) {
                ctx.stopFolder(id,"Session expired · sign in and select again")
            }
        } catch (_: Exception) {
            status("Backup paused · check your folder and Wi-Fi")
            if (active() && runAttemptCount<3) return Result.retry()
        }
        return Result.success()
    }
}
