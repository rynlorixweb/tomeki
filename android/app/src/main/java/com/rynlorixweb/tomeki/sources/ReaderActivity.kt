package com.rynlorixweb.tomeki.sources

import android.app.Activity
import android.os.Bundle
import android.webkit.*
import android.widget.*
import kotlinx.coroutines.*
import okhttp3.Request
import org.json.JSONObject
import org.koitharu.kotatsu.parsers.model.*
import java.io.ByteArrayInputStream

/** Only generated page slots enter this WebView. Source HTML and scripts are never loaded. */
class ReaderActivity: Activity() {
    private val scope = CoroutineScope(SupervisorJob()+Dispatchers.Main)
    private lateinit var viewer:WebView
    private var activeLoad:Job?=null
    private var currentChapter:String?=null
    override fun onSaveInstanceState(state:Bundle){super.onSaveInstanceState(state);state.putString("chapter",currentChapter)}
    override fun onCreate(state:Bundle?) {
        super.onCreate(state)
        var row=JSONObject(state?.getString("chapter")?:intent.getStringExtra("chapter")!!)
        currentChapter=row.toString()
        val source=MangaParserSource.valueOf(row.getString("source"))
        val root=LinearLayout(this).apply { orientation=LinearLayout.VERTICAL; respectInsets(this) }
        val bar=Button(this).apply { text="‹  "+row.getString("label"); setOnClickListener { finish() } }
        root.addView(bar)
        viewer=WebView(this).apply { settings.allowContentAccess=false; settings.allowFileAccess=false; settings.builtInZoomControls=true; settings.displayZoomControls=false }
        root.addView(viewer,LinearLayout.LayoutParams(-1,0,1f));setContentView(root)
        val context=Parsers(applicationContext)
        val parser=context.newParserInstance(source)
        fun load() { activeLoad?.cancel(); bar.text="‹  "+row.getString("label");currentChapter=row.toString();activeLoad=scope.launch {
            try {
                val pages=withContext(Dispatchers.IO){parser.getPages(row.chapter(source))}
                require(pages.isNotEmpty())
                viewer.webViewClient=object: WebViewClient() {
                    override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest):WebResourceResponse {
                        val i=request.url.lastPathSegment?.toIntOrNull()
                        if(request.url.host=="pages.invalid" && i!=null && i in pages.indices) try {
                            val url=runBlocking { parser.getPageUrl(pages[i]) }
                            val response=context.httpClient.newCall(Request.Builder().url(url).headers(parser.getRequestHeaders())
                                .tag(MangaSource::class.java,source).build()).execute()
                            if(response.isSuccessful && response.body.contentType()?.type=="image")
                                return WebResourceResponse(response.body.contentType().toString().substringBefore(';'),null,response.body.byteStream())
                            response.close()
                        } catch (_:Exception) {}
                        return WebResourceResponse("text/plain","UTF-8",404,"Page unavailable",emptyMap(),ByteArrayInputStream(byteArrayOf()))
                    }
                }
                val slots=pages.indices.joinToString("") { "<img src='https://pages.invalid/$it' loading='lazy' alt='Page ${it+1} unavailable'>" }
                viewer.loadDataWithBaseURL("https://reader.invalid/","<meta name='viewport' content='width=device-width'><style>body{margin:0;background:#17171c;color:white}img{display:block;width:100%;min-height:40px}</style>$slots","text/html","UTF-8",null)
            } catch (e:Exception) { if(isActive){ viewer.loadData("<p>Pages unavailable. Reload to try again.</p>","text/html","UTF-8");Toast.makeText(this@ReaderActivity,"Pages unavailable.",Toast.LENGTH_SHORT).show()} }
        } }
        val reload=Button(this).apply { text="Reload pages";setOnClickListener { load() } }
        val controls=LinearLayout(this)
        fun control(label:String)=Button(this).apply {text=label;isEnabled=false;controls.addView(this,LinearLayout.LayoutParams(0,-2,1f))}
        val previous=control("Previous")
        controls.addView(reload,LinearLayout.LayoutParams(0,-2,1f))
        val next=control("Next")
        root.addView(controls,1);load()
        intent.getStringExtra("manga")?.let { descriptor -> scope.launch {
            val chapters=runCatching { withContext(Dispatchers.IO) {
                parser.getDetails(JSONObject(descriptor).manga(source)).chapters.orEmpty()
            }}.getOrDefault(emptyList())
            fun move(index:Int,change:Boolean) {
                if(index !in chapters.indices)return
                if(change){row=chapters[index].descriptor();viewer.scrollTo(0,0);load()}
                previous.isEnabled=index>0;next.isEnabled=index<chapters.lastIndex
                previous.setOnClickListener { move(index-1,true) };next.setOnClickListener { move(index+1,true) }
            }
            move(chapters.indexOfFirst { it.id.toString()==row.getString("id") },false)
        } }
    }
    override fun onDestroy(){scope.cancel();viewer.destroy();super.onDestroy()}
}
