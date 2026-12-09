package com.rynlorixweb.tomeki.sources

import kotlinx.coroutines.runBlocking
import okhttp3.*
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Assert.*
import org.junit.Test
import org.koitharu.kotatsu.parsers.MangaLoaderContext
import org.koitharu.kotatsu.parsers.bitmap.Bitmap
import org.koitharu.kotatsu.parsers.config.*
import org.koitharu.kotatsu.parsers.model.*

class SourceReaderTest {
    @Test fun bundledCatalog() {
        assertEquals(1256,MangaParserSource.entries.size)
        println("sources=${MangaParserSource.entries.size}, marked broken=${MangaParserSource.entries.count { it.isBroken }}")
    }
    @Test fun chapterPagesAreIdenticalWithAndWithoutAds() = runBlocking {
        for(source in listOf(MangaParserSource.ENTHUNDERSCANS,MangaParserSource.AQUAMANGA)) {
            val images=listOf("https://images.example/one.jpg","https://images.example/two.jpg")
            val pages=images.joinToString("") { "<div class='page-break'><img src='$it'></div>" }
            for(extra in listOf("","<div id='ad-overlay'><img src='https://ads.example/banner.jpg'></div><script>window.open('https://ads.example')</script>")) {
                val html="<html><body>$extra<a href='/chapter/2'>Next</a><div id='readerarea' class='main-col-inner'><div class='reading-content'>$pages</div></div></body></html>"
                val parser=FixtureContext(html).newParserInstance(source)
                val chapter=MangaChapter(1,null,1f,0,"/chapter/1",null,0,null,source)
                assertEquals(images,parser.getPages(chapter).map { parser.getPageUrl(it) })
            }
        }
    }
    @Test fun mangaFireAnnouncementFilterUsesExactHosts() {
        assertTrue(BrowserActivity.isMangaFireHost("mangafire.to"))
        assertTrue(BrowserActivity.isMangaFireHost("WWW.MANGAFIRE.TO"))
        assertFalse(BrowserActivity.isMangaFireHost("mangafire.to.example"))
        assertFalse(BrowserActivity.isMangaFireHost("other.mangafire.to"))
        assertFalse(BrowserActivity.isMangaFireHost(null))
    }
    @Test fun adHostBoundariesPreserveImagesAndLogin() {
        assertTrue(BrowserActivity.isAdHost("ads.doubleclick.net"))
        assertFalse(BrowserActivity.isAdHost("doubleclick.net.images.example"))
        assertFalse(BrowserActivity.isAdHost("login.example"))
        assertFalse(BrowserActivity.isAdHost("images.example"))
    }
    private class FixtureContext(html:String):MangaLoaderContext() {
        override val cookieJar=CookieJar.NO_COOKIES
        override val httpClient=OkHttpClient.Builder().addInterceptor { chain ->
            Response.Builder().request(chain.request()).protocol(Protocol.HTTP_1_1).code(200).message("OK")
                .body(html.toResponseBody("text/html".toMediaType())).build()
        }.build()
        override fun getDefaultUserAgent()="Tomeki-test"
        override fun getConfig(source:MangaSource)=object:MangaSourceConfig {
            override fun <T> get(key:ConfigKey<T>):T=key.defaultValue
        }
        @Deprecated("Use base URL") override suspend fun evaluateJs(script:String):String?=error("Unexpected script")
        override suspend fun evaluateJs(baseUrl:String,script:String):String?=error("Unexpected script")
        override fun createBitmap(width:Int,height:Int):Bitmap=error("Unexpected bitmap")
        override fun redrawImageResponse(response:Response,redraw:(Bitmap)->Bitmap):Response=error("Unexpected bitmap")
    }
}
