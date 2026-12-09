package com.rynlorixweb.tomeki;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(TomekiAndroidPlugin.class);
        registerPlugin(com.rynlorixweb.tomeki.updates.UpdatePlugin.class);
        registerPlugin(com.rynlorixweb.tomeki.sources.CatalogPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
