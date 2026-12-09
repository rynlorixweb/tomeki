package com.rynlorixweb.tomeki.sources

import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.webkit.CookieManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import okhttp3.*
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.ResponseBody.Companion.toResponseBody
import org.json.JSONArray
import org.json.JSONObject
import org.koitharu.kotatsu.parsers.*
import org.koitharu.kotatsu.parsers.bitmap.Bitmap
import org.koitharu.kotatsu.parsers.bitmap.Rect
import org.koitharu.kotatsu.parsers.config.*
import org.koitharu.kotatsu.parsers.model.*
import java.io.ByteArrayOutputStream
import java.util.concurrent.TimeUnit
import kotlin.coroutines.resume

private class Picture(val image: android.graphics.Bitmap): Bitmap {
    override val width get() = image.width
    override val height get() = image.height
    override fun drawBitmap(sourceBitmap: Bitmap, src: Rect, dst: Rect) {
        fun Rect.native() = android.graphics.Rect(left, top, right, bottom)
        Canvas(image).drawBitmap((sourceBitmap as Picture).image, src.native(), dst.native(), null)
    }
}

/** Parser requests share first-party cookies with the isolated source browser. */
class Parsers(private val app: android.content.Context): MangaLoaderContext() {
    override val cookieJar = object: CookieJar {
        override fun saveFromResponse(url: HttpUrl, cookies: List<Cookie>) {
            cookies.forEach { CookieManager.getInstance().setCookie(url.toString(), it.toString()) }
        }
        override fun loadForRequest(url: HttpUrl): List<Cookie> =
            CookieManager.getInstance().getCookie(url.toString()).orEmpty().split(';')
                .mapNotNull { Cookie.parse(url, it.trim()) }
    }
    override val httpClient = OkHttpClient.Builder().cookieJar(cookieJar)
        .callTimeout(40, TimeUnit.SECONDS).addInterceptor { chain ->
            val request = chain.request()
            val source = request.tag(MangaSource::class.java) as? MangaParserSource
            if (source == null) chain.proceed(request) else newParserInstance(source).intercept(chain)
        }.build()
    override fun getConfig(source: MangaSource) = object: MangaSourceConfig {
        override fun <T> get(key: ConfigKey<T>): T = key.defaultValue
    }
    override fun getDefaultUserAgent() = android.webkit.WebSettings.getDefaultUserAgent(app)
    @Deprecated("Provide a base URL")
    override suspend fun evaluateJs(script: String) = evaluateJs("", script)
    override suspend fun evaluateJs(baseUrl: String, script: String): String? = withContext(Dispatchers.Main) {
        val web = android.webkit.WebView(app)
        try {
            web.settings.apply { javaScriptEnabled=true; allowFileAccess=false; allowContentAccess=false; blockNetworkLoads=true }
            withTimeout(10000) {
                suspendCancellableCoroutine { continuation ->
                    web.webViewClient = object: android.webkit.WebViewClient() {
                        override fun onPageFinished(view: android.webkit.WebView, url: String) {
                            view.evaluateJavascript(script) { result ->
                                if (continuation.isActive) continuation.resume(
                                    runCatching { JSONArray("[$result]").opt(0) }.getOrNull()?.takeUnless { it == JSONObject.NULL }?.toString()
                                )
                            }
                        }
                    }
                    web.loadDataWithBaseURL(baseUrl.ifBlank { "https://localhost.invalid/" }, "", "text/html", "UTF-8", null)
                }
            }
        } finally { web.destroy() }
    }
    override fun createBitmap(width: Int,height: Int): Bitmap =
        Picture(android.graphics.Bitmap.createBitmap(width,height,android.graphics.Bitmap.Config.ARGB_8888))
    override fun redrawImageResponse(response: Response, redraw:(Bitmap)->Bitmap): Response {
        val decoded = response.body.byteStream().use { BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inMutable=true }) }
        val output = ByteArrayOutputStream()
        (redraw(Picture(requireNotNull(decoded))) as Picture).image.compress(android.graphics.Bitmap.CompressFormat.PNG,100,output)
        return response.newBuilder().removeHeader("Content-Length").body(output.toByteArray().toResponseBody("image/png".toMediaType())).build()
    }
}

fun Manga.descriptor() = JSONObject().put("source", source.name).put("id", id.toString())
    .put("title", title).put("url", url).put("publicUrl", publicUrl).put("cover", coverUrl)
    .put("adult",contentRating == ContentRating.ADULT)
fun JSONObject.manga(source: MangaParserSource) = Manga(id=getString("id").toLong(), title=getString("title"),
    altTitles=emptySet(),url=getString("url"),publicUrl=getString("publicUrl"),rating=-1f,contentRating=null,
    coverUrl=optString("cover").ifBlank { null },tags=emptySet(),state=null,authors=emptySet(),source=source)
fun MangaChapter.descriptor() = JSONObject().put("source",source.name).put("id",id.toString())
    .put("label",name).put("title",title).put("url",url).put("number",number.toDouble()).put("volume",volume)
    .put("scanlator",scanlator).put("date",uploadDate).put("branch",branch)
fun JSONObject.chapter(source: MangaParserSource) = MangaChapter(getString("id").toLong(), optString("title").ifBlank { null },
    optDouble("number",0.0).toFloat(),optInt("volume"),getString("url"),optString("scanlator").ifBlank { null },
    optLong("date"),optString("branch").ifBlank { null },source)
