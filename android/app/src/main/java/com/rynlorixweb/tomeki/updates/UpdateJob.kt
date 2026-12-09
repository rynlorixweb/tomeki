package com.rynlorixweb.tomeki.updates

import android.app.job.*
import android.os.Handler
import android.os.Looper
import android.webkit.*
import com.rynlorixweb.tomeki.sources.*
import kotlinx.coroutines.runBlocking
import org.json.*
import org.koitharu.kotatsu.parsers.model.MangaParserSource

/** Run the same IndexedDB transaction as the foreground at Capacitor's local origin.
 * This view loads only the packaged update script. No remote documents, frames or requests. */
class UpdateJob:JobService() {
    private var web:WebView?=null
    private var current:JobParameters?=null
    private val main=Handler(Looper.getMainLooper())
    override fun onStartJob(params:JobParameters):Boolean {
        if(!Updates.enabled(this))return false
        current=params
        try {
            val script=assets.open("public/release-worker.js").bufferedReader().use { it.readText() }
            web=WebView(this).apply {
                settings.apply { javaScriptEnabled=true;domStorageEnabled=true;allowFileAccess=false;allowContentAccess=false;blockNetworkLoads=true }
                addJavascriptInterface(Transport(),"TomekiJob")
                webViewClient=object:WebViewClient(){
                    override fun shouldOverrideUrlLoading(view:WebView,request:WebResourceRequest)=true
                    override fun onPageFinished(view:WebView,url:String){ if(url=="https://localhost/_release_job")view.evaluateJavascript(script,null) }
                }
                loadDataWithBaseURL("https://localhost/_release_job","<meta http-equiv='Content-Security-Policy' content=\"default-src 'none'\">","text/html","UTF-8",null)
            }
            main.postDelayed({if(current===params)finish(true)},8*60*1000L)
        } catch(e:Exception){clear();return false}
        return true
    }
    private fun clear(){main.removeCallbacksAndMessages(null);current=null;web?.removeJavascriptInterface("TomekiJob");web?.destroy();web=null}
    private fun finish(retry:Boolean){val job=current ?: return;clear();jobFinished(job,retry)}
    override fun onStopJob(params:JobParameters):Boolean{clear();return true}
    inner class Transport {
        @JavascriptInterface fun read(url:String):String? = runCatching { Updates.text(url) }.getOrNull()
        @JavascriptInterface fun chapters(data:String):String? = runCatching {
            val manga=JSONObject(data);val source=MangaParserSource.valueOf(manga.getString("source"))
            runBlocking {
                val list=Parsers(applicationContext).newParserInstance(source).getDetails(manga.manga(source)).chapters
                JSONArray(requireNotNull(list).map { it.descriptor() }).toString()
            }
        }.getOrNull()
        @JavascriptInterface fun notifyRelease(id:String,label:String,count:Int)=Updates.notify(applicationContext,id,label,count)
        @JavascriptInterface fun done(retry:Boolean){main.post { finish(retry) }}
    }
}
