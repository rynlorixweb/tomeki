package com.rynlorixweb.tomeki.sources;

import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.widget.TooltipCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.text.TextUtils;
import android.view.ContextThemeWrapper;
import android.view.Gravity;
import android.view.View;
import android.webkit.*;
import android.widget.*;
import com.rynlorixweb.tomeki.R;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Scanner;

/** Remote pages run in a WebView without access to the Capacitor bridge. */
public class BrowserActivity extends ComponentActivity {
    private static final String ADGUARD_DNS_HOST = "dns.adguard-dns.com";
    private static final int CHROME = 0xFF232530;
    private static final int ADDRESS = 0xFF343746;
    private static final int INK = 0xFFF6F4FC;

    private WebView web;
    private ImageButton forward;
    private TextView host;
    private String stylesheet;
    private String mangaFireStylesheet;
    private Uri startUrl;

    static boolean isMangaFireHost(String value) {
        return "mangafire.to".equalsIgnoreCase(value) || "www.mangafire.to".equalsIgnoreCase(value);
    }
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
        startUrl = getIntent().getData();
        if (!webUrl(startUrl)) { finish(); return; }
        stylesheet = readStylesheet("reader-filter.css");
        mangaFireStylesheet = readStylesheet("mangafire-filter.css");

        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        WindowInsetsControllerCompat systemBars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        systemBars.setAppearanceLightStatusBars(false);
        systemBars.setAppearanceLightNavigationBars(false);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(CHROME);
        WindowInsetsKt.respectInsets(root);
        web = new WebView(this);
        web.setBackgroundColor(CHROME);
        root.addView(toolbar(), new LinearLayout.LayoutParams(-1, dp(54)));
        root.addView(web, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(root);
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
            @Override public void onPageStarted(WebView view, String address, android.graphics.Bitmap icon) {
                updateToolbar(address);
            }
            @Override public void doUpdateVisitedHistory(WebView view, String address, boolean reload) {
                updateToolbar(address);
            }
            @Override public void onPageFinished(WebView view, String address) {
                updateToolbar(address);
                if (!address.equals(view.getUrl())) return;
                String css = stylesheet + (isMangaFireHost(Uri.parse(address).getHost()) ? mangaFireStylesheet : "");
                view.evaluateJavascript("(()=>{let s=document.getElementById('tomeki-source-style');"
                    + "if(!s){s=document.createElement('style');s.id='tomeki-source-style';document.head?.append(s)}"
                    + "s.textContent=" + org.json.JSONObject.quote(css) + "})()", null);
                CookieManager.getInstance().flush();
            }
        });
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() { backOrClose(); }
        });
        if (state == null || web.restoreState(state) == null) web.loadUrl(startUrl.toString());
        updateToolbar(web.getUrl() == null ? startUrl.toString() : web.getUrl());
    }

    private LinearLayout toolbar() {
        LinearLayout bar = new LinearLayout(this);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(dp(4), 0, dp(4), 0);
        bar.addView(icon(R.drawable.ic_browser_back, R.string.browser_back, view -> backOrClose()));
        forward = icon(R.drawable.ic_browser_forward, R.string.browser_forward, view -> web.goForward());
        bar.addView(forward);

        LinearLayout address = new LinearLayout(this);
        address.setGravity(Gravity.CENTER_VERTICAL);
        GradientDrawable pill = new GradientDrawable();
        pill.setColor(ADDRESS);
        pill.setCornerRadius(dp(22));
        address.setBackground(pill);

        host = new TextView(this);
        host.setGravity(Gravity.CENTER);
        host.setTextColor(INK);
        host.setTextSize(14);
        host.setSingleLine(true);
        host.setEllipsize(TextUtils.TruncateAt.MIDDLE);
        host.setPadding(dp(8), 0, 0, 0);
        host.setOnLongClickListener(view -> {
            copyCurrentLink();
            return true;
        });
        address.addView(host, new LinearLayout.LayoutParams(0, -1, 1));
        address.addView(icon(R.drawable.ic_browser_reload, R.string.browser_reload, view -> web.reload()));
        bar.addView(address, new LinearLayout.LayoutParams(0, dp(48), 1));

        bar.addView(icon(R.drawable.ic_browser_menu, R.string.browser_menu, this::showMenu));
        bar.addView(icon(R.drawable.ic_browser_home, R.string.browser_home,
            view -> web.loadUrl(startUrl.buildUpon().encodedPath("/").clearQuery().fragment(null).build().toString())));
        return bar;
    }

    private ImageButton icon(int drawable, int label, View.OnClickListener action) {
        ImageButton button = new ImageButton(this);
        GradientDrawable mask = new GradientDrawable();
        mask.setShape(GradientDrawable.OVAL);
        mask.setColor(Color.WHITE);
        button.setBackground(new RippleDrawable(ColorStateList.valueOf(0x33FFFFFF), null, mask));
        button.setLayoutParams(new LinearLayout.LayoutParams(dp(48), dp(48)));
        button.setScaleType(ImageView.ScaleType.CENTER);
        button.setImageResource(drawable);
        button.setContentDescription(getString(label));
        TooltipCompat.setTooltipText(button, getString(label));
        button.setOnClickListener(action);
        return button;
    }

    private void updateToolbar(String address) {
        String hostname = Uri.parse(address).getHost();
        host.setText(hostname == null ? startUrl.getHost() : hostname);
        boolean canGoForward = web.canGoForward();
        forward.setEnabled(canGoForward);
        forward.setAlpha(canGoForward ? 1f : 0.38f);
    }

    private void showMenu(View anchor) {
        PopupMenu menu = new PopupMenu(new ContextThemeWrapper(this, android.R.style.Theme_DeviceDefault), anchor, Gravity.END);
        menu.getMenu().add(R.string.browser_add_title).setOnMenuItemClickListener(item -> {
            Uri page = currentPage();
            if (webUrl(page)) {
                setResult(RESULT_OK, new Intent().setData(page).putExtra(Intent.EXTRA_TITLE, web.getTitle()));
                finish();
            }
            return true;
        });
        menu.getMenu().add(R.string.browser_copy_link).setOnMenuItemClickListener(item -> {
            copyCurrentLink();
            return true;
        });
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            menu.getMenu().add(R.string.browser_adguard_dns).setOnMenuItemClickListener(item -> {
                showAdGuardDns();
                return true;
            });
        }
        menu.getMenu().add(R.string.browser_external).setOnMenuItemClickListener(item -> {
            openExternally();
            return true;
        });
        menu.getMenu().add(R.string.browser_close).setOnMenuItemClickListener(item -> {
            finish();
            return true;
        });
        menu.show();
    }

    private Uri currentPage() {
        String address = web.getUrl();
        return address == null ? startUrl : Uri.parse(address);
    }

    private void copyCurrentLink() {
        Uri current = currentPage();
        if (webUrl(current)) {
            copyText(R.string.browser_copy_link, current.toString(), R.string.browser_link_copied);
        }
    }

    private void copyText(int label, String value, int confirmation) {
        ClipboardManager clipboard = getSystemService(ClipboardManager.class);
        clipboard.setPrimaryClip(ClipData.newPlainText(getString(label), value));
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            Toast.makeText(this, confirmation, Toast.LENGTH_SHORT).show();
        }
    }

    private void showAdGuardDns() {
        new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
            .setTitle(R.string.browser_adguard_dns)
            .setMessage(getString(R.string.browser_adguard_dns_instructions, ADGUARD_DNS_HOST))
            .setNegativeButton(android.R.string.cancel, null)
            .setPositiveButton(R.string.browser_copy_dns_and_open, (dialog, which) -> {
                copyText(R.string.browser_adguard_dns, ADGUARD_DNS_HOST, R.string.browser_dns_copied);
                try {
                    startActivity(new Intent(Settings.ACTION_WIRELESS_SETTINGS));
                } catch (ActivityNotFoundException e) {
                    Toast.makeText(this, R.string.browser_open_dns_manually, Toast.LENGTH_LONG).show();
                }
            })
            .show();
    }

    private void openExternally() {
        Uri current = currentPage();
        if (!webUrl(current)) return;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, current));
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, R.string.browser_unavailable, Toast.LENGTH_SHORT).show();
        }
    }

    private void backOrClose() {
        if (web.canGoBack()) web.goBack();
        else finish();
    }

    private String readStylesheet(String name) {
        try (InputStream stream = getAssets().open(name);
             Scanner scanner = new Scanner(stream, StandardCharsets.UTF_8.name()).useDelimiter("\\A")) {
            return scanner.hasNext() ? scanner.next() : "";
        } catch (IOException e) {
            return "";
        }
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    @Override protected void onSaveInstanceState(Bundle state) { super.onSaveInstanceState(state);if (web != null) web.saveState(state); }
    @Override protected void onDestroy() { if(web!=null)web.destroy();super.onDestroy(); }
}
