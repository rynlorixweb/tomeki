package com.rynlorixweb.tomeki.sources

import android.content.Intent
import com.getcapacitor.*
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.*
import org.json.JSONArray
import org.json.JSONObject
import org.koitharu.kotatsu.parsers.model.*

@CapacitorPlugin(name="TomekiCatalog")
class CatalogPlugin: Plugin() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val parsers by lazy { Parsers(context.applicationContext) }
    override fun handleOnDestroy() { scope.cancel(); super.handleOnDestroy() }
    private fun results(call: PluginCall, block: suspend () -> List<JSONObject>) {
        scope.launch {
            try { call.resolve(JSObject().put("items", JSONArray(block()))) }
            catch (e: Exception) { call.reject("Source unavailable. Try again or open its website.", e) }
        }
    }
    private fun source(call:PluginCall) = MangaParserSource.valueOf(requireNotNull(call.getString("source")))
    @PluginMethod fun catalog(call:PluginCall) = results(call) {
        MangaParserSource.entries.map { JSONObject().put("id",it.name).put("name",it.title)
            .put("language",it.locale).put("broken",it.isBroken).put("adult",it.contentType==ContentType.HENTAI) }
    }
    @PluginMethod fun titles(call:PluginCall) = results(call) {
        val parser=parsers.newParserInstance(source(call))
        parser.getList(call.getInt("offset") ?: 0, parser.availableSortOrders.first(),
            MangaListFilter(query=call.getString("query")?.trim()?.ifEmpty { null })).map { it.descriptor() }
    }
    @PluginMethod fun chapters(call:PluginCall) = results(call) {
        val source=source(call)
        val title=requireNotNull(call.getObject("manga")).manga(source)
        requireNotNull(parsers.newParserInstance(source).getDetails(title).chapters) { "No chapter list" }.map { it.descriptor() }
    }
    @PluginMethod fun website(call:PluginCall) {
        runCatching { "https://" + parsers.newParserInstance(source(call)).domain }
            .onSuccess { call.resolve(JSObject().put("url",it)) }.onFailure { call.reject("Website unavailable.") }
    }
    @PluginMethod fun read(call:PluginCall) {
        val item=call.getObject("chapter") ?: return call.reject("Missing chapter")
        activity.startActivity(Intent(activity, ReaderActivity::class.java).putExtra("chapter",item.toString()).putExtra("manga",call.getObject("manga")?.toString()))
        call.resolve()
    }
}
