package com.itspsr.bharatbox

import android.content.ContentResolver
import android.content.ContentValues
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import io.flutter.plugin.common.BinaryMessenger
import io.flutter.plugin.common.MethodChannel
import io.flutter.plugin.common.StandardMethodCodec
import java.io.OutputStream

// Serial background queue. Only publish a newly created entry after Dart
// verifies the server response and the exact byte count.
class Downloads(private val resolver: ContentResolver, messenger: BinaryMessenger) {
    private var pending: Uri? = null
    private var stream: OutputStream? = null

    private fun discard() {
        runCatching { stream?.close() }
        stream = null
        pending?.let { uri -> runCatching { resolver.delete(uri, null, null) } }
        pending = null
    }

    init {
        MethodChannel(messenger, "bharatbox/download", StandardMethodCodec.INSTANCE,
            messenger.makeBackgroundTaskQueue()).setMethodCallHandler { call, result ->
            if (Build.VERSION.SDK_INT < 29) {
                result.success(false)
                return@setMethodCallHandler
            }
            try {
                when (call.method) {
                    "start" -> {
                        discard()
                        val name = call.arguments as String
                        require(name.isNotBlank() && !name.contains('/') && !name.contains('\\'))
                        val values = ContentValues().apply {
                            put(MediaStore.MediaColumns.DISPLAY_NAME, name)
                            put(MediaStore.MediaColumns.IS_PENDING, 1)
                        }
                        val uri = checkNotNull(resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values))
                        pending = uri
                        stream = checkNotNull(resolver.openOutputStream(uri, "w"))
                    }
                    "append" -> checkNotNull(stream).write(call.arguments as ByteArray)
                    "finish" -> {
                        checkNotNull(stream).close()
                        stream = null
                        val values = ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }
                        check(resolver.update(checkNotNull(pending), values, null, null) == 1)
                        pending = null
                    }
                    "abort" -> discard()
                    else -> { result.notImplemented(); return@setMethodCallHandler }
                }
                result.success(true)
            } catch (error: Exception) {
                discard()
                result.error("disk", "Could not save to Downloads", null)
            }
        }
    }
}
