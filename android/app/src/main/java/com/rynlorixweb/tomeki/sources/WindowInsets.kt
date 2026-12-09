package com.rynlorixweb.tomeki.sources

import android.view.View
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

internal fun respectInsets(view:View) {
    ViewCompat.setOnApplyWindowInsetsListener(view) { target, insets ->
        val safe=insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime())
        target.setPadding(safe.left,safe.top,safe.right,safe.bottom)
        insets
    }
}
