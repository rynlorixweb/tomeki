package com.rynlorixweb.tomeki.updates

import android.Manifest
import android.app.*
import android.app.job.*
import android.content.*
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.getcapacitor.*
import com.getcapacitor.annotation.*
import com.rynlorixweb.tomeki.MainActivity
import com.rynlorixweb.tomeki.R
import okhttp3.OkHttpClient
import okhttp3.Request
import java.util.concurrent.TimeUnit

object Updates {
    private const val JOB=4802
    private const val CHANNEL="releases"
    private val http by lazy { OkHttpClient.Builder().callTimeout(25,TimeUnit.SECONDS).build() }
    fun text(url:String):String {
        require(Uri.parse(url).scheme in setOf("https","http"))
        return http.newCall(Request.Builder().url(url).build()).execute().use {
            check(it.isSuccessful)
            val source=it.body.source()
            require(!source.request(4L*1024*1024+1)) { "Feed too large" }
            source.readUtf8()
        }
    }
    private fun preferences(c:Context)=c.getSharedPreferences("release-notifications",Context.MODE_PRIVATE)
    fun enabled(c:Context)=preferences(c).getBoolean("enabled",false) && NotificationManagerCompat.from(c).areNotificationsEnabled()
    fun setEnabled(c:Context,value:Boolean):Boolean {
        val jobs=c.getSystemService(JobScheduler::class.java)
        if(value) {
            if(Build.VERSION.SDK_INT>=26)c.getSystemService(NotificationManager::class.java)
                .createNotificationChannel(NotificationChannel(CHANNEL,"Chapter and episode updates",NotificationManager.IMPORTANCE_DEFAULT))
            if(!NotificationManagerCompat.from(c).areNotificationsEnabled())return false
            val job=JobInfo.Builder(JOB,ComponentName(c,UpdateJob::class.java))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPeriodic(6*60*60*1000L).setPersisted(true).build()
            check(jobs.schedule(job)==JobScheduler.RESULT_SUCCESS)
        } else jobs.cancel(JOB)
        preferences(c).edit().putBoolean("enabled",value).apply()
        return value
    }
    @android.annotation.SuppressLint("MissingPermission")
    fun notify(c:Context,titleId:String,label:String,count:Int) {
        if(!enabled(c))return
        val target=Uri.Builder().scheme("tomeki").authority("title").appendPath(titleId).build()
        val intent=Intent(Intent.ACTION_VIEW,target,c,MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP)
        val pending=PendingIntent.getActivity(c,0,intent,PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val notification=NotificationCompat.Builder(c,CHANNEL).setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(if(count==1)"New release" else "$count new releases").setContentText(label)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE).setContentIntent(pending).setAutoCancel(true).build()
        NotificationManagerCompat.from(c).notify(titleId,1,notification)
    }
}
@CapacitorPlugin(name="TomekiUpdates",permissions=[Permission(alias="notify",strings=[Manifest.permission.POST_NOTIFICATIONS])])
class UpdatePlugin:Plugin() {
    @PluginMethod fun enabled(call:PluginCall){call.resolve(JSObject().put("enabled",Updates.enabled(context)))}
    @PluginMethod fun enable(call:PluginCall) {
        if(call.getBoolean("enabled")==true && Build.VERSION.SDK_INT>=33 && getPermissionState("notify")!=PermissionState.GRANTED) {
            requestPermissionForAlias("notify",call,"savePreference");return
        }
        savePreference(call)
    }
    @PermissionCallback private fun savePreference(call:PluginCall) {
        try {call.resolve(JSObject().put("enabled",Updates.setEnabled(context,call.getBoolean("enabled")==true)))}
        catch(e:Exception){call.reject("Could not schedule updates",e)}
    }
    @PluginMethod fun text(call:PluginCall){bridge.execute {
        try {call.resolve(JSObject().put("text",Updates.text(requireNotNull(call.getString("url")))))}
        catch(e:Exception){call.reject("Could not read feed",e)}
    }}
    @PluginMethod fun notify(call:PluginCall){
        Updates.notify(context,call.getString("titleId","")!!,call.getString("label","")!!,call.getInt("count",1)!!);call.resolve()
    }
}
