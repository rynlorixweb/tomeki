package com.rynlorixweb.tomeki.sources;

import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.*;
import android.widget.*;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/** Remote pages run in a WebView without access to the Capacitor bridge. */
public class BrowserActivity extends ComponentActivity {
    private WebView web;
    private TextView host;
    private String stylesheet;
    static boolean isAdHost(String value) {
        if (value == null) return false;
        String name = value.toLowerCase(Locale.ROOT);
        for (String domain : new String[]{"doubleclick.net","googlesyndication.com","adservice.google.com","popads.net","popcash.net","adsterra.com"}) {
            if (name.equals(domain) || name.endsWith("." + domain)) return true;
        }
        return false;
    }
    private static boolean webUrl(Uri uri) {
        return uri != null && uri.getHost() != null && ("https".equals(uri.getScheme()) || "http".equals(uri.getScheme()));
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        Uri url = getIntent().getData();
        if (!webUrl(url)) { finish(); return; }
        try (java.io.InputStream stream = getAssets().open("reader-filter.css");
             java.util.Scanner scanner = new java.util.Scanner(stream, StandardCharsets.UTF_8.name()).useDelimiter("\\A")) {
            stylesheet = scanner.next();
        } catch (java.io.IOException e) { stylesheet = ""; }
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        WindowInsetsKt.respectInsets(root);
        LinearLayout bar = new LinearLayout(this);
        Button close = new Button(this);
        close.setText("Close"); close.setOnClickListener(v -> finish());
        bar.addView(close);
        host = new TextView(this);host.setSingleLine();host.setEllipsize(android.text.TextUtils.TruncateAt.END);
        bar.addView(host,new LinearLayout.LayoutParams(0,-2,1));
        Button outside = new Button(this);
        outside.setText("External ↗"); outside.setOnClickListener(v -> {
            Uri current = Uri.parse(web.getUrl() == null ? url.toString() : web.getUrl());
            if(webUrl(current)) try { startActivity(new Intent(Intent.ACTION_VIEW,current)); }
            catch(android.content.ActivityNotFoundException e) { Toast.makeText(this,"No browser available",Toast.LENGTH_SHORT).show(); }
        });
        bar.addView(outside);root.addView(bar);
        web = new WebView(this);root.addView(web,new LinearLayout.LayoutParams(-1,0,1));setContentView(root);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true); settings.setDomStorageEnabled(true);
        settings.setAllowContentAccess(false); settings.setAllowFileAccess(false);
        settings.setSupportMultipleWindows(true); settings.setJavaScriptCanOpenWindowsAutomatically(false);
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onCreateWindow(WebView view, boolean dialog, boolean userGesture, android.os.Message result) {
                if(userGesture && view.getHitTestResult()!=null) {
                    String address=view.getHitTestResult().getExtra();
                    if(address!=null && webUrl(Uri.parse(address))) view.loadUrl(address);
                }
                return false;
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request) {
                return !webUrl(request.getUrl());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest request) {
                if(!request.isForMainFrame() && isAdHost(request.getUrl().getHost()))
                    return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
                return null;
            }
            @Override public void onPageStarted(WebView view,String address,android.graphics.Bitmap icon) {
                host.setText(Uri.parse(address).getHost());
            }
            @Override public void onPageFinished(WebView view,String address) {
                String css = org.json.JSONObject.quote(stylesheet);
                view.evaluateJavascript("(()=>{const s=document.createElement('style');s.textContent="+css+";document.head?.append(s)})()",null);
                CookieManager.getInstance().flush();
            }
        });
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() {
                if (web.canGoBack()) web.goBack();
                else finish();
            }
        });
        if(state == null || web.restoreState(state)==null)web.loadUrl(url.toString());
    }
    @Override protected void onSaveInstanceState(Bundle state) { super.onSaveInstanceState(state);web.saveState(state); }
    @Override protected void onDestroy() { if(web!=null)web.destroy();super.onDestroy(); }
}
